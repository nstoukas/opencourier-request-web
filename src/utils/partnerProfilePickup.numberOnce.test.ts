import { mapPartnerProfileToPickupValues, checkPartnerPickupUsable } from './partnerProfilePickup'
import { PartnerProfileDto } from '../modules/manual-request/types'

// Row 250: the pickup line read "Ermou 120 120" when the stored street already held the number (twelve of Nosh's
// orders on dev). The pickup values say the number once.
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

describe('partner pickup, the number once (row 250)', () => {
  it('maps a street that already ends with its number to one street line ("Ermou 120")', () => {
    const mapped = mapPartnerProfileToPickupValues(profileWith('Ermou 120', '120'))
    expect(mapped?.pickupAddress.streetAddress).toEqual(['Ermou 120'])
  })

  it('builds the pickup line, when none is stored, with the number once', () => {
    const mapped = mapPartnerProfileToPickupValues(profileWith('Ermou 120', '120', null))
    expect(mapped?.pickupAddress.formattedAddress).not.toMatch(/120 120/)
    expect(mapped?.pickupAddress.formattedAddress).toMatch(/^Ermou 120\b/)
  })

  it('still joins a plain street and its number ("Ermou" and "120")', () => {
    const mapped = mapPartnerProfileToPickupValues(profileWith('Ermou', '120'))
    expect(mapped?.pickupAddress.streetAddress).toEqual(['Ermou 120'])
  })

  it('keeps the number of a street named after a date ("25 Μαρτίου" and 25)', () => {
    const mapped = mapPartnerProfileToPickupValues(profileWith('25 Μαρτίου', '25'))
    expect(mapped?.pickupAddress.streetAddress).toEqual(['25 Μαρτίου 25'])
  })

  it('a pickup with only a number is still usable, and with neither street nor number is not', () => {
    expect(checkPartnerPickupUsable(profileWith('Ermou 120', '120'))).toEqual({ usable: true, reason: null })
    expect(checkPartnerPickupUsable(profileWith(null, '120'))).toEqual({ usable: true, reason: null })
    expect(checkPartnerPickupUsable(profileWith(null, null))).toEqual({ usable: false, reason: 'pickup.missingStreet' })
  })
})
