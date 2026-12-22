// Row 325: shared address formatting for the order's own page, My Orders, and multi-leg cards.
import type { TFunction } from 'i18next'
import { createI18n } from '../../../i18n/createI18n'
import type { PartnerDeliveryDropoffDto, PartnerDeliveryPickupDto } from '../types'
import { formatLocationAddress } from './address'
import { customerLine, placeLine } from './customerErased'

// Minimal dropoff fixture shaped like most stored orders: formattedAddress is empty, parts are populated.
function dropoffWith(overrides: Partial<PartnerDeliveryDropoffDto> = {}): PartnerDeliveryDropoffDto {
  return {
    id: 'loc-d1',
    latitude: 39.361,
    longitude: 22.942,
    formattedAddress: '',
    addressLine1: null,
    addressLine2: null,
    street: 'Ιάσονος',
    houseNumber: '12',
    city: 'Βόλος',
    state: 'Θεσσαλία',
    stateCode: null,
    zipCode: '38221',
    countryCode: 'GR',
    dropoffName: 'Ελένη Παπαδοπούλου',
    dropoffPhoneNumber: '+306911223344',
    dropoffBusinessName: null,
    dropoffNotes: null,
    dropoffSellerNotes: null,
    dropoffFloor: null,
    dropoffDoorbell: null,
    ...overrides,
  }
}

describe('formatLocationAddress (row 325)', () => {
  it('uses the trimmed formattedAddress when one is stored', () => {
    const loc = dropoffWith({
      formattedAddress: '  Ιάσονος 12, Βόλος 38221  ',
      street: 'Other Street',
      houseNumber: '99',
    })

    expect(formatLocationAddress(loc)).toBe('Ιάσονος 12, Βόλος 38221')
  })

  it.each([
    ['empty string (most stored orders)', ''],
    ['whitespace only', '   '],
    ['null', null],
  ])('builds the address in Greek order from its parts when formattedAddress is %s', (_label, formattedAddress) => {
    const loc = dropoffWith({ formattedAddress })

    // Street + number, postcode + town, region; GR country code is omitted.
    expect(formatLocationAddress(loc)).toBe('Ιάσονος 12, 38221 Βόλος, Θεσσαλία')
  })

  it('prefers addressLine1 over street + houseNumber when addressLine1 is non-empty, and falls back when blank', () => {
    expect(
      formatLocationAddress(
        dropoffWith({
          formattedAddress: '',
          addressLine1: '  Δημητριάδος 40  ',
          street: 'Ιάσονος',
          houseNumber: '12',
          state: null,
        }),
      ),
    ).toBe('Δημητριάδος 40, 38221 Βόλος')

    expect(
      formatLocationAddress(
        dropoffWith({
          formattedAddress: '',
          addressLine1: '   ',
          street: 'Ιάσονος',
          houseNumber: '12',
          state: null,
        }),
      ),
    ).toBe('Ιάσονος 12, 38221 Βόλος')
  })

  it('never drops the house number even when the street ends with the same number (ruling run9.61)', () => {
    expect(
      formatLocationAddress(
        dropoffWith({
          formattedAddress: '',
          street: 'Πάροδος 3',
          houseNumber: '3',
          state: null,
        }),
      ),
    ).toBe('Πάροδος 3 3, 38221 Βόλος')

    expect(
      formatLocationAddress(
        dropoffWith({
          formattedAddress: '',
          street: 'Ermou 120',
          houseNumber: '120',
          city: 'Volos',
          state: null,
        }),
      ),
    ).toBe('Ermou 120 120, 38221 Volos')

    expect(
      formatLocationAddress(
        dropoffWith({
          formattedAddress: '',
          street: '',
          houseNumber: '12',
          state: null,
        }),
      ),
    ).toBe('12, 38221 Βόλος')
  })

  it('omits Greece ("GR" / "gr") and includes non-Greek country codes', () => {
    expect(
      formatLocationAddress(dropoffWith({ formattedAddress: '', state: null, countryCode: 'gr' })),
    ).toBe('Ιάσονος 12, 38221 Βόλος')

    expect(
      formatLocationAddress(
        dropoffWith({ formattedAddress: '', state: null, city: 'Nicosia', zipCode: '1010', countryCode: 'CY' }),
      ),
    ).toBe('Ιάσονος 12, 1010 Nicosia, CY')
  })

  it('handles partial address parts without stray commas, and works on pickup locations too', () => {
    expect(
      formatLocationAddress(
        dropoffWith({
          formattedAddress: null,
          street: null,
          houseNumber: null,
          zipCode: null,
          state: null,
          city: 'Βόλος',
          countryCode: 'GR',
        }),
      ),
    ).toBe('Βόλος')

    const pickup: PartnerDeliveryPickupDto = {
      id: 'loc-p1',
      latitude: 39.362,
      longitude: 22.943,
      formattedAddress: '',
      street: 'Ερμού',
      houseNumber: '120',
      city: 'Βόλος',
      state: null,
      zipCode: '38221',
      countryCode: 'GR',
      pickupName: 'Nosh',
      pickupPhoneNumber: '+302421012345',
      pickupBusinessName: 'Nosh',
      pickupNotes: null,
    }
    expect(formatLocationAddress(pickup)).toBe('Ερμού 120, 38221 Βόλος')
  })

  it('returns a dash when the location is null, undefined, or has no address parts at all', () => {
    expect(formatLocationAddress(null)).toBe('—')
    expect(formatLocationAddress(undefined)).toBe('—')
    expect(
      formatLocationAddress(
        dropoffWith({
          formattedAddress: '',
          addressLine1: null,
          street: null,
          houseNumber: null,
          zipCode: null,
          city: null,
          state: null,
          countryCode: 'GR',
        }),
      ),
    ).toBe('—')
  })
})

