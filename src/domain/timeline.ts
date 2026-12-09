import { STAGE_LABELS, gbp } from './format'
import type { Account, Deal, Order, Visit } from './types'

export interface TimelineItem {
  id: string
  at: string
  kind: 'order' | 'visit' | 'deal' | 'follow_up'
  title: string
  detail: string
}

export function buildTimeline(account: Account, orders: Order[], visits: Visit[], deals: Deal[]): TimelineItem[] {
  const own = orders.filter((o) => o.account_id === account.id).sort((a, b) => a.placed_at.localeCompare(b.placed_at))
  const items: TimelineItem[] = own.map((o, i) => ({
    id: o.id,
    at: o.placed_at,
    kind: 'order',
    title: i === 0 ? 'First order' : 'Repeat order',
    detail: `${o.shopify_order_number ?? 'Order'} · ${gbp(Number(o.total_gbp))} · ${o.units} books${o.source === 'simulated' ? ' · just now' : ''}`,
  }))
  for (const v of visits.filter((x) => x.account_id === account.id)) {
    const parts = [
      v.fields.main_objection ? `Objection: ${v.fields.main_objection}` : null,
      v.fields.next_step ? `Next: ${v.fields.next_step}` : null,
      v.next_touch ? `Follow up ${v.next_touch}` : null,
    ].filter((p): p is string => p !== null)
    items.push({ id: v.id ?? `visit-${v.created_at}`, at: v.created_at ?? new Date().toISOString(), kind: 'visit', title: 'Visit logged', detail: parts.join(' · ') })
  }
  for (const d of deals.filter((x) => x.account_id === account.id)) {
    items.push({ id: d.id, at: d.updated_at, kind: 'deal', title: `Deal: ${STAGE_LABELS[d.stage] ?? d.stage}`, detail: `${d.title} · ${gbp(Number(d.value_gbp))}${d.next_step ? ` · Next: ${d.next_step}` : ''}` })
  }
  return items.sort((a, b) => b.at.localeCompare(a.at))
}
