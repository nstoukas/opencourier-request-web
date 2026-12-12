import type { TFunction } from 'i18next'

// Row 241 (test round F5): the backend's codes on the order page, worded in the restaurant's language. The codes are
// the backend's enums (prisma/schema.prisma: EnumSettingVehicleType, EnumDeliverableAction, EnumUndeliverableAction);
// the words live only in this app's resources (en.ts, el.ts), so the backend is not changed. A code this app does not
// know yet (a newer server) shows as it is, the same as an item's box size, so nothing is hidden.

// `Record<string, string>`: a plain lookup table from a code to its key in the resources.
const VEHICLE_KEYS: Record<string, string> = {
  BICYCLE: 'orderPage.vehicleBicycle',
  MOTORCYCLE: 'orderPage.vehicleMotorcycle',
  CAR: 'orderPage.vehicleCar',
  SCOOTER: 'orderPage.vehicleScooter',
  ON_FOOT: 'orderPage.vehicleOnFoot',
}

// What the rider does on reaching the customer.
const DELIVERABLE_KEYS: Record<string, string> = {
  MEET_AT_DOOR: 'orderPage.deliverableMeetAtDoor',
  LEAVE_AT_DOOR: 'orderPage.deliverableLeaveAtDoor',
}

// What the rider does when the customer cannot be reached.
const UNDELIVERABLE_KEYS: Record<string, string> = {
  LEAVE_AT_DOOR: 'orderPage.undeliverableLeaveAtDoor',
  RETURN: 'orderPage.undeliverableReturn',
  DISCARD: 'orderPage.undeliverableDiscard',
}

function worded(code: string | null | undefined, keys: Record<string, string>, t: TFunction): string {
  if (!code) return '—'
  const key = keys[code]
  return key ? t(key) : code
}

export const vehicleText = (code: string | null | undefined, t: TFunction) => worded(code, VEHICLE_KEYS, t)
export const deliverableActionText = (code: string | null | undefined, t: TFunction) => worded(code, DELIVERABLE_KEYS, t)
export const undeliverableActionText = (code: string | null | undefined, t: TFunction) =>
  worded(code, UNDELIVERABLE_KEYS, t)

// A database id as this backend makes them (a cuid: "c", then 24 lowercase letters and digits). Nobody types one.
const MACHINE_ID = /^c[a-z0-9]{24}$/

// Row 241 (test round F6, F8): the order reference as the restaurant knows it, or '' when it has none of its own.
// The order form types no reference, so a delivery stores its quote's id there (`orderReference || quoteId` in
// mapDeliveryInputForPartner) and the legs of an order share the first leg's quote id, or "typed#quoteId"
// (`orderReferenceForLegs`). Those ids are the system's, not the restaurant's, so they are not shown; a reference
// the restaurant typed in the Edit dialog, or its own system sent through the API, is shown as it is.
export function restaurantReferenceOf(
  reference: string | null | undefined,
  quoteIds: Array<string | null | undefined> = [],
): string {
  const text = (reference ?? '').trim()
  if (!text) return ''
  if (MACHINE_ID.test(text) || quoteIds.includes(text)) return ''
  // "typed#quoteId": the typed part only.
  const cut = text.lastIndexOf('#')
  if (cut > 0 && MACHINE_ID.test(text.slice(cut + 1))) return text.slice(0, cut).trim()
  return text
}
