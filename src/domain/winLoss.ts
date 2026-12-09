import type { Outcome, ShopSize } from './types'

export const REASON_LABELS: Record<string, string> = {
  margin_50: '50% off RRP beat their margin',
  next_day: 'Next-day delivery',
  one_category: 'Started with one category alongside Gardners',
  ingram_backfill: '2-4 day special orders covered the range gap',
  scorecard: 'Published delivery scorecard',
  rep_relationship: 'In-person relationship with the rep',
  range_size: 'Range felt too small (60k vs 300k)',
  delivery_doubt: 'Doubted our delivery',
  happy_gardners: 'Happy with Gardners',
  gardlink_lock: 'Tied in by Gardlink / Hive',
  returns_terms: 'Wanted Gardners-style returns',
  no_decision_maker: 'Never reached the decision maker',
}

export interface ReasonCount {
  code: string
  label: string
  count: number
  share: number
}

export function topReasons(outcomes: Outcome[], result: 'won' | 'lost'): ReasonCount[] {
  const relevant = outcomes.filter((o) => o.result === result)
  const counts = new Map<string, number>()
  for (const o of relevant) counts.set(o.reason_code, (counts.get(o.reason_code) ?? 0) + 1)
  return [...counts.entries()]
    .map(([code, count]) => ({ code, label: REASON_LABELS[code] ?? code, count, share: Math.round((count / relevant.length) * 100) }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
}

export interface ShopProfile {
  size: ShopSize | null
  specialism: string | null
}

function similarity(o: Outcome, profile: ShopProfile): number {
  return (o.size === profile.size ? 1 : 0) + (o.specialism === profile.specialism ? 2 : 0)
}

export function similarOutcomes(outcomes: Outcome[], profile: ShopProfile, limit: number): Outcome[] {
  return [...outcomes]
    .map((o) => ({ o, score: similarity(o, profile) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.o.decided_at.localeCompare(a.o.decided_at))
    .slice(0, limit)
    .map((x) => x.o)
}

export function winRate(outcomes: Outcome[]): number {
  if (outcomes.length === 0) return 0
  return Math.round((outcomes.filter((o) => o.result === 'won').length / outcomes.length) * 100)
}
