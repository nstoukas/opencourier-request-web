import type { PartnerDeliveryChargeDto, PartnerDeliveryDto } from '../manual-request/types'

/**
 * Row 243 (test round F9, spec 0015 AC-5 and AC-6): what the restaurant is told about a cancel. The backend says who
 * asked (`cancelledBy`) and what this restaurant was charged (`partnerCharge`); this only picks the words, so every
 * page says the same. The sentences live in the language files under `cancelOutcome.`.
 */

// Who asked, as a translation key. Worded as who ASKED, not who pressed the button: an admin may record any of the
// three (spec 0015, AC-5), so "the customer asked" stays true whether the restaurant or the co-op typed it in.
const WHO_ASKED_KEYS: Record<string, string> = {
  RESTAURANT: 'cancelOutcome.byRestaurant',
  CUSTOMER: 'cancelOutcome.byCustomer',
  COOP: 'cancelOutcome.byCoop',
}

// The who asked line's key, or null: when the order was never cancelled, from a server older than row 243, for a
// value this page does not know, and for an order the rider left because it did not fit one box. That last one is
// recorded as the restaurant's cancel (spec 0047, AC-8) though the restaurant asked for nothing; its own sentence
// ("Cancelled: didn't fit one box") already says what happened.
export function cancelledByKey(delivery: Pick<PartnerDeliveryDto, 'cancelledBy' | 'splitOutcome'>): string | null {
  if (!delivery.cancelledBy || delivery.splitOutcome === 'LEFT') return null
  return WHO_ASKED_KEYS[delivery.cancelledBy] ?? null
}

// The charge to show, or null when there is none to show. Only the backend's own amount is ever shown: a charge
// whose amount is not a number is left out rather than guessed.
export function cancelCharge(delivery: Pick<PartnerDeliveryDto, 'partnerCharge'>): PartnerDeliveryChargeDto | null {
  const charge = delivery.partnerCharge
  if (!charge || typeof charge.amount !== 'number' || !Number.isFinite(charge.amount)) return null
  return charge
}

// The charge line's key. A CANCELLATION charge says why (spec 0015, AC-6: the order was cancelled after a rider
// accepted it). Any other reason, which the backend does not send today, shows the amount alone.
export function cancelChargeKey(charge: Pick<PartnerDeliveryChargeDto, 'reason'>): string {
  return charge.reason === 'CANCELLATION' ? 'cancelOutcome.chargedForCancel' : 'cancelOutcome.charged'
}
