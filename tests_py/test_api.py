import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "api"))

from fastapi.testclient import TestClient  # noqa: E402

import index  # noqa: E402

SAMPLE = (
    "Spoke to Olu at Chapter and Vine, he owns it and makes the buying decisions. Literary fiction, medium sized. "
    "They buy from Gardners on 40 percent. Main worry is the 60k range. They order through Gardlink twice a week. "
    "They'd spend about 40 grand a year. Next step is I send the delivery scorecard."
)


class StubModel:
    def __init__(self, reply: str | None = None, fail: bool = False) -> None:
        self.reply = reply
        self.fail = fail
        self.prompts: list[str] = []

    def complete(self, system: str, user: str) -> str:
        self.prompts.append(user)
        if self.fail or self.reply is None:
            raise index.ModelUnavailable("stub")
        return self.reply


def client_with(model: StubModel) -> TestClient:
    index.app.dependency_overrides[index.get_model] = lambda: model
    return TestClient(index.app)


def test_shouldExtractCoreFieldsWithRulesWhenModelUnavailable() -> None:
    res = client_with(StubModel(fail=True)).post("/api/extract", json={"transcript": SAMPLE, "today": "2026-12-09"}).json()
    assert res["engine"] == "rules"
    assert res["fields"]["gardners_discount_pct"] == 40
    assert "Gardners" in res["fields"]["current_suppliers"]
    assert res["fields"]["revenue_opportunity_gbp"] == 40000


def test_shouldUseModelFieldsWhenModelReturnsValidJson() -> None:
    reply = json.dumps({"shop_name": "Chapter & Vine", "decision_maker": "Olu (owner)", "current_suppliers": ["Gardners"], "gardners_discount_pct": 40,
                        "main_objection": "Range only 60k", "next_step": "Send scorecard", "suggested_next_touch": "2026-12-15"})
    res = client_with(StubModel(reply=reply)).post("/api/extract", json={"transcript": SAMPLE, "today": "2026-12-09"}).json()
    assert res["engine"] == "model"
    assert res["fields"]["shop_name"] == "Chapter & Vine"
    assert res["missing_required"] == []
    assert res["suggested_next_touch"] == "2026-12-15"


def test_shouldDropOutOfBoundsValuesWhenModelReturnsThem() -> None:
    reply = json.dumps({"gardners_discount_pct": 120, "revenue_opportunity_gbp": -5, "shop_size": "huge"})
    res = client_with(StubModel(reply=reply)).post("/api/extract", json={"transcript": "x", "today": "2026-12-09"}).json()
    assert res["fields"]["gardners_discount_pct"] is None
    assert res["fields"]["revenue_opportunity_gbp"] is None
    assert res["fields"]["shop_size"] is None


def test_shouldAskForMissingRequiredFieldsWhenTranscriptIsThin() -> None:
    res = client_with(StubModel(reply="{}")).post("/api/extract", json={"transcript": "Nice chat.", "today": "2026-12-09"}).json()
    assert res["missing_required"] == ["shop_name", "decision_maker", "current_suppliers", "main_objection", "next_step"]
    assert len(res["questions"]) == 5


def test_shouldMoveSuggestedTouchToWeekdayWithinThreeWeeksWhenModelSuggestsWeekendOrFarDate() -> None:
    weekend = client_with(StubModel(reply=json.dumps({"suggested_next_touch": "2026-12-12"}))).post("/api/extract", json={"transcript": "x", "today": "2026-12-09"}).json()
    far = client_with(StubModel(reply=json.dumps({"suggested_next_touch": "2027-03-01"}))).post("/api/extract", json={"transcript": "x", "today": "2026-12-09"}).json()
    assert weekend["suggested_next_touch"] == "2026-12-14"
    assert far["suggested_next_touch"] == "2026-12-16"


