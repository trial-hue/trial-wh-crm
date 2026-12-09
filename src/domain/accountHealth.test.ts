import { describe, expect, it } from 'vitest'
import { assessAccount, accountsNeedingAttention, trendPercent } from './accountHealth'
import { createAccount, createOrder } from './testData'

const today = new Date('2026-12-09T12:00:00Z')

describe('accountHealth', () => {
  it('shouldFlagReorderDueWhenLastOrderIsOlderThanUsualGap', () => {
    const account = createAccount({ reorder_every_days: 14 })
    const orders = [createOrder(account.id, '2026-11-15T10:00:00Z', 300)]

    const health = assessAccount(account, orders, today)

    expect(health.reasons.map((r) => r.kind)).toContain('reorder_due')
    expect(health.daysSinceLastOrder).toBe(24)
  })

  it('shouldNotFlagReorderWhenOrderedRecently', () => {
    const account = createAccount({ reorder_every_days: 14 })
    const orders = [createOrder(account.id, '2026-12-05T10:00:00Z', 300)]

    const health = assessAccount(account, orders, today)

    expect(health.reasons.map((r) => r.kind)).not.toContain('reorder_due')
  })

  it('shouldFlagTrendingDownWhenLastEightWeeksFallMoreThanFifteenPercent', () => {
    const account = createAccount()
    const orders = [
      createOrder(account.id, '2026-08-20T10:00:00Z', 1000),
      createOrder(account.id, '2026-09-20T10:00:00Z', 1000),
      createOrder(account.id, '2026-10-20T10:00:00Z', 500),
      createOrder(account.id, '2026-12-01T10:00:00Z', 500),
    ]

    const health = assessAccount(account, orders, today)

    expect(health.trendPct).toBeLessThan(-15)
    expect(health.reasons.map((r) => r.kind)).toContain('trending_down')
  })

  it('shouldFlagFollowUpWhenFollowUpDateIsTodayOrEarlier', () => {
    const account = createAccount({ status: 'prospect', next_follow_up: '2026-12-08', follow_up_note: 'Call back' })

    const health = assessAccount(account, [], today)

    expect(health.reasons[0]).toEqual({ kind: 'follow_up_due', label: 'Follow-up overdue: Call back' })
  })

  it('shouldReturnZeroTrendWhenThereIsNoPriorRevenue', () => {
    expect(trendPercent(100, 0)).toBe(0)
  })

  it('shouldRankAccountsWithMoreReasonsFirstWhenListingAttention', () => {
    const calm = createAccount({ id: 'calm', reorder_every_days: 14 })
    const busy = createAccount({ id: 'busy', reorder_every_days: 7, next_follow_up: '2026-12-09', follow_up_note: 'Visit' })
    const orders = [createOrder('calm', '2026-12-07T10:00:00Z', 200), createOrder('busy', '2026-11-01T10:00:00Z', 200)]

    const list = accountsNeedingAttention([calm, busy], orders, today)

    expect(list.map((h) => h.account.id)).toEqual(['busy'])
  })
})