describe('customerLine and placeLine (row 325 + spec 0078)', () => {
  const enT: TFunction = createI18n('en').t.bind(createI18n('en'))
  const elT: TFunction = createI18n('el').t.bind(createI18n('el'))

  it('builds the address from parts when formattedAddress is empty on a held order', () => {
    const order = { customerErasedAt: null, dropoff: dropoffWith({ formattedAddress: '', state: null }) }

    expect(customerLine(order, enT)).toBe('Ελένη Παπαδοπούλου')
    expect(placeLine(order)).toBe('Ιάσονος 12, 38221 Βόλος')
  })

  it('returns a dash for a held order whose dropoff has no address parts, and null when dropoff is absent', () => {
    const emptyDropoff = dropoffWith({
      formattedAddress: '',
      addressLine1: null,
      street: null,
      houseNumber: null,
      zipCode: null,
      city: null,
      state: null,
      countryCode: 'GR',
    })
    expect(placeLine({ customerErasedAt: null, dropoff: emptyDropoff })).toBe('—')
    expect(placeLine({ customerErasedAt: null, dropoff: undefined })).toBeNull()
    expect(customerLine({ customerErasedAt: null, dropoff: undefined }, enT)).toBe('')
  })

  it('shows the erased sentence in English and Greek, keeps only the town if left, and returns null instead of a dash when no town is left', () => {
    const erasedWithTown = {
      customerErasedAt: '2026-12-01T02:00:00.000Z',
      dropoff: dropoffWith({
        dropoffName: '',
        formattedAddress: '',
        addressLine1: null,
        street: null,
        houseNumber: null,
        zipCode: null,
        state: null,
        city: 'Βόλος',
        countryCode: 'GR',
      }),
    }
    expect(customerLine(erasedWithTown, enT)).toBe('Customer details erased')
    expect(customerLine(erasedWithTown, elT)).toBe('Τα στοιχεία του πελάτη διαγράφηκαν')
    expect(placeLine(erasedWithTown)).toBe('Βόλος')

    const erasedWithoutTown = {
      customerErasedAt: '2026-12-01T02:00:00.000Z',
      dropoff: { ...erasedWithTown.dropoff, city: null },
    }
    expect(placeLine(erasedWithoutTown)).toBeNull()
    expect(placeLine({ customerErasedAt: '2026-12-01T02:00:00.000Z', dropoff: undefined })).toBeNull()
  })
})
