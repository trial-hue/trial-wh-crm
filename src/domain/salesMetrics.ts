import { daysBetween } from './dates'
import type { Order } from './types'

export interface SalesMetrics {
  revenue7: number
  revenue30: number
  revenue90: number
  repeatRatePct: number
  firstOrders30: number
  repeatOrders30: number
  avgAnnualValue: number
}

const HISTORY_DAYS = 182

export function salesMetrics(orders: Order[], today: Date): SalesMetrics {
  const within = (days: number) => orders.filter((o) => {
    const age = daysBetween(o.placed_at, today)
    return age >= 0 && age < days
  })
  const sum = (list: Order[]) => Math.round(list.reduce((s, o) => s + Number(o.total_gbp), 0))
  const last90 = within(90)
  const perAccount90 = new Map<string, number>()
  for (const o of last90) perAccount90.set(o.account_id, (perAccount90.get(o.account_id) ?? 0) + 1)
  const buyers = perAccount90.size
  const repeaters = [...perAccount90.values()].filter((n) => n > 1).length

  const firstOrderAt = new Map<string, string>()
  for (const o of orders) {
    const current = firstOrderAt.get(o.account_id)
    if (current === undefined || o.placed_at < current) firstOrderAt.set(o.account_id, o.placed_at)
  }
  const last30 = within(30)
  const firstOrders30 = last30.filter((o) => firstOrderAt.get(o.account_id) === o.placed_at).length

  const history = within(HISTORY_DAYS)
  const perAccountValue = new Map<string, number>()
  for (const o of history) perAccountValue.set(o.account_id, (perAccountValue.get(o.account_id) ?? 0) + Number(o.total_gbp))
  const avgHalfYear = perAccountValue.size ? [...perAccountValue.values()].reduce((a, b) => a + b, 0) / perAccountValue.size : 0

  return {
    revenue7: sum(within(7)),
    revenue30: sum(last30),
    revenue90: sum(last90),
    repeatRatePct: buyers ? Math.round((repeaters / buyers) * 100) : 0,
    firstOrders30,
    repeatOrders30: last30.length - firstOrders30,
    avgAnnualValue: Math.round(avgHalfYear * 2),
  }
}
