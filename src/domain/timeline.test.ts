import { describe, expect, it } from 'vitest'
import { buildTimeline } from './timeline'
import { createAccount, createOrder } from './testData'
import { emptyVisitFields } from './visitFields'
import type { Visit } from './types'

describe('timeline', () => {
  it('shouldMergeOrdersAndVisitsNewestFirstWhenBuildingTimeline', () => {
    const account = createAccount({ id: 'a1' })
    const orders = [createOrder('a1', '2026-11-01T10:00:00Z', 300), createOrder('other', '2026-11-05T10:00:00Z', 999)]
    const visit: Visit = { tenant_id: 'fox-and-fable', rep_id: 'r', account_id: 'a1', lead_id: null, shop_name: 'X', transcript: 't',
      fields: { ...emptyVisitFields(), main_objection: 'Range', next_step: 'Trial order' }, next_touch: '2026-12-15', created_at: '2026-12-02T15:00:00Z' }

    const items = buildTimeline(account, orders, [visit], [])

    expect(items.map((i) => i.kind)).toEqual(['visit', 'order'])
    expect(items[0]?.title).toBe('Visit logged')
    expect(items[0]?.detail).toContain('Objection: Range')
  })

  it('shouldMarkTheFirstEverOrderWhenBuildingTimeline', () => {
    const account = createAccount({ id: 'a1' })
    const orders = [createOrder('a1', '2026-10-01T10:00:00Z', 200), createOrder('a1', '2026-11-01T10:00:00Z', 300)]

    const items = buildTimeline(account, orders, [], [])

    expect(items[1]?.title).toBe('First order')
    expect(items[0]?.title).toBe('Repeat order')
  })
})
