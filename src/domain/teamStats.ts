import { assessAccount, type AccountHealth } from './accountHealth'
import { winRate } from './winLoss'
import type { Account, Deal, Order, Outcome, Rep } from './types'

export interface RepRow {
  rep: Rep
  customers: number
  last8WeeksGbp: number
  prior8WeeksGbp: number
  trendPct: number
  fallingAccounts: number
  openPipelineGbp: number
  winRate: number
  health: AccountHealth[]
}

export function repPerformance(reps: Rep[], accounts: Account[], orders: Order[], deals: Deal[], outcomes: Outcome[], today: Date): RepRow[] {
  return reps.map((rep) => {
    const health = accounts.filter((a) => a.rep_id === rep.id && a.status === 'customer').map((a) => assessAccount(a, orders, today))
    const last8 = health.reduce((sum, h) => sum + h.last8WeeksGbp, 0)
    const prior8 = health.reduce((sum, h) => sum + h.prior8WeeksGbp, 0)
    return {
      rep,
      customers: health.length,
      last8WeeksGbp: last8,
      prior8WeeksGbp: prior8,
      trendPct: prior8 > 0 ? Math.round(((last8 - prior8) / prior8) * 100) : 0,
      fallingAccounts: health.filter((h) => h.reasons.some((r) => r.kind === 'trending_down')).length,
      openPipelineGbp: deals.filter((d) => d.rep_id === rep.id && !['won', 'lost'].includes(d.stage)).reduce((sum, d) => sum + Number(d.value_gbp), 0),
      winRate: winRate(outcomes.filter((o) => o.rep_id === rep.id)),
      health,
    }
  })
}
