// Small rules of the order form (spec 0006), kept apart from the component so each one can be read
// and tested on its own.

// ─── Order total (AC-4) ───────────────────────────────────────────────────────

export const ORDER_TOTAL_MAX = 1000

// Digits, then optionally a comma or a point and one or two digits: "12,50", "12.50", "0", "1000".
// No thousands separators, no "€", no sign, no ".5" and no "12.".
const EURO_AMOUNT = /^\d{1,4}([.,]\d{1,2})?$/

// Why a typed total is refused, as the translation key of the words (the form translates it), or
// null when it is fine.
export function orderTotalProblem(text: string): string | null {
  const trimmed = text.trim()
  if (trimmed === '') return 'form.totalMissing'
  if (!EURO_AMOUNT.test(trimmed)) return 'form.totalNotAmount'
  if (Number(trimmed.replace(',', '.')) > ORDER_TOTAL_MAX) return 'form.totalTooHigh'
  return null
}

// The typed total as a number ("12,50" is 12.5), or null when the text is refused.
export function parseEuroAmount(text: string): number | null {
  if (orderTotalProblem(text) !== null) return null
  return Number(text.trim().replace(',', '.'))
}

// The typed total in whole cents, as the backend keeps money ("12,50" is 1250; decision 27.5), or null
// when the text is refused. Rounded because 0.29 * 100 is 28.999… in floating point, not 29.
export function euroAmountToCents(text: string): number | null {
  const euros = parseEuroAmount(text)
  return euros === null ? null : Math.round(euros * 100)
}

// ─── Ready in (AC-6) ──────────────────────────────────────────────────────────

// `as const` keeps the exact numbers as the type (0 | 10 | 15 | 20 | 30), not just `number`.
export const READY_IN_MINUTES = [0, 10, 15, 20, 30] as const
export type ReadyInMinutes = (typeof READY_IN_MINUTES)[number]

// The Ready in choices (spec 0023, AC-2): the fixed ones plus the restaurant's usual time when it is
// not among them, in order.
export function readyInOptions(usualPrepMinutes: number | null | undefined): number[] {
  const all = new Set<number>(READY_IN_MINUTES)
  if (typeof usualPrepMinutes === 'number' && Number.isInteger(usualPrepMinutes) && usualPrepMinutes >= 0) {
    all.add(usualPrepMinutes)
  }
  return Array.from(all).sort((a, b) => a - b)
}

// A Ready in the form accepts: a whole number of minutes from 0 to 90 (the usual time's range).
export function isReadyInMinutes(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 90
}

// The moment the order is ready: now plus the chosen minutes ("Now" is plus 0), as ISO text.
export function readyAtFromMinutes(minutes: number, now: Date = new Date()): string {
  return new Date(now.getTime() + minutes * 60_000).toISOString()
}

// ─── The price (AC-12) ────────────────────────────────────────────────────────

// A price is past its `expiresAt`. A quote with no `expiresAt` never expires in the page.
export function isQuoteExpired(quote: { expiresAt: string | null }, now: number = Date.now()): boolean {
  if (!quote.expiresAt) return false
  return Date.parse(quote.expiresAt) <= now
}

// The backend refused to send because of the quote itself: expired (QUOTE_HAS_EXPIRED) or unknown
// (a 404). The page then asks for a new price instead of showing an error.
export function isQuoteFailure(error: unknown): boolean {
  const err = error as { code?: string; statusCode?: number } | undefined
  return err?.code === 'QUOTE_HAS_EXPIRED' || err?.code === 'NOT_FOUND' || err?.statusCode === 404
}

// ─── Floor, doorbell and the note (spec 0016, AC-1 and AC-2) ──────────────────

// The backend's column sizes (Delivery.dropoffFloor and dropoffDoorbell, SavedCustomer.floor and doorbell).
export const FLOOR_MAX = 20
export const DOORBELL_MAX = 60
export const RIDER_NOTE_MAX = 250
// Row 249: the customer's name, on an order and on a saved customer. The backend refuses a longer one with
// CUSTOMER_NAME_LENGTH (its columns hold 255, but no real name needs more than 100 and the rider reads it).
export const CUSTOMER_NAME_MAX = 100
// Delivery.pickupNotes, dropoffNotes and dropoffSellerNotes are 255 characters in the database. The backend refuses a
// longer one with PICKUP_NOTE_LENGTH or DROPOFF_NOTE_LENGTH (row 281).
export const DELIVERY_NOTE_COLUMN_MAX = 255
// Row 401: the restaurant's own order reference, as typed in the portal. The server takes 150 (its ORDER_REFERENCE_MAX),
// because the boxes of one order store `typed#quoteId`: 100 typed, "#" and a 25 character id must still fit.
export const ORDER_REFERENCE_MAX_LENGTH = 100

// The counter shows once this share of the limit is used (16 of 20, 48 of 60, 200 of 250).
export const COUNTER_FROM_SHARE = 0.8

// The note the rider app shows (dropoffSellerNotes): only the restaurant's note now. Floor and doorbell
// travel in their own fields (spec 0016, AC-2).
export function riderNoteText(note: string | undefined): string {
  return cutToCharacters((note ?? '').trim(), DELIVERY_NOTE_COLUMN_MAX)
}

