import type { Account, Order, Outcome } from './types'

export function createAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 'acc-test',
    tenant_id: 'fox-and-fable',
    name: 'Test Books',
    rep_id: 'rep-test',
    area: 'Islington',
    postcode: 'N1 1AA',
    lat: 51.5,
    lng: -0.1,
    size: 'small',
    specialism: 'general',
    status: 'customer',
    owner_name: 'Sam Owner',
    is_key_account: false,
    gardners_tie: null,
    reorder_every_days: 14,
    next_follow_up: null,
    follow_up_note: null,
    ...overrides,
  }
}

export function createOrder(accountId: string, placedAt: string, totalGbp: number): Order {
  return {
    id: `ord-${accountId}-${placedAt}`,
    tenant_id: 'fox-and-fable',
    account_id: accountId,
    source: 'shopify',
    shopify_order_number: null,
    placed_at: placedAt,
    total_gbp: totalGbp,
    units: Math.round(totalGbp / 6),
  }
}

export function createOutcome(overrides: Partial<Outcome> = {}): Outcome {
  return {
    id: 'out-test',
    tenant_id: 'fox-and-fable',
    account_name: 'Some Books, Bath',
    rep_id: 'rep-test',
    result: 'won',
    reason_code: 'margin_50',
    size: 'small',
    specialism: 'general',
    objection: 'Happy with Gardners',
    note: 'Took 50% off RRP',
    decided_at: '2026-11-01',
    ...overrides,
  }
}
