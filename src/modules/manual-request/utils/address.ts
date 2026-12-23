// Spec 0071 (row 239): the rules that keep the house number a restaurant typed when the map service has none (most Volos
// streets), and keep the result list short. Pure functions, so each rule is tested on its own. They read only fields any
// geocoder gives (street, number, town, postcode, a display line), whichever service row 240 chooses.

import type { PartnerDeliveryDropoffDto, PartnerDeliveryPickupDto } from '../types'

// The translation key of the line by the map after a pick or a "Show on map" that kept a typed number (AC-2).
export const NUMBER_NOT_ON_MAP = 'pin.numberNotOnMap'

// The address fields of one search result, as Nominatim names them.
export interface ResultAddress {
  house_number?: string
  road?: string
  city?: string
  town?: string
  village?: string
  suburb?: string
  neighbourhood?: string
  city_district?: string
  postcode?: string
}

// A letter after a number, Greek or Latin, any case ("12Α", "12a"), kept as typed.
const LETTER = '[A-Za-z\\u0370-\\u03FF\\u1F00-\\u1FFF]'
// One number: 1 to 4 digits and at most one letter.
const ONE = `\\d{1,4}${LETTER}?`
// A Greek postcode written with its space ("382 21"), taken out before looking for a number. A five digit one never
// matches a number anyway (at most four digits).
const POSTCODE = /(^|[\s,])\d{3}\s\d{2}(?=[\s,.;]|$)/gu
// A standalone number, or a range ("20-22", "20 – 22", "20/22"), optionally after "αρ." or "Νο" (any case). It must end
// the word: "28ης" is a street name, not a number. Punctuation may follow it ("20.", "20,").
const NUMBER = new RegExp(
  `(^|[\\s,])((?:(?:αρ|no|νο)\\.?\\s*)?)(${ONE}(?:\\s*[-–/]\\s*${ONE})?)(?=[\\s,.;]|$)`,
  'giu',
)
const ANY_LETTER = new RegExp(LETTER, 'u')

// AC-1 (as ruled after review, run7.10): the house number in what the restaurant typed, or null. The first standalone
// number that follows a word, or comes after "αρ."/"Νο", with Greek postcodes taken out. A number at the very start
// belongs to the street's name ("25 Μαρτίου", "28 Οκτωβρίου" give null, never a wrong number); "25 Μαρτίου 10" gives 10,
// "Ιάσονος, 20, Βόλος" gives 20, "Ιάσονος 20 όροφος 3" gives 20.
export function typedHouseNumber(text: string): string | null {
  const cleaned = text.replace(POSTCODE, '$1 ')
  for (const match of cleaned.matchAll(NUMBER)) {
    const before = cleaned.slice(0, (match.index ?? 0) + (match[1]?.length ?? 0))
    const prefixed = (match[2] ?? '').length > 0
    if (match[3] && (prefixed || ANY_LETTER.test(before))) return match[3]
  }
  return null
}

// The street line: the street name, then the number (Greek order, "Ιάσονος 12"). No street name, no line.
// It builds the street line that is saved (the pick in AddressSection) and the search results' lines, so it always
// keeps the number: a street whose name ends in a number ("Οδός 3" at number 3) must not lose it (row 250 review).
// The stored-address helper below follows the same rule (run9.61): the number is never dropped.
export function streetWithNumber(road: string, number: string | null): string {
  const street = road.trim()
  if (!street) return ''
  return [street, (number ?? '').trim()].filter(Boolean).join(' ')
}

// A stored street and its number: the street, then the number, always. With no street, the number alone, as these
// lines have always shown it. Used by the order page and the pickup line, which is also SENT on every quote and order.
// Operator ruling (13 Dec, run9.61): losing a house number must never happen; showing it twice is better. Some stored
// addresses keep the number in the street too ("Ερμού 120" with 120 reads "Ερμού 120 120"), but no rule can tell that
// apart from a street whose name ends in its own number ("Πάροδος 3" at number 3), so the number is never dropped.
export function streetAndNumber(street: string, number: string | null): string {
  const name = street.trim()
  const houseNumber = (number ?? '').trim()
  return [name, houseNumber].filter(Boolean).join(' ')
}

