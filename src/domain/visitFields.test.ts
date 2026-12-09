import { describe, expect, it } from 'vitest'
import { emptyVisitFields, missingRequiredFields, questionsFor, mergeFields, validateNextTouch, REQUIRED_FIRST_VISIT } from './visitFields'

describe('visitFields', () => {
  it('shouldListEveryRequiredFieldWhenNothingCaptured', () => {
    expect(missingRequiredFields(emptyVisitFields())).toEqual([...REQUIRED_FIRST_VISIT])
  })

  it('shouldTreatEmptyListAsMissingWhenSuppliersNotGiven', () => {
    const fields = { ...emptyVisitFields(), shop_name: 'Inkwell', current_suppliers: [] }
    expect(missingRequiredFields(fields)).toContain('current_suppliers')
    expect(missingRequiredFields(fields)).not.toContain('shop_name')
  })

  it('shouldAskOnePlainQuestionPerMissingFieldWhenFieldsMissing', () => {
    const questions = questionsFor(['decision_maker', 'next_step'])
    expect(questions).toEqual([
      { field: 'decision_maker', question: 'Who makes the buying decision?' },
      { field: 'next_step', question: 'What did you agree as the next step?' },
    ])
  })

  it('shouldKeepRepAnswersWhenMergingNewExtraction', () => {
    const current = { ...emptyVisitFields(), decision_maker: 'Owner, Hannah' }
    const incoming = { ...emptyVisitFields(), decision_maker: null, shop_name: 'The Paper Lantern' }
    const merged = mergeFields(current, incoming)
    expect(merged.decision_maker).toBe('Owner, Hannah')
    expect(merged.shop_name).toBe('The Paper Lantern')
  })

  it('shouldRejectNextTouchWhenDateIsInThePast', () => {
    expect(validateNextTouch('2026-12-01', new Date('2026-12-09T09:00:00Z'))).toEqual({ ok: false, message: 'Pick a date after today.' })
  })

  it('shouldRejectNextTouchWhenMoreThanThreeWeeksAway', () => {
    expect(validateNextTouch('2027-01-15', new Date('2026-12-09T09:00:00Z')).ok).toBe(false)
  })

  it('shouldMoveWeekendNextTouchToMondayWhenValid', () => {
    expect(validateNextTouch('2026-12-12', new Date('2026-12-09T09:00:00Z'))).toEqual({ ok: true, date: '2026-12-14' })
  })
})
