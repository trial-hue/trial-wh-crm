import type { Outcome, VisitFields } from '../domain/types'

export interface ExtractResponse {
  fields: VisitFields
  missing_required: string[]
  questions: { field: string; question: string }[]
  suggested_next_touch: string | null
  engine: 'model' | 'rules'
}

export interface TalkingPointsRequest {
  shop_name: string
  size: string | null
  specialism: string | null
  current_suppliers: string[]
  main_objection: string | null
  similar_outcomes: Pick<Outcome, 'result' | 'reason_code' | 'note' | 'size' | 'specialism' | 'account_name'>[]
}

export interface TalkingPointsResponse {
  opener: string
  points: string[]
  objection_replies: { objection: string; reply: string }[]
  close: string
  engine: 'model' | 'rules'
}

export interface Suggestion {
  title: string
  detail: string
  evidence: string
}

export interface InsightsResponse {
  suggestions: Suggestion[]
  engine: 'model' | 'rules'
}

export interface Api {
  extract(transcript: string, today: string): Promise<ExtractResponse>
  talkingPoints(req: TalkingPointsRequest): Promise<TalkingPointsResponse>
  insights(summary: Record<string, unknown>): Promise<InsightsResponse>
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error(`Request failed (${res.status})`)
  return (await res.json()) as T
}

export const httpApi: Api = {
  extract: (transcript, today) => post<ExtractResponse>('/api/extract', { transcript, today }),
  talkingPoints: (req) => post<TalkingPointsResponse>('/api/talking-points', req),
  insights: (summary) => post<InsightsResponse>('/api/insights', { summary }),
}
