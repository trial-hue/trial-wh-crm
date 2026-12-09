import { describe, expect, it } from 'vitest'
import { backLinkFor } from './backLink'

const names = { repName: (id: string) => (id === 'rep-tom' ? 'Tom Hargreaves' : undefined), accountName: (id: string) => (id === 'acc-01' ? 'The Paper Lantern' : undefined) }
const fallback = { to: '/', label: 'My day' }

describe('backLinkFor', () => {
  it('shouldReturnTeamWhenCameFromManager', () => {
    expect(backLinkFor('/manager', '/accounts/acc-01', fallback, names)).toEqual({ to: '/manager', label: 'Team & accounts' })
  })

  it('shouldUseRepNameWhenCameFromRepPage', () => {
    expect(backLinkFor('/reps/rep-tom', '/accounts/acc-01', fallback, names)).toEqual({ to: '/reps/rep-tom', label: 'Tom Hargreaves' })
  })

  it('shouldKeepQueryWhenCameFromTalkingPoints', () => {
    expect(backLinkFor('/talking-points?account=acc-01', '/accounts/acc-01', fallback, names)).toEqual({ to: '/talking-points?account=acc-01', label: 'Talking points' })
  })

  it('shouldUseFallbackWhenLandedDirectlyOrUnknown', () => {
    expect(backLinkFor(null, '/accounts/acc-01', fallback, names)).toEqual(fallback)
    expect(backLinkFor('/somewhere', '/accounts/acc-01', fallback, names)).toEqual(fallback)
  })
})
