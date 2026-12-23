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
import { checkPartnerPickupUsable } from '../../../utils/partnerProfilePickup'
import { onPartnerUnauthorized } from '../../../api/partnerSessionEvents'
import { NO_ANSWER_CODE } from '../../../i18n/serverText'
import { createI18n } from '../../../i18n/createI18n'
import { VOLOS_CENTRE } from '../utils/orderForm'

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

// Keep manualRequestFetch real so searchAddresses, Show on map, and pickup fallback run end-to-end against fetch.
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

// Allow specific pickup-fallback tests to bypass the missing-coordinates gate while keeping mapping real.
jest.mock('../../../utils/partnerProfilePickup', () => {
  const actual = jest.requireActual('../../../utils/partnerProfilePickup')
  return {
    ...actual,
    checkPartnerPickupUsable: jest.fn((profile) => actual.checkPartnerPickupUsable(profile)),
  }
})

const actualPickupUtils = jest.requireActual('../../../utils/partnerProfilePickup')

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

const savedCustomer = {
  id: 'cust-73',
  name: 'Κώστας Παπαδόπουλος',
  phone: '+306912345678',
  notes: null,
  addressLine1: 'Ιάσονος 45',
  addressLine2: null,
  floor: null,
  doorbell: null,
  city: 'Βόλος',
  zipCode: '38221',
  latitude: 39.3612,
  longitude: 22.9448,
  formattedAddress: 'Ιάσονος 45, Βόλος 38221',
  lastUsedAt: '2026-12-10T10:00:00.000Z',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z',
}

function okEnvelope(result: unknown) {
  return {
    ok: true,
    status: 200,
    text: () => Promise.resolve(JSON.stringify({ error: false, result })),
  }
}

function errorResponse(status: number, body: unknown) {
  return {
    ok: false,
    status,
    statusText: '',
    json: () => Promise.resolve(body),
  }
}

// The address service down: what the backend answers (spec 0073, AC-2).
function serviceDown() {
  return errorResponse(503, {
    error: true,
    result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
  })
}

const UNAVAILABLE_LINE = "Search isn't answering. Type the address and place the pin."
const MOVE_FIRST_LINE = "The map shows your restaurant. Move it to the customer's entrance first."
const MOVE_FROM_CENTRE_LINE = "The map shows Volos centre. Move it to the customer's entrance first."
const PICKUP_CENTRE = JSON.stringify({ latitude: 39.3628, longitude: 22.9435 })

