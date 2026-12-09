import type { Account, Deal, Lead, Order, Outcome, Rep, RouteStop, Visit } from '../domain/types'

export interface CrmSnapshot {
  reps: Rep[]
  accounts: Account[]
  orders: Order[]
  deals: Deal[]
  leads: Lead[]
  stops: RouteStop[]
  outcomes: Outcome[]
  visits: Visit[]
}

export interface DataSource {
  loadSnapshot(): Promise<CrmSnapshot>
  saveVisit(visit: Visit): Promise<void>
  addOrder(order: Order): Promise<void>
  assignLead(leadId: string, repId: string, status: Lead['status']): Promise<void>
  setFollowUp(accountId: string, date: string, note: string): Promise<void>
}
