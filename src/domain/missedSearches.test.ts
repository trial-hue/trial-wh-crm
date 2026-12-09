import { describe, expect, it } from 'vitest'
import { missedSearches } from './missedSearches'
import type { SearchEvent } from './types'

const NOW = new Date('2026-12-09T12:00:00Z')
const ev = (term: string, daysAgo: number, result_count = 0): SearchEvent => ({
  term, normalized_term: term.toLowerCase(), result_count,
  occurred_at: new Date(NOW.getTime() - daysAgo * 86_400_000).toISOString(),
})

describe('missedSearches', () => {
  it('shouldRankTermsByCountWhenSearchesFoundNothing', () => {
    const events = [ev('Onyx Storm', 1), ev('onyx storm', 2), ev('Dog Man', 1)]

    const result = missedSearches(events, NOW)

    expect(result.map((r) => [r.term, r.count])).toEqual([['Onyx Storm', 2], ['Dog Man', 1]])
  })

  it('shouldIgnoreSearchesWhenOlderThanWindowOrWithResults', () => {
    const events = [ev('Old', 8), ev('Found', 1, 3), ev('Fresh', 6)]

    expect(missedSearches(events, NOW).map((r) => r.term)).toEqual(['Fresh'])
  })

  it('shouldFlagStockItWhenCountReachesThreshold', () => {
    const events = Array.from({ length: 10 }, () => ev('Sunrise on the Reaping', 1)).concat([ev('Lego', 1)])

    const result = missedSearches(events, NOW)

    expect(result.find((r) => r.term === 'Sunrise on the Reaping')?.stockIt).toBe(true)
    expect(result.find((r) => r.term === 'Lego')?.stockIt).toBe(false)
  })
})
