export interface BackLink {
  to: string
  label: string
}

export interface BackLinkNames {
  repName: (id: string) => string | undefined
  accountName: (id: string) => string | undefined
}

const FIXED: Record<string, string> = {
  '/': 'My day',
  '/manager': 'Team & accounts',
  '/visit': 'Log a visit',
  '/talking-points': 'Talking points',
}

/** Where "back" should go: the page the person came from, or the fallback when they landed here directly. */
export function backLinkFor(previous: string | null | undefined, current: string, fallback: BackLink, names: BackLinkNames): BackLink {
  if (!previous || previous === current) return fallback
  const path = previous.split(/[?#]/)[0]
  if (FIXED[path]) return { to: previous, label: FIXED[path] }
  const rep = path.match(/^\/reps\/([^/]+)$/)
  if (rep) return { to: previous, label: names.repName(decodeURIComponent(rep[1])) ?? 'Rep' }
  const account = path.match(/^\/accounts\/([^/]+)$/)
  if (account) return { to: previous, label: names.accountName(decodeURIComponent(account[1])) ?? 'Account' }
  return fallback
}
