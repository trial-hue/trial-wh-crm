"""Fox & Fable field API: visit extraction, talking points and manager suggestions.

The model only proposes values inside a strict Pydantic schema. Deterministic code validates
bounds, decides what is still missing, fixes dates, strips banned words and falls back to
plain rules whenever the model is unavailable or returns something invalid.
"""

from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from datetime import date, timedelta
from typing import Literal, Protocol

from fastapi import Depends, FastAPI, Request
from pydantic import BaseModel, Field, ValidationError, field_validator

GATEWAY_URL = "https://ai-gateway.vercel.sh/v1/chat/completions"
FAST_MODEL = os.getenv("FF_FAST_MODEL", "anthropic/claude-haiku-5.5")
SMART_MODEL = os.getenv("FF_SMART_MODEL", "anthropic/claude-sonnet-5")
REQUIRED_FIRST_VISIT = ["shop_name", "decision_maker", "current_suppliers", "main_objection", "next_step"]
QUESTIONS = {
    "shop_name": "What is the shop called?",
    "decision_maker": "Who makes the buying decision?",
    "current_suppliers": "Who do they buy from today?",
    "main_objection": "What is their main reason not to switch?",
    "next_step": "What did you agree as the next step?",
}
MAX_TOUCH_DAYS = 21
DEFAULT_TOUCH_DAYS = 7


LAST_MODEL_ERROR: dict[str, str] = {}


class ModelUnavailable(Exception):
    pass


class Model(Protocol):
    def complete(self, system: str, user: str) -> str: ...


