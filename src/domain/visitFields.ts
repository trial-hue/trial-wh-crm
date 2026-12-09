import { addDays, daysBetween, toIsoDate } from './dates'
import type { VisitFields } from './types'

export type FieldKey = keyof VisitFields

export const REQUIRED_FIRST_VISIT = ['shop_name', 'decision_maker', 'current_suppliers', 'main_objection', 'next_step'] as const satisfies readonly FieldKey[]

export interface FieldMeta {
  key: FieldKey
  label: string
  question: string
  kind: 'text' | 'list' | 'number' | 'boolean' | 'size'
}

export const FIELD_META: FieldMeta[] = [
  { key: 'shop_name', label: 'Shop', question: 'What is the shop called?', kind: 'text' },
  { key: 'contact_name', label: 'Who you spoke to', question: 'Who did you speak to?', kind: 'text' },
  { key: 'decision_maker', label: 'Who decides', question: 'Who makes the buying decision?', kind: 'text' },
  { key: 'current_suppliers', label: 'Current suppliers', question: 'Who do they buy from today?', kind: 'list' },
  { key: 'gardners_discount_pct', label: 'Gardners discount %', question: 'What discount do they get from Gardners?', kind: 'number' },
  { key: 'revenue_opportunity_gbp', label: 'Opportunity (£ / year)', question: 'Roughly how much could they spend with us a year?', kind: 'number' },
  { key: 'top_likes', label: 'Top 3 likes', question: 'What do they like about their current supplier?', kind: 'list' },
  { key: 'top_dislikes', label: 'Top 3 dislikes', question: 'What frustrates them about their current supplier?', kind: 'list' },
  { key: 'till_system', label: 'Till / ordering system', question: 'What till or stock system do they use?', kind: 'text' },
  { key: 'ordering_method', label: 'How they order', question: 'How do they place orders (online, phone, rep)?', kind: 'text' },
  { key: 'order_frequency', label: 'How often they order', question: 'How often do they order?', kind: 'text' },
  { key: 'uses_returns', label: 'Uses returns', question: 'Do they rely on returns?', kind: 'boolean' },
  { key: 'gardners_ties', label: 'Ties to Gardners', question: 'Any ties to Gardners, like Gardlink or Hive?', kind: 'list' },
  { key: 'specialism', label: 'Specialism', question: 'What do they specialise in?', kind: 'text' },
  { key: 'shop_size', label: 'Size', question: 'How big is the shop (small, medium, large)?', kind: 'size' },
  { key: 'main_objection', label: 'Main objection', question: 'What is their main reason not to switch?', kind: 'text' },
  { key: 'next_step', label: 'Next step', question: 'What did you agree as the next step?', kind: 'text' },
]

export function emptyVisitFields(): VisitFields {
  return {
    shop_name: null,
    contact_name: null,
    revenue_opportunity_gbp: null,
    current_suppliers: null,
    gardners_discount_pct: null,
    top_likes: null,
    top_dislikes: null,
    till_system: null,
    ordering_method: null,
    order_frequency: null,
    uses_returns: null,
    gardners_ties: null,
    specialism: null,
    shop_size: null,
    decision_maker: null,
    main_objection: null,
    next_step: null,
  }
}

function isBlank(value: VisitFields[FieldKey]): boolean {
  if (value === null) return true
  if (Array.isArray(value)) return value.length === 0
  if (typeof value === 'string') return value.trim() === ''
  return false
}

export function missingRequiredFields(fields: VisitFields): FieldKey[] {
  return REQUIRED_FIRST_VISIT.filter((key) => isBlank(fields[key]))
}

export function questionsFor(keys: FieldKey[]): { field: FieldKey; question: string }[] {
  return keys.map((key) => ({ field: key, question: FIELD_META.find((m) => m.key === key)?.question ?? key }))
}

export function mergeFields(current: VisitFields, incoming: VisitFields): VisitFields {
  const merged: VisitFields = { ...current }
  for (const key of Object.keys(incoming) as FieldKey[]) {
    if (isBlank(current[key]) && !isBlank(incoming[key])) {
      Object.assign(merged, { [key]: incoming[key] })
    }
  }
  return merged
}

export type NextTouchResult = { ok: true; date: string } | { ok: false; message: string }

const MAX_DAYS_AHEAD = 21

export function validateNextTouch(isoDate: string, today: Date): NextTouchResult {
  const todayIso = toIsoDate(today)
  const ahead = daysBetween(todayIso, new Date(isoDate))
  if (Number.isNaN(ahead) || ahead < 1) return { ok: false, message: 'Pick a date after today.' }
  if (ahead > MAX_DAYS_AHEAD) return { ok: false, message: 'Keep the next touch within three weeks so the shop stays warm.' }
  const date = new Date(`${isoDate}T12:00:00Z`)
  const day = date.getUTCDay()
  const shifted = day === 6 ? addDays(date, 2) : day === 0 ? addDays(date, 1) : date
  return { ok: true, date: toIsoDate(shifted) }
}
