import { mapPartnerProfileToPickupValues, checkPartnerPickupUsable } from './partnerProfilePickup'
import { PartnerProfileDto } from '../modules/manual-request/types'

// Operator ruling run9.61 (13 Dec, row 250): "Losing the number should never happen, better to show it twice."
// The pickup street these values carry is SENT on every quote and order, so a restaurant on "Πάροδος 3" at number 3
// must send "Πάροδος 3 3", never "Πάροδος 3" (a rider would look for a building that is not theirs).
function profileWith(street: string | null, houseNumber: string | null, formattedAddress: string | null = null): PartnerProfileDto {
  return {
    name: 'Nosh',
    phoneNumber: '+302421012345',
    pickupAddress: {
      street,
      houseNumber,
      city: 'Volos',
      state: 'Thessaly',
      zipCode: '38221',
      countryCode: 'GR',
      latitude: 39.3628,
      longitude: 22.9435,
      formattedAddress,
    },
  } as PartnerProfileDto
}

describe('partner pickup, the number never dropped (ruling run9.61)', () => {
  it('sends "Πάροδος 3" at number 3 as the street "Πάροδος 3 3", with no separate number', () => {
    const mapped = mapPartnerProfileToPickupValues(profileWith('Πάροδος 3', '3'))
    expect(mapped?.pickupAddress.streetAddress).toEqual(['Πάροδος 3 3'])
    expect(mapped?.pickupAddress.houseNumber).toBe('')
  })

  it('sends a stored repeat with the number kept ("Ermou 120" and 120 gives "Ermou 120 120")', () => {
    const mapped = mapPartnerProfileToPickupValues(profileWith('Ermou 120', '120'))
    expect(mapped?.pickupAddress.streetAddress).toEqual(['Ermou 120 120'])
  })

  it('builds the pickup line, when none is stored, with the number kept', () => {
    const mapped = mapPartnerProfileToPickupValues(profileWith('Πάροδος 3', '3', null))
    expect(mapped?.pickupAddress.formattedAddress).toMatch(/^Πάροδος 3 3\b/)
  })

  it('still joins a plain street and its number ("Ermou" and "120")', () => {
    const mapped = mapPartnerProfileToPickupValues(profileWith('Ermou', '120'))
    expect(mapped?.pickupAddress.streetAddress).toEqual(['Ermou 120'])
  })

  it('keeps the number of a street named after a date ("25 Μαρτίου" and 25)', () => {
    const mapped = mapPartnerProfileToPickupValues(profileWith('25 Μαρτίου', '25'))
    expect(mapped?.pickupAddress.streetAddress).toEqual(['25 Μαρτίου 25'])
  })

  it('sends the number alone with no street, and the street alone with no number', () => {
    expect(mapPartnerProfileToPickupValues(profileWith(null, '120'))?.pickupAddress.streetAddress).toEqual(['120'])
    expect(mapPartnerProfileToPickupValues(profileWith('Ermou', null))?.pickupAddress.streetAddress).toEqual(['Ermou'])
  })

  it('a pickup with only a number is still usable, and with neither street nor number is not', () => {
    expect(checkPartnerPickupUsable(profileWith('Πάροδος 3', '3'))).toEqual({ usable: true, reason: null })
    expect(checkPartnerPickupUsable(profileWith('Ermou 120', '120'))).toEqual({ usable: true, reason: null })
    expect(checkPartnerPickupUsable(profileWith(null, '120'))).toEqual({ usable: true, reason: null })
    expect(checkPartnerPickupUsable(profileWith(null, null))).toEqual({ usable: false, reason: 'pickup.missingStreet' })
    expect(checkPartnerPickupUsable(profileWith('  ', '  '))).toEqual({ usable: false, reason: 'pickup.missingStreet' })
  })

  it('says the missing street first, before a missing city or missing coordinates', () => {
    const noStreetNoCity = {
      ...profileWith(null, null),
      pickupAddress: { ...profileWith(null, null).pickupAddress!, city: null, state: null, latitude: 0, longitude: 0 },
    } as PartnerProfileDto
    expect(checkPartnerPickupUsable(noStreetNoCity)).toEqual({ usable: false, reason: 'pickup.missingStreet' })
  })
})
