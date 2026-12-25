// Row 243 (test round F9, spec 0015 AC-5 & AC-6): the plain functions that pick what a cancelled
// order says about who asked and any charge with its reason.
import { createI18n } from '../../i18n/createI18n'
import { cancelCharge, cancelChargeKey, cancelledByKey, takenBackCharge } from './cancelOutcome'

const enT = createI18n('en').t
const elT = createI18n('el').t

describe('cancelledByKey (row 243)', () => {
  it.each([
    [
      'RESTAURANT',
      'cancelOutcome.byRestaurant',
      "Cancelled at your restaurant's request",
      'Ακυρώθηκε με αίτημα του καταστήματός σας',
    ],
    [
      'CUSTOMER',
      'cancelOutcome.byCustomer',
      "Cancelled at the customer's request",
      'Ακυρώθηκε με αίτημα του πελάτη',
    ],
    [
      'COOP',
      'cancelOutcome.byCoop',
      "Cancelled by the co-op's dispatch",
      'Ακυρώθηκε από τον συντονισμό του συνεταιρισμού',
    ],
  ] as const)('maps %s to its own sentence in both English and Greek', (cancelledBy, expectedKey, expectedEn, expectedEl) => {
    const key = cancelledByKey({ cancelledBy, splitOutcome: null })
    expect(key).toBe(expectedKey)
    expect(enT(key!)).toBe(expectedEn)
    expect(elT(key!)).toBe(expectedEl)
  })

  it('returns distinct keys for RESTAURANT, CUSTOMER and COOP', () => {
    const keys = [
      cancelledByKey({ cancelledBy: 'RESTAURANT', splitOutcome: null }),
      cancelledByKey({ cancelledBy: 'CUSTOMER', splitOutcome: null }),
      cancelledByKey({ cancelledBy: 'COOP', splitOutcome: null }),
    ]
    expect(new Set(keys).size).toBe(3)
  })

  it('returns null when cancelledBy is null (never cancelled)', () => {
    expect(cancelledByKey({ cancelledBy: null, splitOutcome: null })).toBeNull()
  })

  it('returns null when cancelledBy is absent (answer from an older server)', () => {
    expect(cancelledByKey({})).toBeNull()
    expect(cancelledByKey({ cancelledBy: undefined, splitOutcome: undefined })).toBeNull()
  })

  it('returns null for an unknown cancelledBy value', () => {
    // Cast simulates a future or unexpected string returned by the API.
    expect(cancelledByKey({ cancelledBy: 'RIDER' as any, splitOutcome: null })).toBeNull()
    expect(cancelledByKey({ cancelledBy: '' as any, splitOutcome: null })).toBeNull()
  })

  // Spec 0047 AC-8: an order left because it did not fit one box is stored as a restaurant cancel,
  // even though the restaurant did not ask to cancel it. Its own "didn't fit" sentence says what happened.
  it('returns null when splitOutcome is LEFT, even with cancelledBy RESTAURANT', () => {
    expect(cancelledByKey({ cancelledBy: 'RESTAURANT', splitOutcome: 'LEFT' })).toBeNull()
    expect(cancelledByKey({ cancelledBy: 'COOP', splitOutcome: 'LEFT' })).toBeNull()
  })

  it('still returns the who-asked key when a split order (SPLIT) is later cancelled', () => {
    expect(cancelledByKey({ cancelledBy: 'CUSTOMER', splitOutcome: 'SPLIT' })).toBe('cancelOutcome.byCustomer')
  })
})

