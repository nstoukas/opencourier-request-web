import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { CreateDeliveryForm } from './CreateDeliveryForm'
import {
  usePartnerProfileQuery,
  useCreateManualRequestQuoteMutation,
  useConfirmManualRequestDeliveryMutation,
} from '../../../api/manualRequestApi'
import { useRequestPageNavigator } from '../../../hooks/useRequestPageNavigator'
import { PartnerProfileDto } from '../types'
import { saveCustomerAfterOrder } from '../../saved-customers/utils/saveAfterOrder'
import { useSavedCustomerSearch } from '../../saved-customers/hooks/useSavedCustomerSearch'
import { createI18n } from '../../../i18n/createI18n'

// Mock PinMapCanvas so react-leaflet ESM is not imported under jsdom.
jest.mock('./PinMapCanvas', () => ({
  PinMapCanvas: ({ center, onUserMove }: any) => (
    <div
      data-testid="mock-pin-map-canvas"
      data-center={JSON.stringify(center)}
      onClick={() => onUserMove({ latitude: 39.365, longitude: 22.948 })}
    >
      Canvas
    </div>
  ),
}))

jest.mock('../../../api/manualRequestApi', () => ({
  ...jest.requireActual('../../../api/manualRequestApi'),
  usePartnerProfileQuery: jest.fn(),
  useCreateManualRequestQuoteMutation: jest.fn(),
  useConfirmManualRequestDeliveryMutation: jest.fn(),
}))

jest.mock('../../../hooks/useRequestPageNavigator', () => ({
  useRequestPageNavigator: jest.fn(),
}))

jest.mock('../../saved-customers/utils/saveAfterOrder', () => ({
  CUSTOMER_SAVE_FAILURES: ['clash', 'invalid', 'failed'],
  saveCustomerAfterOrder: jest.fn().mockResolvedValue('none'),
}))

jest.mock('../../saved-customers/hooks/useSavedCustomerSearch', () => ({
  useSavedCustomerSearch: jest.fn().mockReturnValue({ status: 'idle' }),
}))

jest.mock('../../saved-customers/hooks/useRetentionMonths', () => ({
  useRetentionMonths: jest.fn().mockReturnValue(12),
  retentionHelperText: () => 'Only your restaurant sees it.',
}))

const fixtureProfile: PartnerProfileDto = {
  name: 'Nosh',
  phoneNumber: '+302421012345',
  pickupAddress: {
    street: 'Ermou',
    houseNumber: '120',
    city: 'Volos',
    state: 'Thessaly',
    zipCode: '38221',
    countryCode: 'GR',
    latitude: 39.3628,
    longitude: 22.9435,
    formattedAddress: 'Ermou 120, Volos, Thessaly, 38221, GR',
  },
}

// Rows 384 and 385: the customer's phone must be one a phone can dial, the address the price bar shows and the order
// carries is the short one, and a search with nothing in the area says what to try.

// The map service's long text, which names every district and region up to the country.
const LONG = 'Ιάσονος, Άγιος Νικόλαος, Δημοτική Ενότητα Βόλου, Δήμος Βόλου, Περιφέρεια Θεσσαλίας, 385 00, Ελλάδα'

const result = (address: Record<string, string>, display_name = LONG) => ({
  place_id: 8101,
  display_name,
  lat: '39.3602',
  lon: '22.9442',
  address: { city: 'Δήμος Βόλου', postcode: '385 00', country_code: 'gr', ...address },
})

