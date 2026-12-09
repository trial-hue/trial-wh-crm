import type { CrmSnapshot, DataSource } from './dataSource'
import type { Account, Deal, Lead, Order, Outcome, Rep, RouteStop, SearchEvent, Visit } from '../domain/types'

export const TENANT_ID = 'fox-and-fable'

export class SupabaseRestSource implements DataSource {
  private readonly baseUrl: string
  private readonly key: string

  constructor(baseUrl: string, key: string) {
    this.baseUrl = `${baseUrl}/rest/v1`
    this.key = key
  }

  async loadSnapshot(): Promise<CrmSnapshot> {
    const [reps, accounts, orders, deals, leads, stops, outcomes, visits, searches] = await Promise.all([
      this.select<Rep>('ff_reps', 'order=name'),
      this.select<Account>('ff_accounts', 'order=name'),
      this.select<Order>('ff_orders', 'order=placed_at.desc&limit=5000'),
      this.select<Deal>('ff_deals', 'order=updated_at.desc'),
      this.select<Lead>('ff_leads', 'order=signal_date.desc.nullslast'),
      this.select<RouteStop>('ff_route_stops', 'order=seq'),
      this.select<Outcome>('ff_outcomes', 'order=decided_at.desc'),
      this.select<Visit>('ff_visits', 'order=created_at.desc&limit=500'),
      this.select<SearchEvent>('search_events', 'event_type=eq.search.no_results&order=occurred_at.desc&limit=3000').catch(() => [] as SearchEvent[]),
    ])
    return { reps, accounts, orders: orders.map((o) => ({ ...o, total_gbp: Number(o.total_gbp) })), deals, leads, stops, outcomes, visits, searches }
  }

  async saveVisit(visit: Visit): Promise<void> {
    await this.write('POST', 'ff_visits', '', visit)
  }

  async addOrder(order: Order): Promise<void> {
    await this.write('POST', 'ff_orders', '', order)
  }

  async assignLead(leadId: string, repId: string, status: Lead['status']): Promise<void> {
    await this.write('PATCH', 'ff_leads', `id=eq.${encodeURIComponent(leadId)}`, { assigned_rep_id: repId, status })
  }

  async setFollowUp(accountId: string, date: string, note: string): Promise<void> {
    await this.write('PATCH', 'ff_accounts', `id=eq.${encodeURIComponent(accountId)}`, { next_follow_up: date, follow_up_note: note })
  }

  private headers(): Record<string, string> {
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json' }
  }

  private async select<T>(table: string, query: string): Promise<T[]> {
    const res = await fetch(`${this.baseUrl}/${table}?select=*&tenant_id=eq.${TENANT_ID}&${query}`, { headers: this.headers() })
    if (!res.ok) throw new Error(`Could not load ${table} (${res.status})`)
    return (await res.json()) as T[]
  }

  private async write(method: 'POST' | 'PATCH', table: string, query: string, body: unknown): Promise<void> {
    const res = await fetch(`${this.baseUrl}/${table}?tenant_id=eq.${TENANT_ID}${query ? `&${query}` : ''}`, {
      method,
      headers: { ...this.headers(), Prefer: 'return=minimal' },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error(`Could not save to ${table} (${res.status})`)
  }
}
