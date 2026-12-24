import {
  buildManualRequestFormattedAddress,
  PartnerProfileDto,
} from '../modules/manual-request/types'
import { CUSTOMER_NAME_MAX } from '../modules/manual-request/utils/orderForm'
import { streetAndNumber } from '../modules/manual-request/utils/address'

export interface PartnerPickupFormValues {
  pickupName: string
  pickupPhoneNumber: string
  pickupBusinessName: string
  pickupAddress: {
    streetAddress: string[]
    city: string
    state: string
    zipCode: string
    countryCode: string
    houseNumber: string
    formattedAddress: string
  }
  pickupLatitude: number
  pickupLongitude: number
}

export function mapPartnerProfileToPickupValues(profile: PartnerProfileDto): PartnerPickupFormValues | null {
  if (!profile.pickupAddress) {
    return null
  }

  const { street, houseNumber, city, state, zipCode, countryCode, latitude, longitude, formattedAddress } = profile.pickupAddress
  // The street and its number, the number never dropped (operator ruling run9.61); this line is sent with every order.
  const streetCombined = streetAndNumber(street ?? '', houseNumber ?? null)
  const upperCountryCode = (countryCode ?? '').toUpperCase()
  const finalCity = city ?? ''
  const finalState = (state ?? '').trim()
  const finalZipCode = zipCode ?? ''

  const mappedAddress = {
    streetAddress: streetCombined ? [streetCombined] : [''],
    city: finalCity,
    state: finalState,
    zipCode: finalZipCode,
    countryCode: upperCountryCode,
    houseNumber: '',
  }

  // Use profile name for contact name since profile has no separate contact name field
  const resolvedFormattedAddress =
    formattedAddress?.trim() || buildManualRequestFormattedAddress(mappedAddress)

  return {
    pickupBusinessName: profile.name,
    pickupName: profile.name,
    pickupPhoneNumber: profile.phoneNumber ?? '',
    pickupAddress: {
      ...mappedAddress,
      formattedAddress: resolvedFormattedAddress,
    },
    pickupLatitude: latitude,
    pickupLongitude: longitude,
  }
}

// `reason` is the translation key of why the pickup cannot be used; the form translates it.
export function checkPartnerPickupUsable(profile: PartnerProfileDto | undefined): { usable: boolean; reason: string | null } {
  if (!profile) {
    return { usable: false, reason: 'pickup.profileUnavailable' }
  }

  if (!profile.name || !profile.name.trim()) {
    return { usable: false, reason: 'pickup.missingName' }
  }

  // Row 249 rulings: the profile's name is sent as the pickup contact and business name, which the backend refuses
  // over 100 characters (PICKUP_NAME_LENGTH). Said here first, since the form has no box for either name.
  if (profile.name.trim().length > CUSTOMER_NAME_MAX) {
    return { usable: false, reason: 'pickup.nameTooLong' }
  }

  if (!profile.phoneNumber || profile.phoneNumber.trim().length < 7) {
    return { usable: false, reason: 'pickup.missingPhone' }
  }

  if (!profile.pickupAddress) {
    return { usable: false, reason: 'pickup.missingAddress' }
  }

  const { street, houseNumber, city, latitude, longitude } = profile.pickupAddress

  const streetCombined = streetAndNumber(street ?? '', houseNumber ?? null)
  if (!streetCombined) {
    return { usable: false, reason: 'pickup.missingStreet' }
  }

  // Row 361: only the town. The region may be empty: the admin page leaves it so after an address search (decision 344.8).
  if (!city || !city.trim()) {
    return { usable: false, reason: 'pickup.missingCity' }
  }

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || (latitude === 0 && longitude === 0)) {
    return { usable: false, reason: 'pickup.missingCoordinates' }
  }

  return { usable: true, reason: null }
}
