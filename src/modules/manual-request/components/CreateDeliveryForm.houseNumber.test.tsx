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
import { ADDRESS_NOT_FOUND_ON_MAP } from '../utils/geocode'
import { createI18n } from '../../../i18n/createI18n'

const t = createI18n('en').t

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

const numberlessVolosResult = {
  place_id: 7101,
  display_name: 'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
  lat: '39.3615',
  lon: '22.9465',
  address: { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
}

const numberedVolosResult = {
  place_id: 7102,
  display_name: 'Ιάσονος 18, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
  lat: '39.3602',
  lon: '22.9442',
  address: { road: 'Ιάσονος', house_number: '18', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
}

const savedCustomerWithNumber = {
  id: 'cust-71',
  name: 'Ελένη Παπαδοπούλου',
  phone: '+306911223344',
  notes: null,
  addressLine1: 'Κουμουνδούρου 20',
  addressLine2: null,
  floor: '2',
  doorbell: 'Παπαδοπούλου',
  city: 'Βόλος',
  zipCode: '38221',
  latitude: 39.3618,
  longitude: 22.9469,
  formattedAddress: 'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
  lastUsedAt: '2026-12-10T10:00:00.000Z',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z',
}

describe('CreateDeliveryForm — addresses keep their house number (spec 0071)', () => {
  const mockCreateQuote = jest.fn()
  const mockConfirmDelivery = jest.fn()
  const mockNavigator = { goToManualRequestStatus: jest.fn() }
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

  async function searchAndPickNumberless(queryText = 'Κουμουνδούρου 20') {
    mockAddressSearch([numberlessVolosResult])
    const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
    fireEvent.change(searchInput, { target: { value: queryText } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    const option = await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ })
    fireEvent.click(option)
    return searchInput
  }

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
    mockCreateQuote.mockResolvedValue({
      id: 'quote-71',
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
    mockConfirmDelivery.mockResolvedValue({ id: 'del-71', status: 'WAITING_FOR_ACCEPT' })
    mockAddressSearch([numberlessVolosResult])
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('AC-1, AC-2, AC-5, AC-7, AC-9: keeping a typed number shows the check-the-pin line, clears on confirm, and sends the numbered street and pin in quote, order, and saved customer', async () => {
    render(<CreateDeliveryForm />)

    fireEvent.change(screen.getByLabelText(/Customer name/i), { target: { value: 'Νίκος' } })
    fireEvent.change(screen.getByLabelText(/Phone/i), { target: { value: '6912345678' } })

    const searchInput = await searchAndPickNumberless('Κουμουνδούρου 20')

    // AC-5: search box reads "street number, town"
    expect(searchInput).toHaveValue('Κουμουνδούρου 20, Βόλος')
    // AC-2: check-the-pin line is shown and pin starts at result's point
    expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()
    expect(screen.getByTestId('mock-pin-map-canvas')).toHaveAttribute(
      'data-center',
      JSON.stringify({ latitude: 39.3615, longitude: 22.9465 }),
    )

    // AC-2: confirming the pin clears the line
    fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
    expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()
    expect(screen.queryByText("The number isn't on the map. Check the pin.")).not.toBeInTheDocument()

    // Complete order and send
    fireEvent.click(screen.getByRole('radio', { name: 'Now' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }))
    fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '12' } })

    fireEvent.click(screen.getByRole('button', { name: 'Get price' }))
    const sendBtn = await screen.findByRole('button', { name: 'Send order' })
    fireEvent.click(sendBtn)

    await waitFor(() => expect(mockConfirmDelivery).toHaveBeenCalledTimes(1))

    // AC-9 & AC-7: quote, delivery, and saved customer all carry the numbered street, composed formattedAddress, and pin
    const quoteArg = mockCreateQuote.mock.calls[0][0]
    expect(quoteArg.dropoffAddress.streetAddress).toEqual(['Κουμουνδούρου 20'])
    expect(quoteArg.dropoffAddress.houseNumber).toBe('')
    expect(quoteArg.dropoffAddress.formattedAddress).toBe('Κουμουνδούρου 20, Βόλος 38221')
    expect(quoteArg.dropoffLatitude).toBe(39.3615)
    expect(quoteArg.dropoffLongitude).toBe(22.9465)

    const deliveryArg = mockConfirmDelivery.mock.calls[0][0]
    expect(deliveryArg.dropoffAddress.streetAddress).toEqual(['Κουμουνδούρου 20'])
    expect(deliveryArg.dropoffAddress.houseNumber).toBe('')
    expect(deliveryArg.dropoffAddress.formattedAddress).toBe('Κουμουνδούρου 20, Βόλος 38221')
    expect(deliveryArg.dropoffLatitude).toBe(39.3615)
    expect(deliveryArg.dropoffLongitude).toBe(22.9465)

    const savedFields = (saveCustomerAfterOrder as jest.Mock).mock.calls[0][0].fields
    expect(savedFields.addressLine1).toBe('Κουμουνδούρου 20')
    expect(savedFields.formattedAddress).toBe('Κουμουνδούρου 20, Βόλος 38221')
    expect(savedFields.latitude).toBe(39.3615)
    expect(savedFields.longitude).toBe(22.9465)
  })

  it('AC-2: shows the Greek check-the-pin sentence when the portal is in Greek', async () => {
    const elI18n = createI18n('el')
    render(
      <I18nextProvider i18n={elI18n}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    fireEvent.change(screen.getByPlaceholderText('π.χ. Ιάσονος 12'), { target: { value: 'Κουμουνδούρου 20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Αναζήτηση' }))
    const option = await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ })
    fireEvent.click(option)

    expect(
      await screen.findByText('Ο αριθμός δεν υπάρχει στον χάρτη. Ελέγξτε την πινέζα.'),
    ).toBeInTheDocument()
  })

  it('AC-6: picking the same result again after adding a house number keeps the pin instead of wiping it', async () => {
    render(<CreateDeliveryForm />)

    // First pick: street without house number
    const searchInput = await searchAndPickNumberless('Κουμουνδούρου')
    expect(await screen.findByTestId('mock-pin-map-canvas')).toBeInTheDocument()
    expect(screen.queryByText("The number isn't on the map. Check the pin.")).not.toBeInTheDocument()

    // Confirm the pin first so we also check confirmation is reset after adding a number
    fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
    expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()

    // Now restaurant appends " 20" and searches/picks the EXACT same result (same lat/lon!)
    fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    const repeatOption = await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ })
    fireEvent.click(repeatOption)

    // Pin MUST stay on screen at the same point (not zeroed back to "Show on map"), unconfirmed, with the AC-2 line
    expect(screen.getByTestId('mock-pin-map-canvas')).toBeInTheDocument()
    expect(screen.getByTestId('mock-pin-map-canvas')).toHaveAttribute(
      'data-center',
      JSON.stringify({ latitude: 39.3615, longitude: 22.9465 }),
    )
    expect(screen.queryByRole('button', { name: 'Show on map' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pin is on the entrance' })).toBeInTheDocument()
    expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()
    expect(searchInput).toHaveValue('Κουμουνδούρου 20, Βόλος')
  })

  it('AC-2: moving the pin clears NUMBER_NOT_ON_MAP, but moving does NOT clear ADDRESS_NOT_FOUND_ON_MAP', async () => {
    render(<CreateDeliveryForm />)

    await searchAndPickNumberless('Κουμουνδούρου 20')
    expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()

    // Dragging/moving the map clears the check-the-pin line
    fireEvent.click(screen.getByTestId('mock-pin-map-canvas'))
    expect(screen.queryByText("The number isn't on the map. Check the pin.")).not.toBeInTheDocument()

    // Now check the not-found message via the Type it path: moving the map must NOT erase ADDRESS_NOT_FOUND_ON_MAP
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    mockAddressSearch([])
    fireEvent.click(screen.getByRole('button', { name: "Can't find it? Type it" }))
    fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Άγνωστη Οδός 9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))

    expect(await screen.findByText(t(ADDRESS_NOT_FOUND_ON_MAP))).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('mock-pin-map-canvas'))
    expect(screen.getByText(t(ADDRESS_NOT_FOUND_ON_MAP))).toBeInTheDocument()
  })

  it('AC-2: the check-the-pin line clears on a new pick with its own number, and on Clear in the order form', async () => {
    render(<CreateDeliveryForm />)

    const searchInput = await searchAndPickNumberless('Κουμουνδούρου 20')
    expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()

    // New pick that has its own house_number clears the line
    mockAddressSearch([numberedVolosResult])
    fireEvent.change(searchInput, { target: { value: 'Ιάσονος 18' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    fireEvent.click(await screen.findByRole('button', { name: /Ιάσονος 18\s*Βόλος/ }))

    expect(screen.queryByText("The number isn't on the map. Check the pin.")).not.toBeInTheDocument()

    // Pick a numberless result again, then press Clear in the order form -> point and line both clear
    await searchAndPickNumberless('Κουμουνδούρου 20')
    expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(screen.queryByText("The number isn't on the map. Check the pin.")).not.toBeInTheDocument()
    expect(screen.queryByTestId('mock-pin-map-canvas')).not.toBeInTheDocument()
  })

  it('AC-2, AC-5, AC-9: picking a saved customer clears the line, carries its numbered street and pin in the order, and shows "street, town" in the search box after Change', async () => {
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({
      status: 'ready',
      items: [savedCustomerWithNumber],
      total: 1,
    })

    render(<CreateDeliveryForm />)

    // First trigger the check-the-pin line via search
    await searchAndPickNumberless('Κουμουνδούρου 20')
    expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()

    // Pick the saved customer
    const customerOption = screen.getByText('Ελένη Παπαδοπούλου').closest('[role="option"]')!
    fireEvent.click(customerOption)

    // AC-8 on PickedCustomerCard: shows "Κουμουνδούρου 20, Βόλος", not the long formattedAddress
    expect(screen.getByText('Κουμουνδούρου 20, Βόλος')).toBeInTheDocument()

    // Open Edit so AddressSection and PinMap are rendered: proves handlePickCustomer actually cleared pinMessage
    // and populated the search box with "street, town" (AC-2, AC-5).
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.queryByText("The number isn't on the map. Check the pin.")).not.toBeInTheDocument()
    expect(screen.getByText('Pin confirmed')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('e.g. Iasonos 12')).toHaveValue('Κουμουνδούρου 20, Βόλος')

    // Send the order from the picked customer (AC-9)
    fireEvent.click(screen.getByRole('radio', { name: 'Now' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }))
    fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Get price' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Send order' }))

    await waitFor(() => expect(mockConfirmDelivery).toHaveBeenCalledTimes(1))
    const deliveryArg = mockConfirmDelivery.mock.calls[0][0]
    expect(deliveryArg.dropoffAddress.streetAddress).toEqual(['Κουμουνδούρου 20'])
    expect(deliveryArg.dropoffLatitude).toBe(39.3618)
    expect(deliveryArg.dropoffLongitude).toBe(22.9469)

    // Clicking Change unlinks the customer and keeps "Κουμουνδούρου 20, Βόλος" in the search box (AC-5)
    fireEvent.click(screen.getByRole('button', { name: 'Another customer' }))
    expect(screen.getByPlaceholderText('e.g. Iasonos 12')).toHaveValue('Κουμουνδούρου 20, Βόλος')
  })

  it('AC-2: "Type it" + Show on map keeps the typed house number and shows the check-the-pin line when the map result has no number', async () => {
    mockAddressSearch([numberlessVolosResult])
    render(<CreateDeliveryForm />)

    fireEvent.click(screen.getByRole('button', { name: "Can't find it? Type it" }))
    fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Κουμουνδούρου 20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))

    expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()
    expect(screen.getByLabelText(/Street and number/i)).toHaveValue('Κουμουνδούρου 20')
    expect(screen.getByTestId('mock-pin-map-canvas')).toHaveAttribute(
      'data-center',
      JSON.stringify({ latitude: 39.3615, longitude: 22.9465 }),
    )
  })
})