describe('CreateDeliveryForm: the customer phone and the short address (rows 384, 385)', () => {
  const mockCreateQuote = jest.fn()
  const mockConfirmDelivery = jest.fn()
  const originalFetch = global.fetch

  function mockAddressSearch(results: any[]) {
    global.fetch = jest.fn().mockImplementation((url: string) => {
      if (typeof url === 'string' && url.includes('partner-metadata')) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ savedCustomerRetentionMonths: 12 }) })
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        text: () => Promise.resolve(JSON.stringify({ error: false, result: results })),
      })
    })
  }

  beforeEach(() => {
    jest.resetAllMocks()
    ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({ data: fixtureProfile, isLoading: false, error: undefined })
    ;(useCreateManualRequestQuoteMutation as jest.Mock).mockReturnValue([mockCreateQuote, { isLoading: false }])
    ;(useConfirmManualRequestDeliveryMutation as jest.Mock).mockReturnValue([mockConfirmDelivery, { isLoading: false }])
    ;(useRequestPageNavigator as jest.Mock).mockReturnValue({ goToManualRequestStatus: jest.fn() })
    ;(saveCustomerAfterOrder as jest.Mock).mockResolvedValue('none')
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({ status: 'idle' })
    mockCreateQuote.mockResolvedValue({
      id: 'quote-385',
      quoteRangeFrom: 350,
      quoteRangeTo: 350,
      currency: 'EUR',
      duration: 12,
      distance: 1.5,
      distanceUnit: 'km',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      dropoffEta: null,
      createdAt: new Date().toISOString(),
    })
    mockConfirmDelivery.mockResolvedValue({ id: 'del-385', status: 'WAITING_FOR_ACCEPT' })
    mockAddressSearch([result({ road: 'Ιάσονος', house_number: '12' })])
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  async function searchAndPick(query: string, option: RegExp) {
    fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: query } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    fireEvent.click(await screen.findByRole('button', { name: option }))
  }

  function fillTheRest(phone: string) {
    // A price is only given once the restaurant said the pin is right, so only the phone can be what stops it.
    fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
    fireEvent.change(screen.getByLabelText(/Customer name/i), { target: { value: 'Νίκος' } })
    fireEvent.change(screen.getByLabelText(/Phone/i), { target: { value: phone } })
    fireEvent.click(screen.getByRole('radio', { name: 'Now' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }))
    fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '12' } })
  }

  async function priceAndSend() {
    fireEvent.click(screen.getByRole('button', { name: 'Get price' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Send order' }))
    await waitFor(() => expect(mockConfirmDelivery).toHaveBeenCalledTimes(1))
  }

  function expectShort(short: string) {
    expect(mockCreateQuote.mock.calls[0][0].dropoffAddress.formattedAddress).toBe(short)
    expect(mockConfirmDelivery.mock.calls[0][0].dropoffAddress.formattedAddress).toBe(short)
  }

  describe('the customer phone (row 384)', () => {
    it.each([
      ['words', 'call the shop'],
      ['a name after a whole number', '6912345678 Nikos'],
      ['nine digits', '691234567'],
      ['a short number', '1234567'],
      ['a plus and too few digits', '+12345'],
      ['separators only', '--- () ...'],
    ])('refuses %s with the form sentence, and nothing is sent', async (_what, phone) => {
      render(<CreateDeliveryForm />)
      await searchAndPick('Ιάσονος 12', /Ιάσονος 12/)
      fillTheRest(phone)

      fireEvent.click(screen.getByRole('button', { name: 'Get price' }))

      expect(await screen.findByText('Valid phone number required')).toBeInTheDocument()
      expect(mockCreateQuote).not.toHaveBeenCalled()
      expect(mockConfirmDelivery).not.toHaveBeenCalled()
      expect(screen.queryByRole('button', { name: 'Send order' })).not.toBeInTheDocument()
    })

    it.each([
      ['a Greek number of 10 digits', '6912345678'],
      ['+30', '+306912345678'],
      ['0030', '00306912345678'],
      ['30 with no plus', '306912345678'],
      ['a foreign number with +', '+44 20 7946 0958'],
      ['spaces and dashes', '691-234 5678'],
      ['brackets, dots and a slash', '(+30) 691.234/5678'],
    ])('takes %s and sends the order', async (_what, phone) => {
      render(<CreateDeliveryForm />)
      await searchAndPick('Ιάσονος 12', /Ιάσονος 12/)
      fillTheRest(phone)

      await priceAndSend()

      expect(screen.queryByText('Valid phone number required')).not.toBeInTheDocument()
      expect(mockConfirmDelivery.mock.calls[0][0].dropoffPhoneNumber).toBe(phone)
    })
  })

  describe('the short address after picking a result (row 385)', () => {
    it.each([
      ['a number the map has', { road: 'Ιάσονος', house_number: '12' }, 'Ιάσονος', 'Ιάσονος 12, Δήμος Βόλου 385 00'],
      ['a typed number', { road: 'Ιάσονος' }, 'Ιάσονος 14', 'Ιάσονος 14, Δήμος Βόλου 385 00'],
      ['no number', { road: 'Ιάσονος' }, 'Ιάσονος', 'Ιάσονος, Δήμος Βόλου 385 00'],
    ])('with %s: the price bar and the order carry the short one', async (_what, address, query, short) => {
      mockAddressSearch([result(address as Record<string, string>)])
      render(<CreateDeliveryForm />)
      await searchAndPick(query as string, /Ιάσονος/)
      fillTheRest('6912345678')

      await priceAndSend()

      expect(screen.getByText(`To: ${short}`)).toBeInTheDocument()
      expectShort(short as string)
    })
  })

  it('a picked saved customer stored with the long text: the price bar and the order carry the short one', async () => {
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({
      status: 'ready',
      total: 1,
      items: [
        {
          id: 'cust-385',
          name: 'Ελένη',
          phone: '+306911223344',
          notes: null,
          addressLine1: 'Ιάσονος 12',
          addressLine2: null,
          floor: null,
          doorbell: null,
          city: 'Δήμος Βόλου',
          zipCode: '385 00',
          latitude: 39.3602,
          longitude: 22.9442,
          formattedAddress: LONG,
          lastUsedAt: null,
          createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-10T10:00:00.000Z',
        },
      ],
    })
    render(<CreateDeliveryForm />)
    fireEvent.click(screen.getByText('Ελένη').closest('[role="option"]')!)
    fireEvent.click(screen.getByRole('radio', { name: 'Now' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }))
    fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '12' } })

    await priceAndSend()

    expect(screen.getByText('To: Ιάσονος 12, Δήμος Βόλου 385 00')).toBeInTheDocument()
    expectShort('Ιάσονος 12, Δήμος Βόλου 385 00')
  })

  describe('Show on map for a typed address (row 385)', () => {
    it.each([
      ['the map has the number', { road: 'Ιάσονος', house_number: '12' }, 'Ιάσονος 12'],
      ['nothing typed has a number', { road: 'Ιάσονος' }, 'Ιάσονος'],
      ['the map has no number', { road: 'Ιάσονος' }, 'Ιάσονος 14'],
    ])('when %s: the price bar and the order carry the typed address, not the long text', async (_what, address, street) => {
      mockAddressSearch([result(address as Record<string, string>)])
      render(<CreateDeliveryForm />)
      fireEvent.click(screen.getByRole('button', { name: "Can't find it? Type it" }))
      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: street } })
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
      expect(await screen.findByTestId('mock-pin-map-canvas')).toBeInTheDocument()
      fillTheRest('6912345678')

      await priceAndSend()

      // The town is the one the typed fields start with, the restaurant's own.
      const short = `${street}, Volos`
      expect(screen.getByText(`To: ${short}`)).toBeInTheDocument()
      expectShort(short)
    })
  })

  describe('a search that finds nothing in the area (row 385)', () => {
    it.each([
      ['en', 'e.g. Iasonos 12', 'Search', 'Nothing found in our area. Try the street alone, or type the address.'],
      [
        'el',
        'π.χ. Ιάσονος 12',
        'Αναζήτηση',
        'Δεν βρέθηκε κάτι στην περιοχή μας. Δοκιμάστε μόνο την οδό ή γράψτε τη διεύθυνση.',
      ],
    ] as const)('says in %s to try the street alone or type it', async (language, placeholder, search, words) => {
      mockAddressSearch([])
      render(
        <I18nextProvider i18n={createI18n(language)}>
          <CreateDeliveryForm />
        </I18nextProvider>,
      )
      fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: '28 Οκτωβρίου 10' } })
      fireEvent.click(screen.getByRole('button', { name: search }))

      expect(await screen.findByText(words)).toBeInTheDocument()
    })
  })
})
