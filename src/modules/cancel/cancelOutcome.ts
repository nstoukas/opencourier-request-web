import type { PartnerDeliveryChargeDto, PartnerDeliveryDto, PartnerWaivedChargeDto } from '../manual-request/types'
import { PICKED_UP_STATUSES } from '../manual-request/utils/orderTimes'

/**
 * Row 243 (test round F9, spec 0015 AC-5 and AC-6): what the restaurant is told about a cancel. The backend says who
 * asked (`cancelledBy`) and what this restaurant was charged (`partnerCharge`), or was charged until the co-op took it
 * back (`waivedCharge`, spec 0110); this only picks the words, so every page says the same. The sentences live in the language files under `cancelOutcome.`.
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
  return withAmount(delivery.partnerCharge)
}

// Spec 0110 (AC-16): the charge the co-op took back, or null. The backend sends this or `partnerCharge`, never both; if
// both ever came, the charge that counts is the one to show.
export function takenBackCharge(
  delivery: Pick<PartnerDeliveryDto, 'partnerCharge' | 'waivedCharge'>,
): PartnerWaivedChargeDto | null {
  return cancelCharge(delivery) ? null : withAmount(delivery.waivedCharge)
}

// `<Charge extends ...>`: any object with an amount goes in, and the same kind comes out.
function withAmount<Charge extends { amount: number }>(charge: Charge | null | undefined): Charge | null {
  if (!charge || typeof charge.amount !== 'number' || !Number.isFinite(charge.amount)) return null
  return charge
}

// The charge line's key. A CANCELLATION charge says why (spec 0015, AC-6: the order was cancelled after a rider
// accepted it). Any other reason, which the backend does not send today, shows the amount alone.
export function cancelChargeKey(charge: Pick<PartnerDeliveryChargeDto, 'reason'>): string {
  return charge.reason === 'CANCELLATION' ? 'cancelOutcome.chargedForCancel' : 'cancelOutcome.charged'
}

// The rider can record what happened to the food for this long after the cancel (24 hours, the backend's
// RETURN_TRIP_HELD_HOURS). Past it, "told to bring it back" no longer says anything useful.
const FOOD_RETURN_MS = 24 * 60 * 60 * 1000

// While this line shows, an answer may still arrive, so the order page keeps reading (manualRequestApi.ts).
export const FOOD_COMING_BACK_KEY = 'cancelOutcome.foodComingBack'

// Row 386: the line about food a rider had picked up before the cancel, or null when there is none to show. It reads
// `cancelledFromStatus`, never the status, because an admin can move a cancelled order to Failed. `nowMs` is the
// server's clock (`serverNow()`). `Pick` keeps only the named fields of the type, so a test can pass a small object.
export function returnedFoodKey(
  delivery: Pick<PartnerDeliveryDto, 'cancelledFromStatus' | 'cancelledAt' | 'foodOutcome'>,
  nowMs: number,
): string | null {
  const { cancelledFromStatus, cancelledAt, foodOutcome } = delivery
  // `undefined` is an older server that does not know the field; `null` is "not recorded yet".
  if (foodOutcome === undefined || !cancelledAt || !cancelledFromStatus) return null
  if (!PICKED_UP_STATUSES.includes(cancelledFromStatus)) return null
  const cancelledMs = Date.parse(cancelledAt)
  if (Number.isNaN(cancelledMs)) return null

  if (foodOutcome === 'RETURNED') return 'cancelOutcome.foodReturned'
  if (foodOutcome === 'NOT_RETURNED') return 'cancelOutcome.foodNotReturned'
  return nowMs - cancelledMs < FOOD_RETURN_MS ? FOOD_COMING_BACK_KEY : 'cancelOutcome.foodNotRecorded'
}
