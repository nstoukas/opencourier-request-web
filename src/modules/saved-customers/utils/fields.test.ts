import {
  DEFAULT_COUNTRY_CODE,
  customerFieldsFromOrder,
  orderValuesFromCustomer,
  phoneSearchDigits,
  customerStreet,
} from './fields'
import type { SavedCustomer } from '../types'

describe('fields.ts mapping utilities', () => {
  describe('customerFieldsFromOrder', () => {
    it('maps floor and doorbell, note to notes, trims strings, and turns empty optional texts into null', () => {
      const orderValues = {
        dropoffName: '  Katerina Sakellaropoulou  ',
        dropoffPhoneNumber: '  +30 691 234 5678  ',
        note: '   Ring doorbell twice   ',
        floor: '  Floor 2  ',
        doorbell: '  Flat B  ',
        dropoffAddress: {
          streetAddress: ['  Politechniou 12  '],
          houseNumber: '',
          city: '  Volos  ',
          zipCode: '  38221  ',
          formattedAddress: '  Politechniou 12, Volos, 38221  ',
        },
        dropoffLatitude: 39.362,
        dropoffLongitude: 22.945,
      }

      const result = customerFieldsFromOrder(orderValues)

      expect(result).toEqual({
        name: 'Katerina Sakellaropoulou',
        phone: '+30 691 234 5678',
        notes: 'Ring doorbell twice',
        addressLine1: 'Politechniou 12',
        floor: 'Floor 2',
        doorbell: 'Flat B',
        city: 'Volos',
        zipCode: '38221',
        latitude: 39.362,
        longitude: 22.945,
        formattedAddress: 'Politechniou 12, Volos, 38221',
      })
    })

    it('turns whitespace-only or empty optional texts into null and never saves business name', () => {
      const orderValues: any = {
        dropoffName: 'Nikos',
        dropoffPhoneNumber: '2421012345',
        note: '   ',
        floor: '   ',
        doorbell: '   ',
        dropoffBusinessName: 'Nikos Bakery', // MUST NOT be saved
        dropoffAddress: {
          streetAddress: ['Iasonos 1'],
          houseNumber: '',
          city: 'Volos',
          zipCode: '   ',
          formattedAddress: '',
        },
      }

      const result = customerFieldsFromOrder(orderValues)

      expect(result.notes).toBeNull()
      expect(result.floor).toBeNull()
      expect(result.doorbell).toBeNull()
      expect((result as any).addressLine2).toBeUndefined()
      expect(result.zipCode).toBeNull()
      expect(result.formattedAddress).toBeNull()
      expect((result as any).businessName).toBeUndefined()
      expect((result as any).dropoffBusinessName).toBeUndefined()
      expect(result.latitude).toBe(0)
      expect(result.longitude).toBe(0)
    })

    it('handles completely empty or missing dropoff values safely', () => {
      const result = customerFieldsFromOrder({})
      expect(result).toEqual({
        name: '',
        phone: '',
        notes: null,
        addressLine1: '',
        floor: null,
        doorbell: null,
        city: '',
        zipCode: null,
        latitude: 0,
        longitude: 0,
        formattedAddress: null,
      })
    })
  })

  describe('orderValuesFromCustomer', () => {
    it('sets country GR, state empty string, coordinates, and maps fields back to form structure', () => {
      const customer: SavedCustomer = {
        id: 'cust-456',
        name: 'Dimitris Diamantidis',
        phone: '+306987654321',
        notes: 'Leave at front porch',
        addressLine1: 'Dimitriadis 150',
        addressLine2: null,
        floor: 'Floor 3',
        doorbell: 'Diamantidis',
        city: 'Volos',
        zipCode: '38221',
        latitude: 39.358,
        longitude: 22.948,
        formattedAddress: 'Dimitriadis 150, Volos',
        lastUsedAt: '2026-10-26T14:00:00Z',
        createdAt: '2026-10-20T10:00:00Z',
        updatedAt: '2026-10-26T14:00:00Z',
      }

      const orderValues = orderValuesFromCustomer(customer)

      expect(orderValues).toEqual({
        dropoffName: 'Dimitris Diamantidis',
        dropoffPhoneNumber: '+306987654321',
        floor: 'Floor 3',
        doorbell: 'Diamantidis',
        note: 'Leave at front porch',
        dropoffAddress: {
          streetAddress: ['Dimitriadis 150'],
          houseNumber: '',
          city: 'Volos',
          state: '',
          zipCode: '38221',
          countryCode: DEFAULT_COUNTRY_CODE,
          formattedAddress: 'Dimitriadis 150, Volos 38221',
        },
        dropoffLatitude: 39.358,
        dropoffLongitude: 22.948,
      })
      expect(DEFAULT_COUNTRY_CODE).toBe('GR')
    })

    it('falls back to empty strings when optional customer fields are null', () => {
      const customer: SavedCustomer = {
        id: 'cust-789',
        name: 'Anna',
        phone: '+306900000000',
        notes: null,
        addressLine1: 'Ermou 1',
        addressLine2: null,
        floor: null,
        doorbell: null,
        city: 'Volos',
        zipCode: null,
        latitude: 39.36,
        longitude: 22.94,
        formattedAddress: null,
        lastUsedAt: '2026-10-26T14:00:00Z',
        createdAt: '2026-10-20T10:00:00Z',
        updatedAt: '2026-10-26T14:00:00Z',
      }

      const orderValues = orderValuesFromCustomer(customer)

      expect(orderValues.note).toBe('')
      expect(orderValues.floor).toBe('')
      expect(orderValues.doorbell).toBe('')
      expect(orderValues.dropoffAddress.houseNumber).toBe('')
      expect(orderValues.dropoffAddress.zipCode).toBe('')
      // Row 385: built from the fields, so a customer with no stored text has it too.
      expect(orderValues.dropoffAddress.formattedAddress).toBe('Ermou 1, Volos')
      expect(orderValues.dropoffAddress.state).toBe('')
      expect(orderValues.dropoffAddress.countryCode).toBe('GR')
    })
  })

  describe('orderValuesFromCustomer: the short address (row 385)', () => {
    const LONG = 'Ιάσονος, Άγιος Νικόλαος, Δήμος Βόλου, Περιφέρεια Θεσσαλίας, 385 00, Ελλάδα'
    const saved = (over: Partial<SavedCustomer>): SavedCustomer => ({
      id: 'cust-385',
      name: 'Anna',
      phone: '+306900000000',
      notes: null,
      addressLine1: 'Ιάσονος 12',
      addressLine2: null,
      floor: null,
      doorbell: null,
      city: 'Βόλος',
      zipCode: '385 00',
      latitude: 39.36,
      longitude: 22.94,
      formattedAddress: LONG,
      lastUsedAt: null,
      createdAt: '2026-10-20T10:00:00Z',
      updatedAt: '2026-10-26T14:00:00Z',
      ...over,
    })

    it.each([
      ['a stored long text', {}, 'Ιάσονος 12, Βόλος 385 00'],
      ['no postcode', { zipCode: null }, 'Ιάσονος 12, Βόλος'],
      ['no street', { addressLine1: '' }, LONG],
      ['a street of spaces', { addressLine1: '   ' }, LONG],
      ['no street and no stored text', { addressLine1: '', formattedAddress: null }, ''],
    ])('with %s', (_what, over, expected) => {
      expect(orderValuesFromCustomer(saved(over)).dropoffAddress.formattedAddress).toBe(expected)
    })
  })

  describe('phoneSearchDigits', () => {
    it('strips non-digits and keeps only the last 10 digits', () => {
      expect(phoneSearchDigits('0030 691 234 5678')).toBe('6912345678')
      expect(phoneSearchDigits('+30 691-234-5678')).toBe('6912345678')
      expect(phoneSearchDigits('+30 (24210) 12345')).toBe('2421012345')
    })

    it('keeps all digits if there are fewer than 10', () => {
      expect(phoneSearchDigits('24210 1234')).toBe('242101234')
      expect(phoneSearchDigits('12')).toBe('12')
      expect(phoneSearchDigits('')).toBe('')
    })
  })

  describe('customerStreet (spec 0071, AC-8)', () => {
    it('returns "street, town" from addressLine1 and city, ignoring a long formattedAddress', () => {
      expect(
        customerStreet({
          addressLine1: '  Κουμουνδούρου 20  ',
          city: '  Βόλος  ',
          formattedAddress: 'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
        }),
      ).toBe('Κουμουνδούρου 20, Βόλος')
    })

    it('returns addressLine1 alone when city is empty, null, whitespace, or omitted', () => {
      expect(
        customerStreet({
          addressLine1: 'Κουμουνδούρου 20',
          city: '',
          formattedAddress: 'Κουμουνδούρου, Βόλος, 38221, Ελλάδα',
        }),
      ).toBe('Κουμουνδούρου 20')

      expect(
        customerStreet({
          addressLine1: 'Κουμουνδούρου 20',
          city: null,
          formattedAddress: 'Κουμουνδούρου, Βόλος, 38221, Ελλάδα',
        }),
      ).toBe('Κουμουνδούρου 20')

      expect(
        customerStreet({
          addressLine1: 'Iasonos 10',
          formattedAddress: 'Iasonos 10, Volos, 38221, Greece',
        }),
      ).toBe('Iasonos 10')
    })

    it('falls back to formattedAddress only when addressLine1 is empty or whitespace', () => {
      expect(
        customerStreet({
          addressLine1: '',
          city: 'Βόλος',
          formattedAddress: '  Κουμουνδούρου, Βόλος, 38221, Ελλάδα  ',
        }),
      ).toBe('Κουμουνδούρου, Βόλος, 38221, Ελλάδα')

      expect(
        customerStreet({
          addressLine1: '   ',
          city: 'Βόλος',
          formattedAddress: null,
        }),
      ).toBe('')
    })
  })
})
