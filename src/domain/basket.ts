import type { ShopSize } from './types'

export interface BasketLine {
  category: string
  example: string
  units: number
  avgRrp: number
}

export interface Basket {
  lines: BasketLine[]
  totalUnits: number
  rrpGbp: number
  ourCostGbp: number
  theirCostGbp: number
  extraMarginGbp: number
  gardnersDiscountPct: number
  assumedDiscount: boolean
}

export interface BasketInput {
  specialism: string | null
  size: ShopSize | null
  gardnersDiscountPct: number | null
  month: number
}

const OUR_DISCOUNT = 0.5
const DEFAULT_GARDNERS = 40
const SIZE_FACTOR: Record<ShopSize, number> = { small: 1, medium: 2.2, large: 4.5 }

const SPECIALIST_LINES: Record<string, BasketLine> = {
  "children's": { category: 'Picture books & early readers', example: 'Bestselling picture books, first chapter books', units: 30, avgRrp: 8.99 },
  'literary fiction': { category: 'Literary fiction frontlist', example: 'Prize shortlists, new hardbacks', units: 20, avgRrp: 18.99 },
  'crime & thrillers': { category: 'Crime & thriller paperbacks', example: 'Series backlist, new paperbacks', units: 30, avgRrp: 9.99 },
  'sci-fi & fantasy': { category: 'SFF & romantasy', example: 'Special editions, series starters', units: 25, avgRrp: 12.99 },
  'history & travel': { category: 'History & travel', example: 'Narrative history, walking guides', units: 18, avgRrp: 16.99 },
  cookery: { category: 'Cookery', example: 'Chef hardbacks, baking', units: 15, avgRrp: 24.99 },
  'politics & non-fiction': { category: 'Ideas & current affairs', example: 'Big-idea hardbacks, essays', units: 18, avgRrp: 17.99 },
  'art & design': { category: 'Art & design', example: 'Illustrated monographs', units: 10, avgRrp: 29.99 },
  academic: { category: 'Academic & reference', example: 'Course texts, short introductions', units: 20, avgRrp: 14.99 },
  'comics & graphic novels': { category: 'Graphic novels & manga', example: 'Manga volumes, graphic memoir', units: 30, avgRrp: 11.99 },
}

const CORE_LINES: BasketLine[] = [
  { category: 'Top 50 paperback fiction', example: 'Book-club picks, film tie-ins', units: 25, avgRrp: 9.99 },
  { category: 'Non-fiction bestsellers', example: 'Memoir, popular science', units: 12, avgRrp: 18.99 },
]

const CHRISTMAS_LINE: BasketLine = { category: 'Christmas gift hardbacks', example: 'Gift editions, annuals, cookery', units: 15, avgRrp: 20 }

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function suggestBasket(input: BasketInput): Basket {
  const factor = SIZE_FACTOR[input.size ?? 'small']
  const specialist = input.specialism ? SPECIALIST_LINES[input.specialism] : undefined
  const base = [...(specialist ? [specialist] : []), ...CORE_LINES, ...(input.month === 11 || input.month === 12 ? [CHRISTMAS_LINE] : [])]
  const lines = base.map((l) => ({ ...l, units: Math.round(l.units * factor) }))
  const rrp = round2(lines.reduce((sum, l) => sum + l.units * l.avgRrp, 0))
  const gardners = input.gardnersDiscountPct ?? DEFAULT_GARDNERS
  const ourCost = round2(rrp * (1 - OUR_DISCOUNT))
  const theirCost = round2(rrp * (1 - gardners / 100))
  return {
    lines,
    totalUnits: lines.reduce((sum, l) => sum + l.units, 0),
    rrpGbp: rrp,
    ourCostGbp: ourCost,
    theirCostGbp: theirCost,
    extraMarginGbp: round2(theirCost - ourCost),
    gardnersDiscountPct: gardners,
    assumedDiscount: input.gardnersDiscountPct === null,
  }
}
