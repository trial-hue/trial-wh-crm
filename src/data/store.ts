import { computed, reactive } from 'vue'
import type { CrmSnapshot, DataSource } from './dataSource'
import type { Lead, Order, Visit } from '../domain/types'

export interface CrmState extends CrmSnapshot {
  loaded: boolean
  error: string | null
  repId: string
}

const DEMO_TODAY = new Date('2026-12-09T09:00:00Z')

export function today(): Date {
  const now = new Date()
  return now.getTime() < DEMO_TODAY.getTime() ? DEMO_TODAY : now
}

export function createStore(source: DataSource) {
  const state = reactive<CrmState>({
    reps: [], accounts: [], orders: [], deals: [], leads: [], stops: [], outcomes: [], visits: [], searches: [],
    loaded: false, error: null, repId: localStorage.getItem('ff-rep') ?? 'rep-priya',
  })

  async function load(): Promise<void> {
    try {
      Object.assign(state, await source.loadSnapshot(), { loaded: true, error: null })
    } catch (e) {
      state.error = e instanceof Error ? e.message : 'Could not load data'
    }
  }

  function setRep(repId: string): void {
    state.repId = repId
    localStorage.setItem('ff-rep', repId)
  }

  async function saveVisit(visit: Visit): Promise<void> {
    await source.saveVisit(visit)
    state.visits.unshift({ ...visit, created_at: new Date().toISOString() })
  }

  async function addOrder(order: Order): Promise<void> {
    await source.addOrder(order)
    state.orders.unshift(order)
  }

  async function assignLead(lead: Lead, repId: string, status: Lead['status']): Promise<void> {
    await source.assignLead(lead.id, repId, status)
    lead.assigned_rep_id = repId
    lead.status = status
  }

  async function setFollowUp(accountId: string, date: string, note: string): Promise<void> {
    await source.setFollowUp(accountId, date, note)
    const account = state.accounts.find((a) => a.id === accountId)
    if (account) {
      account.next_follow_up = date
      account.follow_up_note = note
    }
  }

  const rep = computed(() => state.reps.find((r) => r.id === state.repId) ?? null)

  return { state, rep, load, setRep, saveVisit, addOrder, assignLead, setFollowUp }
}

export type CrmStore = ReturnType<typeof createStore>
