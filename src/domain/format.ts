export function gbp(value: number): string {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(value)
}

export function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export const STAGE_LABELS: Record<string, string> = {
  first_visit: 'First visit',
  trial_order: 'Trial order',
  negotiating: 'Negotiating',
  won: 'Won',
  lost: 'Lost',
}