describe('CreateDeliveryForm — own address service via backend (spec 0073, AC-1 & AC-3)', () => {
  const mockCreateQuote = jest.fn()
  const mockConfirmDelivery = jest.fn()
  const mockNavigator = { goToManualRequestStatus: jest.fn() }
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.resetAllMocks()
    ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({
      data: fixtureProfile,
      isLoading: false,
      error: undefined,
    })
    ;(useCreateManualRequestQuoteMutation as jest.Mock).mockReturnValue([mockCreateQuote, { isLoading: false }])
    ;(useConfirmManualRequestDeliveryMutation as jest.Mock).mockReturnValue([mockConfirmDelivery, { isLoading: false }])
    ;(useRequestPageNavigator as jest.Mock).mockReturnValue(mockNavigator)
    ;(saveCustomerAfterOrder as jest.Mock).mockResolvedValue('none')
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({ status: 'idle' })
    ;(checkPartnerPickupUsable as jest.Mock).mockImplementation((profile) =>
      actualPickupUtils.checkPartnerPickupUsable(profile),
    )
    mockCreateQuote.mockResolvedValue({
      id: 'quote-73',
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
    mockConfirmDelivery.mockResolvedValue({ id: 'del-73', status: 'WAITING_FOR_ACCEPT' })
    global.fetch = jest.fn().mockResolvedValue(okEnvelope([]))
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  describe('Search box in the order form', () => {
    it('AC-1 & AC-3: 503 ADDRESS_SEARCH_UNAVAILABLE calls /api/partner-proxy/address-search with limit=10, shows the unavailable line, and opens typed fields', async () => {
      const fetchMock = jest.fn().mockResolvedValue(
        errorResponse(503, {
          error: true,
          result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
        }),
      )
      global.fetch = fetchMock

      render(<CreateDeliveryForm />)

      expect(screen.queryByLabelText(/Street and number/i)).not.toBeInTheDocument()

      fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), {
        target: { value: 'Κουμουνδούρου & Ιάσονος 20' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(
        await screen.findByText("Search isn't answering. Type the address and place the pin."),
      ).toBeInTheDocument()
      expect(screen.getByLabelText(/Street and number/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/Town/i)).toHaveValue('Volos')

      const searchCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/address-search'))
      expect(searchCall).toBeDefined()
      const parsed = new URL(searchCall![0] as string, 'http://localhost:3090')
      expect(parsed.pathname).toBe('/api/partner-proxy/address-search')
      expect(parsed.searchParams.get('q')).toBe('Κουμουνδούρου & Ιάσονος 20')
      expect(parsed.searchParams.get('limit')).toBe('10')
    })
  })

  describe('Show on map in the order form', () => {
    it('AC-1 & AC-3: calls /api/partner-proxy/address-search with limit=1 and opens the map at the restaurant on 503, 502, timeout and 400, and no map on 429 and 401 (row 283)', async () => {
      const abortErr = new Error('The operation was aborted')
      abortErr.name = 'AbortError'

      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(
          errorResponse(503, {
            error: true,
            result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
          }),
        )
        .mockResolvedValueOnce(errorResponse(502, { message: 'Backend unreachable.', code: NO_ANSWER_CODE }))
        .mockRejectedValueOnce(abortErr)
        .mockResolvedValueOnce(errorResponse(400, { error: true, result: [{ message: 'q too long', statusCode: 400 }] }))
        .mockResolvedValueOnce(errorResponse(429, { message: 'Too Many Requests' }))
        .mockResolvedValueOnce(errorResponse(401, { message: 'Unauthorized' }))
      global.fetch = fetchMock

      render(<CreateDeliveryForm />)

      fireEvent.click(screen.getByRole('button', { name: "Can't find it? Type it" }))
      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Κουμουνδούρου & 20' } })

      // No answer, in each of its four shapes: the map opens at the restaurant, with the line.
      for (let i = 0; i < 4; i += 1) {
        fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(i + 1))
        expect(await screen.findByTestId('mock-pin-map-canvas')).toHaveAttribute('data-center', PICKUP_CENTRE)
        expect(screen.getByTestId('pin-map')).toHaveTextContent(UNAVAILABLE_LINE)

        // That point is the restaurant's own door: it can't be confirmed before the map is moved.
        fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
        expect(screen.getByTestId('pin-map')).toHaveTextContent(MOVE_FIRST_LINE)
        expect(screen.queryByText('Pin confirmed')).not.toBeInTheDocument()

        // Another street: the map goes, and the line with it, so the next answer is seen on its own.
        fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: `Ιάσονος ${i + 1}` } })
        expect(screen.queryByTestId('mock-pin-map-canvas')).not.toBeInTheDocument()
        expect(screen.queryByText(UNAVAILABLE_LINE)).not.toBeInTheDocument()
      }

      // Verify proxy route, encoded query, and limit=1 (never an outside host).
      const firstUrl = fetchMock.mock.calls[0][0] as string
      expect(firstUrl.startsWith('/api/partner-proxy/address-search?')).toBe(true)
      const parsed = new URL(firstUrl, 'http://localhost:3090')
      expect(parsed.pathname).toBe('/api/partner-proxy/address-search')
      expect(parsed.searchParams.get('q')).toContain('Κουμουνδούρου & 20')
      expect(parsed.searchParams.get('limit')).toBe('1')

      // 429 -> too many requests
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5))
      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent('Too many requests. Wait a minute and try again.'),
      )
      expect(screen.queryByTestId('mock-pin-map-canvas')).not.toBeInTheDocument()

      // 401 -> nothing shown in the pin area, session check notified
      const listener = jest.fn()
      const unsubscribe = onPartnerUnauthorized(listener)
      try {
        fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
        await waitFor(() => expect(listener).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
        // The lookup has ended (the button is back), and still no map.
        await waitFor(() => expect(screen.getByRole('button', { name: 'Show on map' })).toBeEnabled())
        expect(screen.queryByTestId('mock-pin-map-canvas')).not.toBeInTheDocument()
      } finally {
        unsubscribe()
      }
    })

    it('row 283: with the service down, a typed address is priced once the pin is moved and confirmed, and not before', async () => {
      const fetchMock = jest.fn().mockResolvedValue(serviceDown())
      global.fetch = fetchMock

      render(<CreateDeliveryForm />)

      fireEvent.change(screen.getByLabelText(/Customer name/i), { target: { value: 'Kostas' } })
      fireEvent.change(screen.getByLabelText(/Phone/i), { target: { value: '6912345678' } })
      fireEvent.click(screen.getByRole('button', { name: "Can't find it? Type it" }))
      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('radio', { name: 'Now' }))
      fireEvent.click(screen.getByRole('radio', { name: 'Small' }))
      fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '15' } })
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
      const canvas = await screen.findByTestId('mock-pin-map-canvas')

      // The unmoved pin is refused, and no price is asked for on it.
      fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
      expect(screen.getByTestId('pin-map')).toHaveTextContent(MOVE_FIRST_LINE)
      fireEvent.click(screen.getByRole('button', { name: 'Get price' }))
      expect(await screen.findByText('Confirm the pin on the map')).toBeInTheDocument()
      expect(mockCreateQuote).not.toHaveBeenCalled()

      // Moved to the customer's entrance: it can be confirmed, and the price is for that point.
      fireEvent.click(canvas)
      fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
      expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Get price' }))

      expect(await screen.findByRole('button', { name: 'Send order' })).toBeInTheDocument()
      expect(mockCreateQuote).toHaveBeenCalledTimes(1)
      const quoteInput = mockCreateQuote.mock.calls[0][0]
      expect(quoteInput).toMatchObject({ dropoffLatitude: 39.365, dropoffLongitude: 22.948 })
      expect(quoteInput.dropoffAddress.streetAddress[0]).toBe('Κουμουνδούρου 20')
      // The one lookup was Show on map's: pricing needs nothing more from the service.
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('row 283: with the service down and no pickup point, the map opens at Volos centre', async () => {
      ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({
        data: {
          ...fixtureProfile,
          pickupAddress: { ...fixtureProfile.pickupAddress!, latitude: 0, longitude: 0 },
        },
        isLoading: false,
        error: undefined,
      })
      global.fetch = jest.fn().mockResolvedValue(serviceDown())

      render(<CreateDeliveryForm />)

      fireEvent.click(screen.getByRole('button', { name: "Can't find it? Type it" }))
      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.change(screen.getByLabelText(/Town/i), { target: { value: 'Βόλος' } })
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))

      expect(await screen.findByTestId('mock-pin-map-canvas')).toHaveAttribute(
        'data-center',
        JSON.stringify(VOLOS_CENTRE),
      )
      expect(screen.getByTestId('pin-map')).toHaveTextContent(UNAVAILABLE_LINE)
      fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
      expect(screen.queryByText('Pin confirmed')).not.toBeInTheDocument()
      // The refusal names what the map shows: the town's centre, not a restaurant it has no point for.
      expect(screen.getByTestId('pin-map')).toHaveTextContent(MOVE_FROM_CENTRE_LINE)
      expect(screen.queryByText(MOVE_FIRST_LINE)).not.toBeInTheDocument()
    })

    it('row 283: the refusal at Volos centre names the centre in Greek too', async () => {
      ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({
        data: { ...fixtureProfile, pickupAddress: { ...fixtureProfile.pickupAddress!, latitude: 0, longitude: 0 } },
        isLoading: false,
        error: undefined,
      })
      global.fetch = jest.fn().mockResolvedValue(serviceDown())
      const elI18n = createI18n('el')
      render(
        <I18nextProvider i18n={elI18n}>
          <CreateDeliveryForm />
        </I18nextProvider>,
      )

      fireEvent.click(screen.getByRole('button', { name: elI18n.t('address.typeIt') }))
      fireEvent.change(screen.getByLabelText(/Οδός και αριθμός/i), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Εμφάνιση στον χάρτη' }))
      await screen.findByTestId('mock-pin-map-canvas')
      fireEvent.click(screen.getByRole('button', { name: elI18n.t('pin.confirm') }))

      expect(screen.getByTestId('pin-map')).toHaveTextContent(
        'Ο χάρτης δείχνει το κέντρο του Βόλου. Μετακινήστε τον πρώτα στην είσοδο του πελάτη.',
      )
    })

    it('row 283: after a failed search, Show on map says the outage line once, above the map', async () => {
      global.fetch = jest.fn().mockResolvedValue(serviceDown())

      render(<CreateDeliveryForm />)

      // The failed search says the line under its own box and opens the typed fields.
      const box = screen.getByRole('textbox', { name: 'Address' })
      fireEvent.change(box, { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))
      expect(await screen.findByText(UNAVAILABLE_LINE)).toBeInTheDocument()

      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
      await screen.findByTestId('mock-pin-map-canvas')

      expect(screen.getAllByText(UNAVAILABLE_LINE)).toHaveLength(1)
      expect(screen.getByTestId('pin-map')).toHaveTextContent(UNAVAILABLE_LINE)
    })

    it('row 283: a found address after a failed lookup can be confirmed without moving the map', async () => {
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce(serviceDown())
        .mockResolvedValueOnce(
          okEnvelope([
            {
              place_id: 7,
              lat: '39.3612',
              lon: '22.9448',
              display_name: 'Ιάσονος 45, Βόλος',
              address: { road: 'Ιάσονος', house_number: '45', city: 'Βόλος' },
            },
          ]),
        )

      render(<CreateDeliveryForm />)

      fireEvent.click(screen.getByRole('button', { name: "Can't find it? Type it" }))
      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
      await screen.findByTestId('mock-pin-map-canvas')

      // The service is back for the next address.
      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Ιάσονος 45' } })
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
      expect(await screen.findByTestId('mock-pin-map-canvas')).toHaveAttribute(
        'data-center',
        JSON.stringify({ latitude: 39.3612, longitude: 22.9448 }),
      )
      expect(screen.queryByText(UNAVAILABLE_LINE)).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
      expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()
    })

    it('AC-3: Show on map shows the Greek unavailable line, with the map, when the portal is in Greek', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        errorResponse(503, {
          error: true,
          result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
        }),
      )

      const elI18n = createI18n('el')
      render(
        <I18nextProvider i18n={elI18n}>
          <CreateDeliveryForm />
        </I18nextProvider>,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Δεν τη βρίσκετε; Πληκτρολογήστε την' }))
      fireEvent.change(screen.getByLabelText(/Οδός και αριθμός/i), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Εμφάνιση στον χάρτη' }))

      expect(await screen.findByTestId('pin-map')).toHaveTextContent(
        'Η αναζήτηση δεν απαντά. Γράψτε τη διεύθυνση και βάλτε την πινέζα.',
      )
      expect(await screen.findByTestId('mock-pin-map-canvas')).toHaveAttribute('data-center', PICKUP_CENTRE)
      // The refusal of the unmoved pin is in Greek too.
      fireEvent.click(screen.getByRole('button', { name: elI18n.t('pin.confirm') }))
      expect(screen.getByTestId('pin-map')).toHaveTextContent(
        'Ο χάρτης δείχνει το κατάστημά σας. Μετακινήστε τον πρώτα στην είσοδο του πελάτη.',
      )
    })
  })

  describe('Pickup fallback at Get price', () => {
    function setupOrderReadyWithUnlocatedPickup(pickupAddressOverride?: Partial<NonNullable<PartnerProfileDto['pickupAddress']>>) {
      const profileWithoutCoords: PartnerProfileDto = {
        ...fixtureProfile,
        pickupAddress: {
          ...fixtureProfile.pickupAddress!,
          street: 'Ερμού & Ιάσονος',
          houseNumber: '120',
          city: 'Βόλος',
          latitude: 0,
          longitude: 0,
          ...pickupAddressOverride,
        },
      }
      ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({
        data: profileWithoutCoords,
        isLoading: false,
        error: undefined,
      })
      ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({
        status: 'ready',
        items: [savedCustomer],
        total: 1,
      })
      // Let Get price reach its pickup fallback branch even though pickup coordinates are (0, 0).
      ;(checkPartnerPickupUsable as jest.Mock).mockReturnValue({ usable: true, reason: null })
    }

    function fillOrderWithSavedCustomer() {
      fireEvent.click(screen.getByText('Κώστας Παπαδόπουλος').closest('[role="option"]')!)
      fireEvent.click(screen.getByRole('radio', { name: 'Now' }))
      fireEvent.click(screen.getByRole('radio', { name: 'Small' }))
      fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '15' } })
    }

    it('AC-1: pickup fallback requests /api/partner-proxy/address-search with encoded q and limit=1, then prices with the resolved coordinates', async () => {
      setupOrderReadyWithUnlocatedPickup()
      const fetchMock = jest.fn().mockResolvedValue(
        okEnvelope([
          {
            place_id: 501,
            lat: '39.3628',
            lon: '22.9435',
            display_name: 'Ερμού 120, Βόλος, 38221, Ελλάδα',
            address: { road: 'Ερμού', house_number: '120', city: 'Βόλος' },
          },
        ]),
      )
      global.fetch = fetchMock

      render(<CreateDeliveryForm />)
      fillOrderWithSavedCustomer()
      fireEvent.click(screen.getByRole('button', { name: 'Get price' }))

      expect(await screen.findByRole('button', { name: 'Send order' })).toBeInTheDocument()
      expect(mockCreateQuote).toHaveBeenCalledWith(
        expect.objectContaining({
          pickupLatitude: 39.3628,
          pickupLongitude: 22.9435,
        }),
      )

      const lookupCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/address-search'))
      expect(lookupCall).toBeDefined()
      const parsed = new URL(lookupCall![0] as string, 'http://localhost:3090')
      expect(parsed.pathname).toBe('/api/partner-proxy/address-search')
      expect(parsed.searchParams.get('q')).toContain('Ερμού & Ιάσονος 120')
      expect(parsed.searchParams.get('limit')).toBe('1')
    })

    it('AC-1: pickup fallback shows form.addressNotFound when address-search returns an empty list', async () => {
      setupOrderReadyWithUnlocatedPickup()
      const fetchMock = jest.fn().mockResolvedValue(okEnvelope([]))
      global.fetch = fetchMock

      render(<CreateDeliveryForm />)
      fillOrderWithSavedCustomer()
      fireEvent.click(screen.getByRole('button', { name: 'Get price' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This address was not found on the map. Search for it and pick a result.',
      )
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(mockCreateQuote).not.toHaveBeenCalled()
    })

    it('AC-3: pickup fallback keeps its wording — NO_ANSWER gives pin.lookupFailed, 503/timeout/400 give pin.lookupTimedOut, 429 and 401 their own sentences', async () => {
      setupOrderReadyWithUnlocatedPickup()
      const abortErr = new Error('The operation was aborted')
      abortErr.name = 'AbortError'

      const fetchMock = jest
        .fn()
        // 1. Proxy 502 NO_ANSWER -> pin.lookupFailed
        .mockResolvedValueOnce(errorResponse(502, { message: 'Backend unreachable.', code: NO_ANSWER_CODE }))
        // 2. Network error (gets NO_ANSWER) -> pin.lookupFailed
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        // 3. 503 ADDRESS_SEARCH_UNAVAILABLE -> pin.lookupTimedOut
        .mockResolvedValueOnce(
          errorResponse(503, {
            error: true,
            result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
          }),
        )
        // 4. Request helper timeout (AbortError -> REQUEST_TIMEOUT) -> pin.lookupTimedOut
        .mockRejectedValueOnce(abortErr)
        // 5. 400 -> pin.lookupTimedOut
        .mockResolvedValueOnce(errorResponse(400, { error: true, result: [{ message: 'q too long', statusCode: 400 }] }))
        // 6. 429 -> common.tooManyRequests
        .mockResolvedValueOnce(errorResponse(429, { message: 'Too Many Requests' }))
        // 7. 401 -> form.sessionExpired
        .mockResolvedValueOnce(errorResponse(401, { message: 'Unauthorized' }))
      global.fetch = fetchMock

      render(<CreateDeliveryForm />)
      fillOrderWithSavedCustomer()

      const expectedMessages = [
        'The address lookup failed. Check your connection and try again.',
        'The address lookup failed. Check your connection and try again.',
        'The address lookup did not answer. Try again, or search the address and pick a result.',
        'The address lookup did not answer. Try again, or search the address and pick a result.',
        'The address lookup did not answer. Try again, or search the address and pick a result.',
        'Too many requests. Wait a minute and try again.',
        'Your session has expired or is not valid. Please sign in again.',
      ]

      for (let i = 0; i < expectedMessages.length; i += 1) {
        fireEvent.click(screen.getByRole('button', { name: 'Get price' }))
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(i + 1))
        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(expectedMessages[i]))
      }

      expect(mockCreateQuote).not.toHaveBeenCalled()
    })

    it('AC-3: with valid pickup coordinates and a confirmed pin, Get price and Send order never call address-search', async () => {
      ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({
        status: 'ready',
        items: [savedCustomer],
        total: 1,
      })
      const fetchMock = jest.fn()
      global.fetch = fetchMock

      render(<CreateDeliveryForm />)
      fillOrderWithSavedCustomer()

      fireEvent.click(screen.getByRole('button', { name: 'Get price' }))
      const sendBtn = await screen.findByRole('button', { name: 'Send order' })
      fireEvent.click(sendBtn)

      await waitFor(() => expect(mockConfirmDelivery).toHaveBeenCalledTimes(1))
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })
})

