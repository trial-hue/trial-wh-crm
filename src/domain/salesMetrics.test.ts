import { describe, expect, it } from 'vitest'
import { salesMetrics } from './salesMetrics'
import { createOrder } from './testData'

const today = new Date('2026-12-09T12:00:00Z')

describe('salesMetrics', () => {
  it('shouldSumRevenueInEachWindowWhenComputingMetrics', () => {
    const orders = [createOrder('a', '2026-12-05T10:00:00Z', 100), createOrder('a', '2026-11-20T10:00:00Z', 200), createOrder('b', '2026-09-20T10:00:00Z', 400)]
    const m = salesMetrics(orders, today)
    expect(m.revenue7).toBe(100)
    expect(m.revenue30).toBe(300)
    expect(m.revenue90).toBe(700)
  })

  it('shouldCountRepeatBuyersWhenTheyOrderedMoreThanOnceInNinetyDays', () => {
    const orders = [createOrder('a', '2026-12-05T10:00:00Z', 100), createOrder('a', '2026-11-20T10:00:00Z', 200), createOrder('b', '2026-11-01T10:00:00Z', 400)]
    expect(salesMetrics(orders, today).repeatRatePct).toBe(50)
  })

  it('shouldSplitFirstAndRepeatOrdersWhenInLastThirtyDays', () => {
    const orders = [createOrder('a', '2026-06-01T10:00:00Z', 100), createOrder('a', '2026-12-01T10:00:00Z', 100), createOrder('new', '2026-12-02T10:00:00Z', 50)]
    const m = salesMetrics(orders, today)
    expect(m.firstOrders30).toBe(1)
    expect(m.repeatOrders30).toBe(1)
  })

  it('shouldAnnualiseAverageCustomerValueWhenComputingLifetimeValue', () => {
    const orders = [createOrder('a', '2026-12-01T10:00:00Z', 1000), createOrder('b', '2026-12-01T10:00:00Z', 3000)]
    expect(salesMetrics(orders, today).avgAnnualValue).toBe(4000)
  })
})