def test_shouldReturnCanaryKeysWhenCalledWithTranscriptOnly() -> None:
    res = client_with(StubModel(fail=True)).post("/api/extract", json={"transcript": SAMPLE}).json()
    for key in ["shop_name", "contact_name", "current_supplier", "current_discount_pct", "interest_level", "next_action", "follow_up_day"]:
        assert key in res
    assert res["current_supplier"] == "Gardners"
    assert res["current_discount_pct"] == 40


def test_shouldNeverMentionAiWhenModelScriptContainsIt() -> None:
    reply = json.dumps({"opener": "Our AI found you", "points": ["AI picks books", "Margin", "Delivery"], "objection_replies": [], "close": "Try one category"})
    body = {"shop_name": "X", "size": "small", "specialism": "general", "current_suppliers": ["Gardners"], "main_objection": None, "similar_outcomes": []}
    res = client_with(StubModel(reply=reply)).post("/api/talking-points", json=body).json()
    text = json.dumps(res)
    assert " AI " not in f" {text} " and "AI " not in res["opener"]


def test_shouldFallBackToRuleScriptWhenModelFails() -> None:
    body = {"shop_name": "X", "size": "small", "specialism": "children's", "current_suppliers": ["Gardners"], "main_objection": "range too small", "similar_outcomes": []}
    res = client_with(StubModel(fail=True)).post("/api/talking-points", json=body).json()
    assert res["engine"] == "rules"
    assert len(res["points"]) == 3
    assert any("2 to 4 days" in o["reply"] for o in res["objection_replies"])
    assert "Ingram" not in json.dumps(res)


def test_shouldReturnRuleSuggestionsWhenModelFails() -> None:
    summary = {"reps": [{"name": "A", "trend_pct": -20, "falling_accounts": 2, "win_rate": 40}], "top_loss_reasons": [{"label": "Range felt too small", "count": 9}], "unworked_likely_leads": 30}
    res = client_with(StubModel(fail=True)).post("/api/insights", json={"summary": summary}).json()
    assert res["engine"] == "rules"
    assert len(res["suggestions"]) >= 2


def test_shouldHideBackfillSupplierWhenModelNamesIt() -> None:
    reply = json.dumps({"opener": "Hi", "points": ["We get it from Ingram in 2 days", "Margin", "Delivery"], "objection_replies": [], "close": "Try us"})
    body = {"shop_name": "X", "size": "small", "specialism": "general", "current_suppliers": [], "main_objection": None, "similar_outcomes": []}
    res = client_with(StubModel(reply=reply)).post("/api/talking-points", json=body).json()
    assert "Ingram" not in json.dumps(res)


GOLDEN = (
    "Rep: Morning Sarah, thanks for having me at Hill Street Books. Owner: No problem. We get most of our stock from Gardners "
    "at the moment, about 40% off, next day if we order by 4. Rep: We do 50% off RRP and next-day delivery. Owner: Interesting. "
    "Our big sellers are children's books and local history. Send me a trial order form for 20 copies of The Wild Robot and "
    "I'll look at it Friday. Rep: Will do, I'll follow up Friday at 10."
)


def test_shouldMatchOrderWallGoldenValuesWhenModelUnavailable() -> None:
    res = client_with(StubModel(fail=True)).post("/api/extract", json={"transcript": GOLDEN, "today": "2026-12-07"}).json()
    assert (res["shop_name"], res["contact_name"], res["current_supplier"], res["current_discount_pct"]) == ("Hill Street Books", "Sarah", "Gardners", 40)
    assert res["interest_level"] == "high"
    assert res["follow_up_day"] == "2026-12-11"


def test_shouldUseNamedWeekdayForFollowUpWhenModelSuggestsAnotherDate() -> None:
    res = client_with(StubModel(reply=json.dumps({"suggested_next_touch": "2026-12-15"}))).post(
        "/api/extract", json={"transcript": GOLDEN, "today": "2026-12-07"}).json()
    assert res["follow_up_day"] == "2026-12-11"