// The note admin shows (dropoffNotes): "Floor: 3 · Doorbell: Papadopoulou" on the first line (each part
// left out when empty, the line left out when both are), then the note. Admin pages read floor and
// doorbell only here until they show the new fields. Cut to the column's 255 characters by shortening
// the note, never the floor line. Built only at sending, never written back into the form.
// ⚠ The courier app copies this first line by hand to take it off the customer's note (opencourier-mobile,
// `adminFloorLine` in src/utilities/jobCard.ts, row 235): a change to the wording, the " · " or the order
// here must be made there too, in the same row, or riders read this English line as the customer's note.
export function composeAdminNote(
  floor: string | undefined,
  doorbell: string | undefined,
  note: string | undefined,
): string {
  const noteText = (note ?? '').trim()
  const firstLine = floorLineOf(floor, doorbell)
  if (!firstLine) return cutToCharacters(noteText, DELIVERY_NOTE_COLUMN_MAX)
  if (!noteText) return firstLine
  const room = adminNoteRoom(floor, doorbell)
  return room > 0 ? `${firstLine}\n${cutToCharacters(noteText, room)}` : firstLine
}

// "Floor: 3 · Doorbell: Papadopoulou", each part left out when empty; '' when both are.
function floorLineOf(floor: string | null | undefined, doorbell: string | null | undefined): string {
  const floorText = (floor ?? '').trim()
  const doorbellText = (doorbell ?? '').trim()
  return [floorText ? `Floor: ${floorText}` : '', doorbellText ? `Doorbell: ${doorbellText}` : '']
    .filter(Boolean)
    .join(' · ')
}

// Row 241 review: how many characters of note fit in the 255 character admin note behind this order's floor and
// doorbell line and its line break. Counted by character (Array.from), the way the note is cut, so the Edit
// dialog's box can stop at exactly the length that is kept whole.
export function adminNoteRoom(floor: string | null | undefined, doorbell: string | null | undefined): number {
  const firstLine = floorLineOf(floor, doorbell)
  return firstLine ? DELIVERY_NOTE_COLUMN_MAX - Array.from(firstLine).length - 1 : DELIVERY_NOTE_COLUMN_MAX
}

// Row 241 review: true only when the admin note no longer holds the note the order was first sent with
// (dropoffSellerNotes), which means an edit changed it. A note cut to fit behind the floor line at sending is the
// same note, so it does not count as a change.
export function noteChangedSinceSent(
  stored: string | null | undefined,
  firstNote: string | null | undefined,
  floor: string | null | undefined,
  doorbell: string | null | undefined,
): boolean {
  const first = (firstNote ?? '').trim()
  if (!first) return false
  return composeAdminNote(floor ?? undefined, doorbell ?? undefined, first) !== (stored ?? '')
}

// Row 241 (test round F5): the restaurant's own note out of the admin note (dropoffNotes), the opposite of
// composeAdminNote. The stored text starts with "Floor: 3 · Doorbell: Papadopoulou" in English for admin; the
// restaurant sees floor and doorbell in their own rows, so it is shown (and edited) the note alone. A stored text
// that does not start with the line this order's floor and doorbell make (an older order, or a note sent through
// the API) is shown whole, so nothing the restaurant wrote is hidden.
export function restaurantNoteOf(
  stored: string | null | undefined,
  floor: string | null | undefined,
  doorbell: string | null | undefined,
): string {
  const text = stored ?? ''
  const firstLine = composeAdminNote(floor ?? undefined, doorbell ?? undefined, '')
  if (!firstLine) return text
  if (text === firstLine) return ''
  if (text.startsWith(`${firstLine}\n`)) return text.slice(firstLine.length + 1)
  return text
}

// The first `max` characters of a text. `Array.from` splits by character (code point), the way
// Postgres counts a VarChar, so an emoji is never cut in half (`slice` counts UTF-16 units, and half an
// emoji arrives as a replacement character).
function cutToCharacters(text: string, max: number): string {
  const characters = Array.from(text)
  return characters.length <= max ? text : characters.slice(0, max).join('')
}

// ─── The drop off pin (spec 0016, AC-4) ───────────────────────────────────────

// The zoom the pin map opens at: about one building across a phone screen.
export const PIN_MAP_ZOOM = 17

// Where the map opens when a typed address is not found and the restaurant's own pickup point is not
// usable: Volos centre (the instance this page serves).
export const VOLOS_CENTRE = { latitude: 39.3622, longitude: 22.9425 }

// A drop off point the restaurant confirmed, and the address it was confirmed for (`addressPinKey`).
// The pin counts as confirmed only while the form still holds exactly this point and this address.
export interface ConfirmedPin {
  latitude: number
  longitude: number
  pinKey: string
}

export function isPinConfirmed(
  confirmed: ConfirmedPin | null,
  latitude: number,
  longitude: number,
  pinKey: string,
): boolean {
  return (
    confirmed !== null &&
    confirmed.latitude === latitude &&
    confirmed.longitude === longitude &&
    confirmed.pinKey === pinKey
  )
}

// ─── A point on the map ───────────────────────────────────────────────────────
// (The address search's area preference, spec 0006 AC-10, went with spec 0073: the co-op's own address service
// holds only the area around the instance, so there is nothing further away to push down.)

export interface GeoPoint {
  latitude: number
  longitude: number
}

// Row 384: whether a phone can dial what was typed as the customer's phone: a Greek number of 10 digits, with or without
// 30 before it, or + (or 00), the country code and the rest. The server has the last word and stores it in one form.
export function isDialablePhone(typed: string): boolean {
  const compact = typed.replace(/[\s().\-/]/g, '')
  return /^(?:\+|00)[1-9][0-9]{6,14}$/.test(compact) || /^[0-9]{10,12}$/.test(compact)
}
