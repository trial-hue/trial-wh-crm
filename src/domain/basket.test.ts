import { describe, expect, it } from 'vitest'
import { suggestBasket } from './basket'

describe('basket', () => {
  it('shouldScaleUnitsBySizeWhenSuggestingBasket', () => {
    const small = suggestBasket({ specialism: 'literary fiction', size: 'small', gardnersDiscountPct: 40, month: 12 })
    const large = suggestBasket({ specialism: 'literary fiction', size: 'large', gardnersDiscountPct: 40, month: 12 })
    expect(large.totalUnits).toBeGreaterThan(small.totalUnits * 2)
  })

  it('shouldShowExtraMarginAgainstTheirGardnersDiscountWhenKnown', () => {
    const basket = suggestBasket({ specialism: 'general', size: 'medium', gardnersDiscountPct: 40, month: 6 })
    expect(basket.ourCostGbp).toBeCloseTo(basket.rrpGbp * 0.5, 0)
    expect(basket.extraMarginGbp).toBeCloseTo(basket.rrpGbp * 0.1, 0)
  })

  it('shouldAssumeFortyPercentWhenGardnersDiscountUnknown', () => {
    const basket = suggestBasket({ specialism: 'general', size: 'small', gardnersDiscountPct: null, month: 6 })
    expect(basket.assumedDiscount).toBe(true)
    expect(basket.extraMarginGbp).toBeCloseTo(basket.rrpGbp * 0.1, 0)
  })

  it('shouldLeadWithTheShopsSpecialismWhenItHasOne', () => {
    const basket = suggestBasket({ specialism: "children's", size: 'small', gardnersDiscountPct: 35, month: 6 })
    expect(basket.lines[0]?.category).toContain('Picture books')
  })

  it('shouldAddGiftLinesInDecemberWhenSuggesting', () => {
    const basket = suggestBasket({ specialism: 'general', size: 'small', gardnersDiscountPct: 40, month: 12 })
    expect(basket.lines.some((l) => l.category.includes('Christmas'))).toBe(true)
  })
})
