import type { SearchEvent } from './types'

export interface MissedSearch {
  term: string
  count: number
  stockIt: boolean
}

const DAY_MS = 86_400_000

/** Top shop-site searches that found nothing, over the last `days` days. */
export function missedSearches(events: SearchEvent[], now: Date, days = 7, flagAt = 10, limit = 8): MissedSearch[] {
  const since = now.getTime() - days * DAY_MS
  const groups = new Map<string, { count: number; spellings: Map<string, number> }>()
  for (const e of events) {
    const at = new Date(e.occurred_at).getTime()
    if (e.result_count !== 0 || at < since || at > now.getTime()) continue
    const key = e.normalized_term.trim().toLowerCase()
    if (!key) continue
    const g = groups.get(key) ?? { count: 0, spellings: new Map<string, number>() }
    g.count += 1
    g.spellings.set(e.term.trim(), (g.spellings.get(e.term.trim()) ?? 0) + 1)
    groups.set(key, g)
  }
  return [...groups.values()]
    .map((g) => {
      const term = [...g.spellings.entries()].sort((a, b) => b[1] - a[1])[0][0]
      return { term, count: g.count, stockIt: g.count >= flagAt }
    })
    .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term))
    .slice(0, limit)
}
