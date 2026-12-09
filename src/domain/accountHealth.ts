import { addDays, daysBetween } from './dates'
import type { Account, Order } from './types'

export type AttentionKind = 'follow_up_due' | 'reorder_due' | 'trending_down'

export interface AttentionReason {
  kind: AttentionKind
  label: string
}

export interface AccountHealth {
  account: Account
  daysSinceLastOrder: number | null
  last8WeeksGbp: number
  prior8WeeksGbp: number
  trendPct: number
  weeklyRevenue: number[]
  reasons: AttentionReason[]
}

const WINDOW_DAYS = 56
const TREND_DOWN_THRESHOLD_PCT = -15
const REORDER_SLACK = 1.2

export function trendPercent(recent: number, prior: number): number {
  if (prior <= 0) return 0
  return Math.round(((recent - prior) / prior) * 100)
}

function sumBetween(orders: Order[], from: Date, to: Date): number {
  return orders
    .filter((o) => {
      const t = new Date(o.placed_at).getTime()
      return t > from.getTime() && t <= to.getTime()
    })
    .reduce((sum, o) => sum + Number(o.total_gbp), 0)
}

export function weeklyRevenue(orders: Order[], today: Date, weeks: number): number[] {
  const buckets = new Array<number>(weeks).fill(0)
  for (const o of orders) {
    const age = daysBetween(o.placed_at, today)
    const idx = weeks - 1 - Math.floor(age / 7)
    if (idx >= 0 && idx < weeks) buckets[idx] = (buckets[idx] ?? 0) + Number(o.total_gbp)
  }
  return buckets
}

export function assessAccount(account: Account, allOrders: Order[], today: Date): AccountHealth {
  const orders = allOrders.filter((o) => o.account_id === account.id)
  const last = orders.reduce<string | null>((latest, o) => (latest === null || o.placed_at > latest ? o.placed_at : latest), null)
  const daysSinceLastOrder = last === null ? null : daysBetween(last, today)
  const last8 = sumBetween(orders, addDays(today, -WINDOW_DAYS), today)
  const prior8 = sumBetween(orders, addDays(today, -2 * WINDOW_DAYS), addDays(today, -WINDOW_DAYS))
  const trendPct = trendPercent(last8, prior8)
  const reasons: AttentionReason[] = []

  if (account.next_follow_up !== null && daysBetween(account.next_follow_up, today) >= 0) {
    const overdue = daysBetween(account.next_follow_up, today) > 0
    reasons.push({ kind: 'follow_up_due', label: `${overdue ? 'Follow-up overdue' : 'Follow-up today'}: ${account.follow_up_note ?? ''}`.trim() })
  }
  if (account.status === 'customer' && account.reorder_every_days !== null && daysSinceLastOrder !== null
    && daysSinceLastOrder > account.reorder_every_days * REORDER_SLACK) {
    reasons.push({ kind: 'reorder_due', label: `No order for ${daysSinceLastOrder} days (usually every ${account.reorder_every_days})` })
  }
  if (account.status === 'customer' && trendPct <= TREND_DOWN_THRESHOLD_PCT) {
    reasons.push({ kind: 'trending_down', label: `Orders down ${Math.abs(trendPct)}% on the previous 8 weeks` })
  }

  return {
    account,
    daysSinceLastOrder,
    last8WeeksGbp: Math.round(last8),
    prior8WeeksGbp: Math.round(prior8),
    trendPct,
    weeklyRevenue: weeklyRevenue(orders, today, 16),
    reasons,
  }
}

export function accountsNeedingAttention(accounts: Account[], orders: Order[], today: Date): AccountHealth[] {
  return accounts
    .map((a) => assessAccount(a, orders, today))
    .filter((h) => h.reasons.length > 0)
    .sort((a, b) => b.reasons.length - a.reasons.length || Number(b.account.is_key_account) - Number(a.account.is_key_account))
}