// A stored address in one line, on the order's page and in My Orders (row 325); a dash when nothing was stored.
export function formatLocationAddress(loc: PartnerDeliveryPickupDto | PartnerDeliveryDropoffDto | null | undefined): string {
  if (!loc) return '—'
  const trimmed = loc.formattedAddress?.trim()
  if (trimmed) return trimmed
  // Greek order, as the order form builds a typed address (row 47, decision 47.8): the street then its
  // number, the postcode before the town, a region if any, and the country only when it is not Greece.
  const streetLine =
    loc.addressLine1?.trim() ||
    // The street and its number, the number never dropped (operator ruling run9.61).
    streetAndNumber(loc.street ?? '', loc.houseNumber ?? null)
  const postcodeTown = [loc.zipCode, loc.city].filter(Boolean).join(' ')
  const country = loc.countryCode && loc.countryCode.toUpperCase() !== 'GR' ? loc.countryCode : null
  const parts = [streetLine || null, postcodeTown || null, loc.state || null, country].filter(Boolean)
  return parts.length ? parts.join(', ') : '—'
}

// The town of a result, as the pick has always chosen it.
export function townOf(a: ResultAddress): string {
  return (
    a.city?.trim() ||
    a.town?.trim() ||
    a.village?.trim() ||
    a.suburb?.trim() ||
    a.neighbourhood?.trim() ||
    a.city_district?.trim() ||
    ''
  )
}

// AC-7: the full address built from the form's fields, when a typed number was kept ("Κουμουνδούρου 20, Βόλος 38221").
export function composedFormattedAddress(street: string, town: string, postcode: string): string {
  const place = [town.trim(), postcode.trim()].filter(Boolean).join(' ')
  return [street.trim(), place].filter(Boolean).join(', ')
}

// AC-5: what the search box and a list line show for a result: "street number, town", or the display line when the
// result has no street name.
export function resultLine(result: { display_name: string; address: ResultAddress }, number?: string | null): {
  main: string
  postcode: string
} {
  const a = result.address
  const road = (a.road ?? '').trim()
  const postcode = (a.postcode ?? '').trim()
  if (!road) return { main: result.display_name.trim(), postcode: '' }
  const street = streetWithNumber(road, number === undefined ? (a.house_number ?? null) : number)
  return { main: [street, townOf(a)].filter(Boolean).join(', '), postcode }
}

// Spec 0095 (AC-13): the same result as two lines in the order form's list, the street over the town and postcode.
export function resultRows(result: { display_name: string; address: ResultAddress }): { street: string; place: string } {
  const a = result.address
  const road = (a.road ?? '').trim()
  if (!road) return { street: result.display_name.trim(), place: '' }
  return {
    street: streetWithNumber(road, a.house_number ?? null),
    place: [townOf(a), (a.postcode ?? '').trim()].filter(Boolean).join(' '),
  }
}

// Lower case, no accents, single spaces, no punctuation between parts: how two display lines are compared.
function folded(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[,\s]+/g, ' ')
    .trim()
}

// AC-4 (as ruled after review, run7.10): each distinct result once, in the service's order, at most `max`. Two results
// are the same when the line the restaurant would see reads the same (street and number, town, postcode), ignoring case and
// accents: the copies of one street collapse, and every line left is one the restaurant can tell apart.
export function distinctResults<T extends { display_name: string; address: ResultAddress }>(results: T[], max: number): T[] {
  const seen = new Set<string>()
  const kept: T[] = []
  for (const result of results) {
    // The line the restaurant sees (street, town, postcode): two results that read the same offer no choice (review).
    const shown = resultLine(result)
    const key = folded(`${shown.main} ${shown.postcode}`)
    if (seen.has(key)) continue
    seen.add(key)
    kept.push(result)
    if (kept.length === max) break
  }
  return kept
}

// AC-5: what the search box starts with for an address the form already holds: "street number, town" as typed, else the
// stored full text (an address from before, with no street line), else nothing.
export function searchBoxText(address: {
  streetAddress?: string[]
  city?: string
  formattedAddress?: string
} | undefined): string {
  const street = address?.streetAddress?.[0]?.trim() ?? ''
  // No street typed (review): the stored full text, never the town alone.
  if (!street) return address?.formattedAddress?.trim() ?? ''
  return [street, address?.city?.trim()].filter(Boolean).join(', ')
}
