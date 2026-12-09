import { describe, expect, it } from 'vitest'
import { topReasons, similarOutcomes, winRate } from './winLoss'
import { createOutcome } from './testData'

describe('winLoss', () => {
  it('shouldCountReasonsByResultWhenRanking', () => {
    const outcomes = [
      createOutcome({ id: '1', result: 'won', reason_code: 'margin_50' }),
      createOutcome({ id: '2', result: 'won', reason_code: 'margin_50' }),
      createOutcome({ id: '3', result: 'won', reason_code: 'one_category' }),
      createOutcome({ id: '4', result: 'lost', reason_code: 'range_size' }),
    ]

    const won = topReasons(outcomes, 'won')

    expect(won[0]).toMatchObject({ code: 'margin_50', count: 2, share: 67 })
    expect(won[1]).toMatchObject({ code: 'one_category', count: 1 })
  })

  it('shouldPreferSameSizeAndSpecialismWhenFindingSimilarShops', () => {
    const outcomes = [
      createOutcome({ id: 'far', size: 'large', specialism: 'academic' }),
      createOutcome({ id: 'close', size: 'small', specialism: "children's" }),
      createOutcome({ id: 'half', size: 'small', specialism: 'general' }),
    ]

    const similar = similarOutcomes(outcomes, { size: 'small', specialism: "children's" }, 2)

    expect(similar.map((o) => o.id)).toEqual(['close', 'half'])
  })

  it('shouldReturnZeroWinRateWhenNoOutcomes', () => {
    expect(winRate([])).toBe(0)
  })
})
