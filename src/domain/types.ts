export type ShopSize = 'small' | 'medium' | 'large'
export type AccountStatus = 'customer' | 'prospect' | 'lost'

export interface Rep {
  id: string
  tenant_id: string
  name: string
  territory: string
  home_lat: number
  home_lng: number
}

export interface Account {
  id: string
  tenant_id: string
  name: string
  rep_id: string
  area: string
  postcode: string
  lat: number
  lng: number
  size: ShopSize
  specialism: string
  status: AccountStatus
  owner_name: string
  is_key_account: boolean
  gardners_tie: string | null
  reorder_every_days: number | null
  next_follow_up: string | null
  follow_up_note: string | null
}

export interface Order {
  id: string
  tenant_id: string
  account_id: string
  source: string
  shopify_order_number: string | null
  placed_at: string
  total_gbp: number
  units: number
}

export type DealStage = 'first_visit' | 'trial_order' | 'negotiating' | 'won' | 'lost'

export interface Deal {
  id: string
  tenant_id: string
  account_id: string
  rep_id: string
  title: string
  stage: DealStage
  value_gbp: number
  next_step: string | null
  updated_at: string
}

export interface Lead {
  id: string
  tenant_id: string
  name: string
  channel: string
  stage: string
  town: string | null
  postcode: string | null
  lat: number | null
  lng: number | null
  fit: string
  detail: string | null
  link: string | null
  contact: string | null
  signal_date: string | null
  assigned_rep_id: string | null
  status: 'new' | 'claimed' | 'assigned'
}

export interface RouteStop {
  id: string
  tenant_id: string
  rep_id: string
  account_id: string
  seq: number
  planned_time: string
  purpose: string
}

export interface Outcome {
  id: string
  tenant_id: string
  account_name: string
  rep_id: string
  result: 'won' | 'lost'
  reason_code: string
  size: ShopSize
  specialism: string
  objection: string | null
  note: string
  decided_at: string
}

export interface Visit {
  id?: string
  tenant_id: string
  rep_id: string
  account_id: string | null
  lead_id: string | null
  shop_name: string
  transcript: string
  fields: VisitFields
  next_touch: string | null
  created_at?: string
}

export interface VisitFields {
  shop_name: string | null
  contact_name: string | null
  revenue_opportunity_gbp: number | null
  current_suppliers: string[] | null
  gardners_discount_pct: number | null
  top_likes: string[] | null
  top_dislikes: string[] | null
  till_system: string | null
  ordering_method: string | null
  order_frequency: string | null
  uses_returns: boolean | null
  gardners_ties: string[] | null
  specialism: string | null
  shop_size: ShopSize | null
  decision_maker: string | null
  main_objection: string | null
  next_step: string | null
}

export interface SearchEvent {
  term: string
  normalized_term: string
  result_count: number
  occurred_at: string
}
