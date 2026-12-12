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
    it('AC-1 & AC-3: calls /api/partner-proxy/address-search with limit=1 and maps 503, 502, timeout, 400, 429, and 401', async () => {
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

      for (let i = 0; i < 4; i += 1) {
        fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(i + 1))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Show on map' })).toBeEnabled())
        expect(await screen.findByRole('alert')).toHaveTextContent(
          "Search isn't answering. Type the address and place the pin.",
        )
        expect(screen.queryByTestId('mock-pin-map-canvas')).not.toBeInTheDocument()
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

      // 401 -> nothing shown in the pin area, session check notified
      const listener = jest.fn()
      const unsubscribe = onPartnerUnauthorized(listener)
      try {
        fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
        await waitFor(() => expect(listener).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
      } finally {
        unsubscribe()
      }
    })

    it('AC-3: Show on map shows the Greek unavailable line when the portal is in Greek', async () => {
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

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Η αναζήτηση δεν απαντά. Γράψτε τη διεύθυνση και βάλτε την καρφίτσα.',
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