// Spec 0096 (AC-26): the postal code has no box in the order form either. Checked on what pricing sends.
describe('CreateDeliveryForm: the postal code (spec 0096, AC-26)', () => {
  const mockCreateQuote = jest.fn()
  const originalFetch = global.fetch
  const resultWith = (postcode: string) => ({
    place_id: 1,
    lat: '39.3601',
    lon: '22.9412',
    display_name: `Ermou 7, Volos, ${postcode}, Greece`,
    address: { road: 'Ermou', house_number: '7', city: 'Volos', postcode, country_code: 'gr' },
  })

  beforeEach(() => {
    jest.resetAllMocks()
    ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({ data: fixtureProfile, isLoading: false })
    ;(useCreateManualRequestQuoteMutation as jest.Mock).mockReturnValue([mockCreateQuote, { isLoading: false }])
    ;(useConfirmManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({ status: 'idle' })
    ;(checkPartnerPickupUsable as jest.Mock).mockImplementation((profile) =>
      actualPickupUtils.checkPartnerPickupUsable(profile),
    )
    mockCreateQuote.mockResolvedValue({
      id: 'quote-96',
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
    global.fetch = jest.fn().mockResolvedValue(okEnvelope([resultWith('38333')]))
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  async function pickResult() {
    // The search box comes first: the typed Street field, once open, has the same example in it.
    fireEvent.change(screen.getAllByPlaceholderText('e.g. Iasonos 12')[0]!, { target: { value: 'Ermou 7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    fireEvent.click(await screen.findByRole('button', { name: /Ermou 7/ }))
  }

  async function startOrder() {
    render(<CreateDeliveryForm />)
    fireEvent.change(screen.getByLabelText(/Customer name/i), { target: { value: 'Kostas' } })
    fireEvent.change(screen.getByLabelText(/Phone/i), { target: { value: '6912345678' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Now' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }))
    fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '15' } })
    await pickResult()
  }

  const retype = (label: RegExp, value: string) => {
    const openTyping = screen.queryByRole('button', { name: "Can't find it? Type it" })
    if (openTyping) fireEvent.click(openTyping)
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }

  async function movePinAndConfirm() {
    fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
    fireEvent.click(await screen.findByTestId('mock-pin-map-canvas'))
    fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
  }

  async function priced() {
    const confirm = screen.queryByRole('button', { name: 'Pin is on the entrance' })
    if (confirm) fireEvent.click(confirm)
    fireEvent.click(screen.getByRole('button', { name: 'Get price' }))
    await waitFor(() => expect(mockCreateQuote).toHaveBeenCalled())
    return mockCreateQuote.mock.calls[0][0].dropoffAddress
  }

  it('a search result sets it', async () => {
    await startOrder()

    expect(await priced()).toMatchObject({ zipCode: '38333' })
  })

  it('opening the typed fields, and focus and blur on them, keep it', async () => {
    await startOrder()
    fireEvent.click(screen.getByRole('button', { name: "Can't find it? Type it" }))
    for (const label of [/Street and number/i, /Town/i]) {
      fireEvent.focus(screen.getByLabelText(label))
      fireEvent.blur(screen.getByLabelText(label))
    }

    expect(await priced()).toMatchObject({ zipCode: '38333' })
  })

  it.each([
    ['street', /Street and number/i, 'Iasonos 80'],
    ['town', /Town/i, 'Nea Ionia'],
  ])('a retyped %s clears it', async (_what, label, value) => {
    await startOrder()
    retype(label, value)
    await movePinAndConfirm()

    expect(await priced()).toMatchObject({ zipCode: '' })
  })

  it('another search result after a retyped street sets it again', async () => {
    await startOrder()
    retype(/Street and number/i, 'Iasonos 80')
    await pickResult()

    expect(await priced()).toMatchObject({ zipCode: '38333' })
  })
})
