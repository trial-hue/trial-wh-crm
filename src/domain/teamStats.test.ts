import { describe, expect, it } from 'vitest'
import { repPerformance } from './teamStats'
import { createAccount, createOrder, createOutcome } from './testData'
import type { Rep } from './types'

const today = new Date('2026-12-09T12:00:00Z')
const rep: Rep = { id: 'rep-a', tenant_id: 'fox-and-fable', name: 'Ann Rep', territory: 'North', home_lat: 51.5, home_lng: -0.1 }

describe('teamStats', () => {
  it('shouldSumRevenueOnlyForTheRepsAccountsWhenBuildingPerformance', () => {
    const mine = createAccount({ id: 'mine', rep_id: 'rep-a' })
    const theirs = createAccount({ id: 'theirs', rep_id: 'rep-b' })
    const orders = [createOrder('mine', '2026-12-01T10:00:00Z', 400), createOrder('theirs', '2026-12-01T10:00:00Z', 900)]

    const [row] = repPerformance([rep], [mine, theirs], orders, [], [], today)

    expect(row?.last8WeeksGbp).toBe(400)
    expect(row?.customers).toBe(1)
  })

  it('shouldCountFallingAccountsWhenTrendDropsPastThreshold', () => {
    const falling = createAccount({ id: 'f', rep_id: 'rep-a' })
    const orders = [createOrder('f', '2026-09-01T10:00:00Z', 1000), createOrder('f', '2026-11-20T10:00:00Z', 200)]

    const [row] = repPerformance([rep], [falling], orders, [], [], today)

    expect(row?.fallingAccounts).toBe(1)
  })

  it('shouldUseRepOutcomesWhenCalculatingWinRate', () => {
    const outcomes = [createOutcome({ id: '1', rep_id: 'rep-a', result: 'won' }), createOutcome({ id: '2', rep_id: 'rep-a', result: 'lost' })]

    const [row] = repPerformance([rep], [], [], [], outcomes, today)

    expect(row?.winRate).toBe(50)
  })
})
