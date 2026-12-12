// Row 241: plain wording for backend vehicle and door-action codes, and filtering out system quote ids
// from order references so the restaurant sees only its own reference.
import { createI18n } from '../../../i18n/createI18n'
import { en } from '../../../i18n/resources/en'
import { el } from '../../../i18n/resources/el'
import {
  deliverableActionText,
  restaurantReferenceOf,
  undeliverableActionText,
  vehicleText,
} from './orderWords'

describe('orderWords pure utilities (row 241)', () => {
  const tEn = createI18n('en').t
  const tEl = createI18n('el').t

  describe('vehicleText', () => {
    it.each([
      ['BICYCLE', 'Bicycle', 'Ποδήλατο'],
      ['MOTORCYCLE', 'Moped', 'Μηχανάκι'],
      ['CAR', 'Car', 'Αυτοκίνητο'],
      ['SCOOTER', 'Scooter', 'Σκούτερ'],
      ['ON_FOOT', 'On foot', 'Με τα πόδια'],
    ])('translates backend vehicle code %s into English and Greek words', (code, english, greek) => {
      expect(vehicleText(code, tEn)).toBe(english)
      expect(vehicleText(code, tEl)).toBe(greek)
    })

    it('returns an unknown code from a newer server as it is', () => {
      expect(vehicleText('CARGO_BIKE', tEn)).toBe('CARGO_BIKE')
      expect(vehicleText('CARGO_BIKE', tEl)).toBe('CARGO_BIKE')
    })

    it('returns an em dash when code is null, undefined, or empty', () => {
      expect(vehicleText(null, tEn)).toBe('—')
      expect(vehicleText(undefined, tEn)).toBe('—')
      expect(vehicleText('', tEl)).toBe('—')
    })
  })

  describe('deliverableActionText', () => {
    it.each([
      ['MEET_AT_DOOR', 'Handed to the customer', 'Στα χέρια του πελάτη'],
      ['LEAVE_AT_DOOR', 'Left at the door', 'Αφήνεται στην πόρτα'],
    ])('translates deliverable action %s into English and Greek words', (code, english, greek) => {
      expect(deliverableActionText(code, tEn)).toBe(english)
      expect(deliverableActionText(code, tEl)).toBe(greek)
    })

    it('returns an unknown deliverable action code as it is', () => {
      expect(deliverableActionText('HAND_TO_CONCIERGE', tEn)).toBe('HAND_TO_CONCIERGE')
      expect(deliverableActionText('HAND_TO_CONCIERGE', tEl)).toBe('HAND_TO_CONCIERGE')
    })

    it('returns an em dash when missing or empty', () => {
      expect(deliverableActionText(null, tEn)).toBe('—')
      expect(deliverableActionText(undefined, tEl)).toBe('—')
      expect(deliverableActionText('', tEn)).toBe('—')
    })
  })

  describe('undeliverableActionText', () => {
    it.each([
      ['LEAVE_AT_DOOR', 'Left at the door', 'Αφήνεται στην πόρτα'],
      ['RETURN', 'Brought back to you', 'Επιστρέφεται σε εσάς'],
      ['DISCARD', 'Thrown away', 'Πετιέται'],
    ])('translates undeliverable action %s into English and Greek words', (code, english, greek) => {
      expect(undeliverableActionText(code, tEn)).toBe(english)
      expect(undeliverableActionText(code, tEl)).toBe(greek)
    })

    it('returns an unknown undeliverable action code as it is', () => {
      expect(undeliverableActionText('HOLD_AT_HUB', tEn)).toBe('HOLD_AT_HUB')
      expect(undeliverableActionText('HOLD_AT_HUB', tEl)).toBe('HOLD_AT_HUB')
    })

    it('returns an em dash when missing or empty', () => {
      expect(undeliverableActionText(null, tEn)).toBe('—')
      expect(undeliverableActionText(undefined, tEl)).toBe('—')
      expect(undeliverableActionText('', tEn)).toBe('—')
    })
  })

  describe('restaurantReferenceOf', () => {
    // Valid 25-character Prisma cuid: "c" followed by 24 lowercase letters/digits.
    const SAMPLE_CUID = 'cly1234567890abcdefghijkl'
    const LEG1_QUOTE_CUID = 'cm0987654321zyxwvutsrqpon'

    it('returns empty string when reference is null, undefined, empty, or only spaces', () => {
      expect(restaurantReferenceOf(null)).toBe('')
      expect(restaurantReferenceOf(undefined)).toBe('')
      expect(restaurantReferenceOf('')).toBe('')
      expect(restaurantReferenceOf('   ')).toBe('')
    })

    it('hides a reference equal to this order\'s quoteId or deliveryQuoteId (even if not cuid-shaped)', () => {
      expect(restaurantReferenceOf('quote-abc-123', ['quote-abc-123', null])).toBe('')
      expect(restaurantReferenceOf('quote-def-456', ['quote-abc-123', 'quote-def-456'])).toBe('')
      expect(restaurantReferenceOf('  quote-abc-123  ', ['quote-abc-123'])).toBe('')
    })

    it('hides a cuid-shaped reference even when it is not in this order\'s quoteIds (e.g. a leg sharing leg 1\'s quote id)', () => {
      expect(restaurantReferenceOf(SAMPLE_CUID)).toBe('')
      expect(restaurantReferenceOf(LEG1_QUOTE_CUID, ['other-quote-id'])).toBe('')
    })

    it('extracts the typed part from "typed#quoteId" when the suffix after # is a cuid', () => {
      expect(restaurantReferenceOf(`ORD-12345#${SAMPLE_CUID}`)).toBe('ORD-12345')
      expect(restaurantReferenceOf(`  Table 12 #${SAMPLE_CUID}`)).toBe('Table 12')
      expect(restaurantReferenceOf(`A#B#${SAMPLE_CUID}`)).toBe('A#B')
    })

    it('keeps a typed reference as it is (trimmed), including # when suffix is not a cuid', () => {
      expect(restaurantReferenceOf('ORD-12345', [SAMPLE_CUID])).toBe('ORD-12345')
      expect(restaurantReferenceOf('  ORD-12345  ', [SAMPLE_CUID])).toBe('ORD-12345')
      expect(restaurantReferenceOf('Order #42', [SAMPLE_CUID])).toBe('Order #42')
      expect(restaurantReferenceOf('ORD#notacuid', [SAMPLE_CUID])).toBe('ORD#notacuid')
    })

    it('does not hide strings that only resemble a cuid (wrong length, prefix, or uppercase)', () => {
      // 24 chars (too short)
      expect(restaurantReferenceOf('cly1234567890abcdefghijk')).toBe('cly1234567890abcdefghijk')
      // 26 chars (too long)
      expect(restaurantReferenceOf('cly1234567890abcdefghijklm')).toBe('cly1234567890abcdefghijklm')
      // Starts with d instead of c
      expect(restaurantReferenceOf('dly1234567890abcdefghijkl')).toBe('dly1234567890abcdefghijkl')
      // Contains uppercase letter
      expect(restaurantReferenceOf('cly1234567890Abcdefghijkl')).toBe('cly1234567890Abcdefghijkl')
    })
  })

  describe('resource labels keep order code and restaurant reference distinct', () => {
    it('gives the restaurant reference its own label in English and Greek, distinct from order code', () => {
      expect(en.orderPage.orderReference).toBe('Your reference')
      expect(en.orders.editOrderReference).toBe('Your reference')
      expect(en.orderPage.orderReference).not.toBe(en.orderPage.orderCode)

      // In Greek, "Κωδικός παραγγελίας" now means only the order code, never the reference.
      expect(el.orderPage.orderCode).toBe('Κωδικός παραγγελίας')
      expect(el.orderPage.orderReference).not.toBe('Κωδικός παραγγελίας')
      expect(el.orders.editOrderReference).not.toBe('Κωδικός παραγγελίας')
      expect(el.orderPage.orderReference).toBe(el.orders.editOrderReference)
    })
  })
})
