// Turning a typed address into a map point. Shared by the order form and the saved customer dialog
// (spec 0005), so both look an address up the same way. Moved here from CreateDeliveryForm.tsx.
//
// Spec 0073 (row 240): every lookup goes to the co-op's own address service, through the portal's own server
// (the partner proxy) and the backend's `GET /address-search`. The browser never calls an outside map service.

import { manualRequestFetch } from '../../../api/manualRequestApi'
import { isTooManyRequests, NO_ANSWER_CODE } from '../../../i18n/serverText'
import { GeoPoint } from './orderForm'
import { composedFormattedAddress, NUMBER_NOT_ON_MAP, ResultAddress, streetWithNumber, typedHouseNumber } from './address'

// The address fields a lookup reads. Any address form value with these fields fits.
export interface GeocodableAddress {
  streetAddress?: string[]
  houseNumber?: string
  city?: string
  state?: string
  zipCode?: string
  countryCode?: string
}

// ─── The search itself (spec 0073, AC-1) ──────────────────────────────────────

// One place the address service found. The backend passes on these fields of Nominatim's own answer and no others,
// so row 239's helpers (`./address.ts`) read it unchanged. `&` joins two types: every field of both.
export interface AddressSearchResult {
  place_id: number
  display_name: string
  lat: string
  lon: string
  address: ResultAddress & { state?: string; country_code?: string }
}

// Ask the co-op's address service. `limit`: 10 for the search list (row 239 keeps 5 distinct), 1 for a lookup. The
// backend waits at most 4 s for the service and answers 503 ADDRESS_SEARCH_UNAVAILABLE after that. A failure throws
// the request helper's error (`statusCode`, `code`); `addressSearchFailureKey` below words it.
export async function searchAddresses(q: string, limit: 1 | 10): Promise<AddressSearchResult[]> {
  // URLSearchParams encodes the text safely (spaces, Greek letters, "&").
  const query = new URLSearchParams({ q, limit: String(limit) })
  const results = await manualRequestFetch<AddressSearchResult[]>(`/address-search?${query.toString()}`)
  return Array.isArray(results) ? results : []
}

// The translation key of AC-3's one line: the service down or slow (503 ADDRESS_SEARCH_UNAVAILABLE), the proxy's 502,
// the request helper's own timeout, a refused query (400), or anything else that is not one of the two below.
export const ADDRESS_SEARCH_UNAVAILABLE = 'address.searchUnavailable'

// What a failed search or Show on map says (spec 0073, AC-3), as a translation key, or null for a 401: the request
// helper has already handed that to the portal frame's session check (`onPartnerUnauthorized`), which says it.
export function addressSearchFailureKey(error: unknown): string | null {
  if ((error as { statusCode?: unknown } | null)?.statusCode === 401) return null
  // Too many requests in a minute (spec 0065): the portal's own sentence.
  if (isTooManyRequests(error)) return 'common.tooManyRequests'
  return ADDRESS_SEARCH_UNAVAILABLE
}

// The pickup fallback at Get price keeps its wording (spec 0073, AC-3): "did not answer" for the service, "check your
// connection" when nothing answered at all (no connection, the proxy's 502). Always a sentence: Get price stops on it.
export function pickupLookupFailureKey(error: unknown): string {
  if ((error as { statusCode?: unknown } | null)?.statusCode === 401) return 'form.sessionExpired'
  if (isTooManyRequests(error)) return 'common.tooManyRequests'
  if ((error as { code?: unknown } | null)?.code === NO_ANSWER_CODE) return 'pin.lookupFailed'
  return 'pin.lookupTimedOut'
}

// `houseNumber` (spec 0071): the number the map service has for the place found, if any.
export type GeocodeCoordinatesResult = { latitude: number; longitude: number; displayName?: string; houseNumber?: string }

// The part of an address that decides where its map point is. When it changes after the point was set
// (a pick from the address search, a picked saved customer, a customer as loaded), the point belongs to
// another address and must be looked up again (spec 0005; the order form and the customer dialog).
export function addressPinKey(address: GeocodableAddress | undefined): string {
  return [address?.streetAddress?.[0], address?.city, address?.zipCode]
    .map((part) => (part ?? '').trim().toLowerCase())
    .join('|')
}