class GatewayModel:
    def __init__(self, token: str | None, model: str) -> None:
        self.token = token
        self.model = model

    def complete(self, system: str, user: str) -> str:
        if not self.token:
            LAST_MODEL_ERROR["error"] = "no gateway credentials"
            raise ModelUnavailable("no gateway credentials")
        body = json.dumps({
            "model": self.model,
            "max_tokens": 1500,
            "temperature": 0.2,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        }).encode()
        req = urllib.request.Request(GATEWAY_URL, data=body, method="POST", headers={
            "Authorization": f"Bearer {self.token}", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=25) as res:
                payload = json.loads(res.read())
            return str(payload["choices"][0]["message"]["content"])
        except Exception as exc:  # network, auth, quota: all mean "use the rules"
            detail = exc.read().decode()[:300] if isinstance(exc, urllib.error.HTTPError) else ""
            LAST_MODEL_ERROR["error"] = f"{type(exc).__name__}: {exc} {detail}".strip()
            raise ModelUnavailable(str(exc)) from exc


class AnthropicModel:
    """Direct Anthropic Messages API, used when ANTHROPIC_API_KEY is set."""

    def __init__(self, key: str, model: str) -> None:
        self.key = key
        self.model = model

    def complete(self, system: str, user: str) -> str:
        body = json.dumps({"model": self.model, "max_tokens": 1500, "temperature": 0.2, "system": system,
                           "messages": [{"role": "user", "content": user}]}).encode()
        req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=body, method="POST", headers={
            "x-api-key": self.key, "anthropic-version": "2023-06-01", "content-type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=25) as res:
                payload = json.loads(res.read())
            return "".join(str(b.get("text", "")) for b in payload["content"] if b.get("type") == "text")
        except Exception as exc:
            detail = exc.read().decode()[:300] if isinstance(exc, urllib.error.HTTPError) else ""
            LAST_MODEL_ERROR["error"] = f"{type(exc).__name__}: {exc} {detail}".strip()
            raise ModelUnavailable(str(exc)) from exc


def build_model(request: Request, gateway_model: str) -> Model:
    key = os.getenv("ANTHROPIC_API_KEY")
    if key:
        return AnthropicModel(key, gateway_model.split("/", 1)[-1].replace(".", "-"))
    return GatewayModel(gateway_token(request), gateway_model)


def gateway_token(request: Request) -> str | None:
    return os.getenv("AI_GATEWAY_API_KEY") or request.headers.get("x-vercel-oidc-token") or os.getenv("VERCEL_OIDC_TOKEN")


def get_model(request: Request) -> Model:
    return build_model(request, FAST_MODEL)


def get_smart_model(request: Request) -> Model:
    return build_model(request, SMART_MODEL)


# ---------- schema ----------

ShopSize = Literal["small", "medium", "large"]


class VisitFields(BaseModel):
    shop_name: str | None = None
    contact_name: str | None = None
    revenue_opportunity_gbp: int | None = None
    current_suppliers: list[str] | None = None
    gardners_discount_pct: float | None = None
    top_likes: list[str] | None = None
    top_dislikes: list[str] | None = None
    till_system: str | None = None
    ordering_method: str | None = None
    order_frequency: str | None = None
    uses_returns: bool | None = None
    gardners_ties: list[str] | None = None
    specialism: str | None = None
    shop_size: ShopSize | None = None
    decision_maker: str | None = None
    main_objection: str | None = None
    next_step: str | None = None


class ModelVisit(VisitFields):
    suggested_next_touch: str | None = None


def _clean_list(values: object, limit: int) -> list[str] | None:
    if not isinstance(values, list):
        return None
    items = [str(v).strip() for v in values if str(v).strip()]
    return items[:limit] or None


def sanitise_fields(raw: dict[str, object]) -> tuple[VisitFields, str | None]:
    """Coerce whatever the model said into the schema, dropping anything out of bounds."""
    data: dict[str, object] = {}
    for key in VisitFields.model_fields:
        value = raw.get(key)
        if value in ("", "null", "unknown", "Unknown"):
            value = None
        data[key] = value
    for key, limit in (("current_suppliers", 6), ("top_likes", 3), ("top_dislikes", 3), ("gardners_ties", 4)):
        data[key] = _clean_list(data[key], limit)
    disc = data["gardners_discount_pct"]
    data["gardners_discount_pct"] = disc if isinstance(disc, (int, float)) and 0 < disc <= 60 else None
    rev = data["revenue_opportunity_gbp"]
    data["revenue_opportunity_gbp"] = int(rev) if isinstance(rev, (int, float)) and 0 < rev <= 2_000_000 else None
    if data["shop_size"] not in ("small", "medium", "large"):
        data["shop_size"] = None
    if not isinstance(data["uses_returns"], bool):
        data["uses_returns"] = None
    for key in ("shop_name", "contact_name", "till_system", "ordering_method", "order_frequency", "specialism", "decision_maker", "main_objection", "next_step"):
        if data[key] is not None:
            data[key] = str(data[key]).strip()[:200] or None
    try:
        fields = VisitFields.model_validate(data)
    except ValidationError:
        fields = VisitFields()
    touch = raw.get("suggested_next_touch")
    return fields, touch if isinstance(touch, str) else None


def missing_required(fields: VisitFields) -> list[str]:
    missing = []
    for key in REQUIRED_FIRST_VISIT:
        value = getattr(fields, key)
        if value is None or (isinstance(value, list) and not value):
            missing.append(key)
    return missing


def fix_next_touch(suggested: str | None, today: date) -> str:
    try:
        target = date.fromisoformat(suggested) if suggested else today + timedelta(days=DEFAULT_TOUCH_DAYS)
    except ValueError:
        target = today + timedelta(days=DEFAULT_TOUCH_DAYS)
    if target <= today or target > today + timedelta(days=MAX_TOUCH_DAYS):
        target = today + timedelta(days=DEFAULT_TOUCH_DAYS)
    if target.weekday() == 5:
        target += timedelta(days=2)
    elif target.weekday() == 6:
        target += timedelta(days=1)
    return target.isoformat()


# ---------- deterministic fallback extractor ----------

WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


def rules_touch(text: str, today: date) -> str | None:
    """A weekday the rep explicitly named for the follow-up, as the next such date after today."""
    m = re.search(r"\b(?:follow(?:ing)? up|call(?:ing)? back|pop(?:ping)? back|look at it|get back to (?:you|me|her|him|them))\b[^.]*?\b(?:on |next )?(" + "|".join(WEEKDAYS) + r")\b", text, re.I)
    if not m:
        return None
    ahead = (WEEKDAYS.index(m.group(1).lower()) - today.weekday()) % 7 or 7
    return (today + timedelta(days=ahead)).isoformat()


SUPPLIERS = ["Gardners", "Bertrams", "Ingram", "Faber", "Penguin", "Macmillan", "HarperCollins", "Bloomsbury", "Waterstones"]
TILLS = ["Gardlink", "Batch", "Bookstore Plus", "Shopify POS", "Square", "Lightspeed", "Hive"]
SPECIALISMS = ["children's", "literary fiction", "crime", "sci-fi", "fantasy", "romance", "history", "travel", "cookery", "art", "comics", "graphic novels", "academic", "poetry", "politics"]


def rules_extract(text: str) -> VisitFields:
    t = text.lower()
    suppliers = [s for s in SUPPLIERS if s.lower() in t]
    disc = re.search(r"(\d{2})\s*(?:%|per ?cent)", t)
    money = re.search(r"(\d+(?:\.\d+)?)\s*(grand|thousand|k a year|k per year|k a yr)", t) or re.search(r"£\s?(\d[\d,]*)", t)
    revenue: int | None = None
    if money:
        num = float(money.group(1).replace(",", ""))
        revenue = int(num * 1000) if len(money.groups()) > 1 and money.group(2) else int(num)
    size: ShopSize | None = next((s for s in ("small", "medium", "large") if s in t), None)
    spec = next((s for s in SPECIALISMS if s in t), None)
    owner = re.search(r"\b(?i:spoke to|spoke with|met)\s+([A-Z][a-z]+)", text) or re.search(
        r"\b(?:Morning|Afternoon|Hi|Hello|Hey|Thanks)\s+([A-Z][a-z]+)\b", text) or re.search(r"\b(?i:with)\s+([A-Z][a-z]+)", text)
    shop = re.search(r"\b(?:at|left|visited)\s+((?:The\s)?[A-Z][\w']*(?:\s(?:and|&|[A-Z][\w']*))*)", text)
    next_step = re.search(r"next step(?: is)?[:,]?\s*([^.]+)", text, re.I) or re.search(
        r"((?:send|sending|drop off|bring)[^.]*\btrial order[^.]*)", text, re.I) or re.search(r"((?:follow up|call back|pop back)[^.]*)", text, re.I)
    objection = re.search(r"(?:main (?:worry|concern|objection)(?: is)?(?: that)?)\s*([^.]+)", text, re.I)
    ties = [x for x in ("Gardlink", "Hive") if x.lower() in t]
    return VisitFields(
        shop_name=shop.group(1).strip() if shop else None,
        contact_name=owner.group(1) if owner else None,
        decision_maker=(f"{owner.group(1)} (owner)" if owner and ("owns" in t or "owner" in t) else None),
        current_suppliers=suppliers or None,
        gardners_discount_pct=float(disc.group(1)) if disc and 0 < int(disc.group(1)) <= 60 else None,
        revenue_opportunity_gbp=revenue,
        till_system=next((x for x in TILLS if x.lower() in t), None),
        ordering_method="Online via Gardlink" if "gardlink" in t and "order" in t else None,
        order_frequency=(m.group(0) if (m := re.search(r"(?:once|twice|three times) a (?:week|month)|weekly|monthly", t)) else None),
        uses_returns=True if "use returns" in t or "do use returns" in t else (False if "no returns" in t else None),
        gardners_ties=ties or None,
        specialism=spec,
        shop_size=size,
        main_objection=objection.group(1).strip() if objection else None,
        next_step=next_step.group(1).strip() if next_step else None,
    )


# ---------- talking points ----------

BANNED = re.compile(r"\b(AI|A\.I\.|artificial intelligence|machine learning|algorithm|LLM|model)\b", re.I)
HIDDEN_SUPPLIER = re.compile(r"\b(?:from|via|through|using) Ingram\b|\bIngram\b", re.I)
OBJECTION_REPLIES = {
    "range": ("Gardners has 300k titles, you only have 60k",
              "Our 60k covers what sells in a shop like yours. Anything else in print we can get you in 2 to 4 days, on the same invoice."),
    "delivery": ("I'm not sure you'll deliver on time",
                 "We deliver next day, and we publish our delivery scorecard every week so you can check us rather than trust us."),
    "happy": ("I'm happy with Gardners",
              "Keep them. Try us on one category alongside Gardners and compare the margin after a month."),
    "ties": ("Everything runs through Gardlink",
             "You don't have to move your till. Start with one category ordered from us, and keep Gardlink for the rest."),
}


def strip_banned(text: str) -> str:
    text = HIDDEN_SUPPLIER.sub("from our partner network", text)
    return re.sub(r"\s{2,}", " ", BANNED.sub("", text)).strip()


class TalkingPointsIn(BaseModel):
    shop_name: str
    size: str | None = None
    specialism: str | None = None
    current_suppliers: list[str] = Field(default_factory=list)
    main_objection: str | None = None
    similar_outcomes: list[dict[str, object]] = Field(default_factory=list)


class ObjectionReply(BaseModel):
    objection: str
    reply: str


class Script(BaseModel):
    opener: str
    points: list[str]
    objection_replies: list[ObjectionReply]
    close: str

    @field_validator("points")
    @classmethod
    def three_points(cls, v: list[str]) -> list[str]:
        if len(v) < 3:
            raise ValueError("need three points")
        return v[:3]


def pick_objections(main: str | None) -> list[str]:
    keys: list[str] = []
    m = (main or "").lower()
    if any(w in m for w in ("range", "60k", "300k", "titles", "small")):
        keys.append("range")
    if any(w in m for w in ("deliver", "late", "reliab")):
        keys.append("delivery")
    if any(w in m for w in ("gardlink", "hive", "till", "two systems", "tied")):
        keys.append("ties")
    if any(w in m for w in ("happy", "loyal", "relationship")):
        keys.append("happy")
    for k in ("range", "delivery", "happy"):
        if k not in keys:
            keys.append(k)
    return keys[:3]


def rules_script(req: TalkingPointsIn) -> Script:
    wins = [o for o in req.similar_outcomes if o.get("result") == "won"]
    spec = req.specialism or "general"
    first_category = "children's" if spec == "general" else spec
    proof = f"{len(wins)} shops like yours" if wins else "Shops like yours"
    return Script(
        opener=f"I'm not here to replace Gardners. I'd like to show you how {first_category} could earn you more margin from next week.",
        points=[
            "We give 50% off RRP. Most shops get 35 to 45% from Gardners, so on a £2,000 month that's £100 to £300 back in your till.",
            f"{proof} started with one category alongside Gardners and kept going once they saw the margin.",
            "Next-day delivery, with a public weekly scorecard, and any other title in print arrives in 2 to 4 days on the same invoice.",
        ],
        objection_replies=[ObjectionReply(objection=OBJECTION_REPLIES[k][0], reply=OBJECTION_REPLIES[k][1]) for k in pick_objections(req.main_objection)],
        close=f"Shall we do a small trial order on {first_category} this week, and I'll come back in a fortnight to compare the numbers with you?",
    )


def scrub_script(script: Script) -> Script:
    return Script(
        opener=strip_banned(script.opener),
        points=[strip_banned(p) for p in script.points],
        objection_replies=[ObjectionReply(objection=strip_banned(o.objection), reply=strip_banned(o.reply)) for o in script.objection_replies],
        close=strip_banned(script.close),
    )


# ---------- manager suggestions ----------

class Suggestion(BaseModel):
    title: str
    detail: str
    evidence: str


class Suggestions(BaseModel):
    suggestions: list[Suggestion]


def rules_insights(summary: dict[str, object]) -> list[Suggestion]:
    out: list[Suggestion] = []
    reps = summary.get("reps")
    if isinstance(reps, list):
        for r in reps:
            if isinstance(r, dict) and isinstance(r.get("trend_pct"), (int, float)) and r["trend_pct"] < -10:
                out.append(Suggestion(title=f"Ride along with {r.get('name')} this week",
                                      detail="Revenue in their patch is falling. Visit the falling accounts together and agree a reorder plan for each.",
                                      evidence=f"{r.get('name')}: {r['trend_pct']}% vs previous 8 weeks, {r.get('falling_accounts')} falling accounts"))
    flagged = summary.get("flagged_accounts")
    if isinstance(flagged, list):
        falling = [f for f in flagged if isinstance(f, dict) and any("down" in str(r) for r in f.get("reasons", []) if isinstance(f.get("reasons"), list))]
        if falling:
            names = ", ".join(str(f.get("name")) for f in falling[:3])
            out.append(Suggestion(title="Book a visit to every falling account in the next 7 days",
                                  detail="Falling orders usually mean Gardners or a direct publisher has won the shelf back. Go in with a seasonal frontlist offer, not a check-in.",
                                  evidence=f"{len(falling)} accounts down 15%+ on the previous 8 weeks, including {names}"))
    losses = summary.get("top_loss_reasons")
    if isinstance(losses, list) and losses and isinstance(losses[0], dict):
        top = losses[0]
        out.append(Suggestion(title="Lead with the answer to the top loss reason",
                              detail="Make the reply to this objection the second line of every first-visit script and add proof (2-4 day special-order turnaround, scorecard printout).",
                              evidence=f"Top loss reason: {top.get('label')} ({top.get('count')} shops)"))
    leads = summary.get("unworked_likely_leads")
    if isinstance(leads, int) and leads > 0:
        out.append(Suggestion(title="Assign new openings before Gardners gets there",
                              detail="New shops have no supplier habit yet. Give each rep their five nearest likely openings this week.",
                              evidence=f"{leads} likely openings not yet picked by any rep"))
    return out[:5]


def parse_json(text: str) -> dict[str, object]:
    match = re.search(r"\{.*\}", text, re.S)
    if not match:
        raise ValueError("no json")
    value = json.loads(match.group(0))
    if not isinstance(value, dict):
        raise ValueError("not an object")
    return value


# ---------- API ----------

app = FastAPI(title="Fox & Fable field API")


class ExtractIn(BaseModel):
    transcript: str = Field(max_length=20000)
    today: str | None = None


EXTRACT_SYSTEM = (
    "You turn a bookshop sales rep's spoken visit notes into JSON. Only use facts stated in the notes; use null when not said. "
    "Keys: shop_name, contact_name, revenue_opportunity_gbp (integer £ per year), current_suppliers (list), gardners_discount_pct (number), "
    "top_likes (max 3, what they like about current supplier), top_dislikes (max 3), till_system, ordering_method, order_frequency, "
    "uses_returns (boolean), gardners_ties (list e.g. Gardlink, Hive), specialism, shop_size (small|medium|large), decision_maker, "
    "main_objection, next_step, suggested_next_touch (ISO date the rep should follow up, a weekday within 3 weeks of today). Reply with JSON only."
)


@app.post("/api/extract")
def extract(body: ExtractIn, model: Model = Depends(get_model)) -> dict[str, object]:
    today = date.fromisoformat(body.today) if body.today else date.today()
    engine = "model"
    try:
        raw = parse_json(model.complete(EXTRACT_SYSTEM, f"Today is {today.isoformat()}.\n\nNotes:\n{body.transcript}"))
        fields, touch = sanitise_fields(raw)
    except (ModelUnavailable, ValueError, json.JSONDecodeError):
        fields, touch, engine = rules_extract(body.transcript), None, "rules"
    missing = missing_required(fields)
    next_touch = fix_next_touch(rules_touch(body.transcript, today) or touch, today)
    interest = "high" if fields.next_step and ("trial" in fields.next_step.lower() or "order" in fields.next_step.lower()) else ("medium" if fields.next_step else "low")
    return {
        "fields": fields.model_dump(),
        "missing_required": missing,
        "questions": [{"field": k, "question": QUESTIONS[k]} for k in missing],
        "suggested_next_touch": next_touch,
        "engine": engine,
        # flat keys used by the order-wall canary
        "shop_name": fields.shop_name,
        "contact_name": fields.contact_name,
        "current_supplier": (fields.current_suppliers or [None])[0],
        "current_discount_pct": fields.gardners_discount_pct,
        "interest_level": interest,
        "next_action": fields.next_step,
        "follow_up_day": next_touch,
    }


TALK_SYSTEM = (
    "You write a short, plain-English script for a book wholesaler's sales rep visiting an independent bookshop. The rep is not technical. "
    "Facts you may use: we give 50% off RRP vs Gardners' 35-45%; next-day delivery; a published weekly delivery scorecard; any title we don't stock can be special-ordered in 2-4 days on the same invoice (never name the partner supplier behind this); "
    "shops can start with one category alongside Gardners. Never mention AI, software, models or data. Use the similar shop outcomes as evidence. "
    'Reply with JSON only: {"opener": str, "points": [3 short strings], "objection_replies": [{"objection": str, "reply": str}] (2-3 items), "close": str}.'
)


@app.post("/api/talking-points")
def talking_points(body: TalkingPointsIn, model: Model = Depends(get_model)) -> dict[str, object]:
    try:
        script = Script.model_validate(parse_json(model.complete(TALK_SYSTEM, body.model_dump_json())))
        engine = "model"
    except (ModelUnavailable, ValueError, ValidationError, json.JSONDecodeError):
        script, engine = rules_script(body), "rules"
    return {**scrub_script(script).model_dump(), "engine": engine}


class InsightsIn(BaseModel):
    summary: dict[str, object]


INSIGHTS_SYSTEM = (
    "You advise the sales lead of a UK book wholesaler that sells to independent bookshops against Gardners. Given team figures, give 3-5 specific, "
    "actionable improvements for the next two weeks. Each must cite numbers from the input as evidence. "
    'Reply with JSON only: {"suggestions": [{"title": str, "detail": str, "evidence": str}]}.'
)


@app.post("/api/insights")
def insights(body: InsightsIn, model: Model = Depends(get_smart_model)) -> dict[str, object]:
    try:
        result = Suggestions.model_validate(parse_json(model.complete(INSIGHTS_SYSTEM, json.dumps(body.summary))))
        if not result.suggestions:
            raise ValueError("empty")
        return {"suggestions": [s.model_dump() for s in result.suggestions[:5]], "engine": "model"}
    except (ModelUnavailable, ValueError, ValidationError, json.JSONDecodeError):
        return {"suggestions": [s.model_dump() for s in rules_insights(body.summary)], "engine": "rules"}


@app.get("/api/health")
def health(request: Request) -> dict[str, object]:
    return {"status": "ok", "gateway_credentials": gateway_token(request) is not None, "last_model_error": LAST_MODEL_ERROR.get("error"),
            "fast_model": FAST_MODEL, "smart_model": SMART_MODEL}