describe('cancelCharge (row 243)', () => {
  it('returns the charge object when partnerCharge has a finite numeric amount', () => {
    const charge = { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' }
    expect(cancelCharge({ partnerCharge: charge })).toBe(charge)
  })

  it('accepts zero as a valid finite numeric amount', () => {
    const charge = { amount: 0, currencyCode: 'EUR', reason: 'CANCELLATION' }
    expect(cancelCharge({ partnerCharge: charge })).toBe(charge)
  })

  it('returns null when partnerCharge is null or absent (older server)', () => {
    expect(cancelCharge({ partnerCharge: null })).toBeNull()
    expect(cancelCharge({ partnerCharge: undefined })).toBeNull()
    expect(cancelCharge({})).toBeNull()
  })

  it.each([
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['a string', '348'],
    ['null', null],
    ['undefined', undefined],
  ])('returns null when charge amount is %s (never invents an amount)', (_label, badAmount) => {
    const charge = { amount: badAmount as any, currencyCode: 'EUR', reason: 'CANCELLATION' }
    expect(cancelCharge({ partnerCharge: charge })).toBeNull()
  })
})

describe('cancelChargeKey (row 243)', () => {
  it('picks the sentence with the cancellation reason for CANCELLATION in English and Greek', () => {
    const key = cancelChargeKey({ reason: 'CANCELLATION' })
    expect(key).toBe('cancelOutcome.chargedForCancel')
    expect(enT(key, { amount: '€3.48' })).toBe(
      'Charged to your restaurant: €3.48, as a rider had already accepted it',
    )
    expect(elT(key, { amount: '3,48 €' })).toBe(
      'Χρέωση στο κατάστημά σας: 3,48 €, γιατί την είχε ήδη αποδεχτεί διανομέας',
    )
  })

  it('picks the plain amount sentence (without the cancellation reason) for any other reason', () => {
    const key = cancelChargeKey({ reason: 'WAIT_FEE' })
    expect(key).toBe('cancelOutcome.charged')
    expect(enT(key, { amount: '€3.48' })).toBe('Charged to your restaurant: €3.48')
    expect(elT(key, { amount: '3,48 €' })).toBe('Χρέωση στο κατάστημά σας: 3,48 €')
    expect(enT(key, { amount: '€3.48' })).not.toMatch(/rider had already accepted/i)
    expect(elT(key, { amount: '3,48 €' })).not.toMatch(/αποδεχτεί διανομέας/)
  })

  it('treats an empty reason as not CANCELLATION', () => {
    expect(cancelChargeKey({ reason: '' })).toBe('cancelOutcome.charged')
  })
})

describe('takenBackCharge (spec 0110, AC-16)', () => {
  it('returns the waived charge when partnerCharge is null or absent and waivedCharge has a finite amount', () => {
    const waived = { amount: 348, currencyCode: 'EUR' }
    expect(takenBackCharge({ partnerCharge: null, waivedCharge: waived })).toBe(waived)
    expect(takenBackCharge({ waivedCharge: waived })).toBe(waived)
    expect(enT('cancelOutcome.takenBack', { amount: '€3.48' })).toBe('The co-op took back its charge of €3.48')
    expect(elT('cancelOutcome.takenBack', { amount: '3,48 €' })).toBe(
      'Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €',
    )
  })

  it('accepts zero as a valid finite waived amount', () => {
    const waived = { amount: 0, currencyCode: 'EUR' }
    expect(takenBackCharge({ partnerCharge: null, waivedCharge: waived })).toBe(waived)
  })

  it('returns null when waivedCharge is null or absent (older server)', () => {
    expect(takenBackCharge({ partnerCharge: null, waivedCharge: null })).toBeNull()
    expect(takenBackCharge({ partnerCharge: null, waivedCharge: undefined })).toBeNull()
    expect(takenBackCharge({})).toBeNull()
  })

  // If both ever came, the counting charge wins and the restaurant is never told "took back".
  it('returns null when partnerCharge is also valid, so only the charge that counts shows', () => {
    expect(
      takenBackCharge({
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      }),
    ).toBeNull()
  })

  it.each([
    ['a string', '348'],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['null', null],
    ['undefined', undefined],
  ])('returns null when waivedCharge amount is %s', (_label, badAmount) => {
    expect(
      takenBackCharge({
        partnerCharge: null,
        waivedCharge: { amount: badAmount as any, currencyCode: 'EUR' },
      }),
    ).toBeNull()
  })
})