// 0,0 is what an empty form holds, never a real Volos address.
export function hasValidCoordinates(latitude: number, longitude: number) {
  return Number.isFinite(latitude) && Number.isFinite(longitude) && !(latitude === 0 && longitude === 0)
}

// The first place found for a typed address, or null when the service finds none. Throws when the search fails
// (the callers word it: `addressSearchFailureKey`, `pickupLookupFailureKey`).
export async function geocodeCoordinatesFromAddress(address: GeocodableAddress): Promise<GeocodeCoordinatesResult | null> {
  const query = [
    address.streetAddress?.[0],
    address.houseNumber,
    address.city,
    address.state,
    address.zipCode,
    address.countryCode,
  ]
    .filter(Boolean)
    .join(', ')
  // Nothing to look up (a pickup with no address on file): not found, as the public service's refusal gave before,
  // rather than a request the backend would refuse.
  if (!query.trim()) return null

  const [first] = await searchAddresses(query, 1)
  if (!first) return null

  const latitude = parseFloat(first.lat)
  const longitude = parseFloat(first.lon)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null

  return {
    latitude,
    longitude,
    displayName: first.display_name?.trim() || undefined,
    houseNumber: first.address?.house_number?.trim() || undefined,
  }
}

// ─── "Show on map" (spec 0016, AC-4) ──────────────────────────────────────────

// The translation key of the sentence shown when the lookup finds nothing. Every sentence this
// file returns is a key; the form translates it where it is shown.
export const ADDRESS_NOT_FOUND_ON_MAP = 'pin.notFound'

// Where to put the pin for a typed address: the lookup's point, or, when the lookup finds nothing or the address
// service does not answer (row 283), `fallback` (the restaurant's own point, else Volos centre) with the sentence to
// show. Too many requests and a lost session (401: null, the session check says it) are errors, with no point.
export type PinLookupResult =
  | { point: GeoPoint; formattedAddress: string | null; message: string | null }
  | { error: string | null }

// Whether the sentence came with the fallback point, which is never the customer's door: both forms then refuse to
// confirm the pin until the map is moved.
export function isFallbackPointMessage(message: string | null): boolean {
  return message === ADDRESS_NOT_FOUND_ON_MAP || message === ADDRESS_SEARCH_UNAVAILABLE
}

export async function lookUpPinForAddress(address: GeocodableAddress, fallback: GeoPoint): Promise<PinLookupResult> {
  let found: GeocodeCoordinatesResult | null
  try {
    found = await geocodeCoordinatesFromAddress(address)
  } catch (lookupError) {
    const failure = addressSearchFailureKey(lookupError)
    // Row 283: no answer from the address service still opens the map, so a typed address can be ordered without it.
    if (failure === ADDRESS_SEARCH_UNAVAILABLE) return { point: fallback, formattedAddress: null, message: failure }
    return { error: failure }
  }
  if (!found) {
    return { point: fallback, formattedAddress: null, message: ADDRESS_NOT_FOUND_ON_MAP }
  }
  // Spec 0071 (AC-2, AC-7): the typed street holds a number the map has not: keep the typed address as the full text
  // (the map's has no number) and ask the restaurant to check the pin.
  const street = address.streetAddress?.[0] ?? ''
  if (!found.houseNumber && typedHouseNumber(street) !== null) {
    return {
      point: { latitude: found.latitude, longitude: found.longitude },
      formattedAddress: composedFormattedAddress(street, address.city ?? '', address.zipCode ?? ''),
      message: NUMBER_NOT_ON_MAP,
    }
  }
  // Row 385: the typed address, not the service's long text, unless no street was typed.
  return {
    point: { latitude: found.latitude, longitude: found.longitude },
    formattedAddress: street.trim()
      ? composedFormattedAddress(
          streetWithNumber(street, address.houseNumber ?? null),
          address.city ?? '',
          address.zipCode ?? '',
        )
      : found.displayName ?? null,
    message: null,
  }
}
