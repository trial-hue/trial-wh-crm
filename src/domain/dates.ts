const DAY_MS = 86_400_000

export function daysBetween(fromIso: string, to: Date): number {
  const from = new Date(fromIso)
  return Math.floor((to.getTime() - from.getTime()) / DAY_MS)
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS)
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
