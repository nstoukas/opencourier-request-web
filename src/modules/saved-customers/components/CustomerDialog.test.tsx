import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import {
  CustomerDialog,
  CONFIRM_PIN_MESSAGE,
  MOVE_FALLBACK_FIRST,
} from './CustomerDialog'
import {
  lookUpPinForAddress,
  ADDRESS_NOT_FOUND_ON_MAP,
  geocodeCoordinatesFromAddress,
} from '../../manual-request/utils/geocode'
import { NUMBER_NOT_ON_MAP } from '../../manual-request/utils/address'
import {
  addSavedCustomer,
  updateSavedCustomer,
  listSavedCustomers,
} from '../../../api/savedCustomersApi'
import type { SavedCustomer } from '../types'
import { FLOOR_MAX, DOORBELL_MAX, VOLOS_CENTRE } from '../../manual-request/utils/orderForm'
import { createI18n } from '../../../i18n/createI18n'
import { NO_ANSWER_CODE, TOO_MANY_REQUESTS_CODE } from '../../../i18n/serverText'
import { onPartnerUnauthorized } from '../../../api/partnerSessionEvents'

const t = createI18n('en').t
const actualGeocode = jest.requireActual('../../manual-request/utils/geocode')

function okAddressSearch(results: unknown) {
  return {
    ok: true,
    status: 200,
    text: () => Promise.resolve(JSON.stringify({ error: false, result: results })),
  }
}

function errorAddressSearch(status: number, body: unknown) {
  return {
    ok: false,
    status,
    statusText: '',
    json: () => Promise.resolve(body),
  }
}

// Mock geocode utilities
jest.mock('../../manual-request/utils/geocode', () => {
  const actual = jest.requireActual('../../manual-request/utils/geocode')
  return {
    ...actual,
    lookUpPinForAddress: jest.fn(),
    geocodeCoordinatesFromAddress: jest.fn(),
  }
})

// Mock PinMapCanvas so Leaflet ESM is not imported under jsdom
jest.mock('../../manual-request/components/PinMapCanvas', () => ({
  PinMapCanvas: ({ center, onUserMove }: any) => (
    <div
      data-testid="mock-pin-map-canvas"
      data-center={JSON.stringify(center)}
      onClick={() => onUserMove({ latitude: 39.365, longitude: 22.945 })}
    >
      Canvas
    </div>
  ),
}))

jest.mock('../../../api/savedCustomersApi', () => ({
  addSavedCustomer: jest.fn(),
  updateSavedCustomer: jest.fn(),
  listSavedCustomers: jest.fn(),
}))

describe('CustomerDialog (spec 0016, AC-1, AC-3, AC-6 & review fixes)', () => {
  const onCloseMock = jest.fn()
  const onSavedMock = jest.fn()
  const onGoneMock = jest.fn()

  const existingCustomer: SavedCustomer = {
    id: 'cust-100',
    name: 'Eleni Foureira',
    phone: '+306912345678',
    notes: 'Apt 5',
    addressLine1: 'Iasonos 45',
    addressLine2: null,
    floor: '5',
    doorbell: 'Foureira',
    city: 'Volos',
    zipCode: '38221',
    latitude: 39.362,
    longitude: 22.945,
    formattedAddress: 'Iasonos 45, Volos, 38221',
    lastUsedAt: '2026-10-26T12:00:00.000Z',
    createdAt: '2026-10-20T10:00:00.000Z',
    updatedAt: '2026-10-26T12:00:00.000Z',
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('Add customer: Save is refused with "Confirm the pin on the map" until confirmed and never calls backend before', async () => {
    render(
      <CustomerDialog
        customer={null}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Kostas' } })
    fireEvent.change(screen.getByLabelText(/^Phone$/i), { target: { value: '6912345678' } })
    fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Ermou 120' } })
    fireEvent.change(screen.getByLabelText(/^City$/i), { target: { value: 'Volos' } })

    // Save attempted without map pin
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    expect(await screen.findByText(t(CONFIRM_PIN_MESSAGE))).toBeInTheDocument()
    expect(addSavedCustomer).not.toHaveBeenCalled()
    expect(geocodeCoordinatesFromAddress).not.toHaveBeenCalled()

    // Click Show on map
    ;(lookUpPinForAddress as jest.Mock).mockResolvedValue({
      point: { latitude: 39.3628, longitude: 22.9435 },
      formattedAddress: 'Ermou 120, Volos',
      message: null,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))

    // PinMap appears with confirm button
    const confirmBtn = await screen.findByRole('button', { name: 'Pin is on the entrance' })
    expect(confirmBtn).toBeInTheDocument()

    // Save still refused before clicking confirm
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))
    expect(await screen.findByText(t(CONFIRM_PIN_MESSAGE))).toBeInTheDocument()
    expect(addSavedCustomer).not.toHaveBeenCalled()

    // Confirm the pin
    fireEvent.click(confirmBtn)
    expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()

    // Now Save succeeds
    const savedCustomer: SavedCustomer = {
      ...existingCustomer,
      id: 'cust-new-1',
      name: 'Kostas',
      phone: '6912345678',
      addressLine1: 'Ermou 120',
      floor: null,
      doorbell: null,
      latitude: 39.3628,
      longitude: 22.9435,
    }
    ;(addSavedCustomer as jest.Mock).mockResolvedValue(savedCustomer)

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    await waitFor(() => {
      expect(addSavedCustomer).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Kostas',
          phone: '6912345678',
          addressLine1: 'Ermou 120',
          city: 'Volos',
          latitude: 39.3628,
          longitude: 22.9435,
          floor: null,
          doorbell: null,
        }),
      )
    })
    expect(geocodeCoordinatesFromAddress).not.toHaveBeenCalled()
    expect(onSavedMock).toHaveBeenCalledWith(savedCustomer)
  })

  it('Edit customer: unchanged customer saves without confirming and never calls Nominatim', async () => {
    ;(updateSavedCustomer as jest.Mock).mockResolvedValue({
      ...existingCustomer,
      name: 'Eleni Foureira (Updated)',
    })

    render(
      <CustomerDialog
        customer={existingCustomer}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    // Initially loads confirmed
    expect(screen.getByText('Pin confirmed')).toBeInTheDocument()

    // Edit only name
    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Eleni Foureira (Updated)' } })

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    await waitFor(() => {
      expect(updateSavedCustomer).toHaveBeenCalledWith(
        existingCustomer.id,
        expect.objectContaining({
          name: 'Eleni Foureira (Updated)',
          addressLine1: 'Iasonos 45',
          latitude: 39.362,
          longitude: 22.945,
          floor: '5',
          doorbell: 'Foureira',
        }),
      )
    })
    expect(geocodeCoordinatesFromAddress).not.toHaveBeenCalled()
    expect(onSavedMock).toHaveBeenCalledTimes(1)
  })

  it('Edit customer: changing street clears point and formattedAddress, requiring new lookup and confirm', async () => {
    render(
      <CustomerDialog
        customer={existingCustomer}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    expect(screen.getByText('Pin confirmed')).toBeInTheDocument()

    // Change street: map disappears and Show on map button reappears
    fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Kartali 5' } })

    expect(screen.queryByText('Pin confirmed')).not.toBeInTheDocument()
    const showOnMapBtn = await screen.findByRole('button', { name: 'Show on map' })
    expect(showOnMapBtn).toBeInTheDocument()

    // Attempt Save: refused
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))
    expect(await screen.findByText(t(CONFIRM_PIN_MESSAGE))).toBeInTheDocument()
    expect(updateSavedCustomer).not.toHaveBeenCalled()

    // Lookup not found path (item 8: stale address text cleared)
    ;(lookUpPinForAddress as jest.Mock).mockResolvedValue({
      point: { latitude: 39.3622, longitude: 22.9425 },
      formattedAddress: null,
      message: ADDRESS_NOT_FOUND_ON_MAP,
    })

    fireEvent.click(showOnMapBtn)

    // Map opens at fallback with ADDRESS_NOT_FOUND_ON_MAP
    expect(await screen.findByText(t(ADDRESS_NOT_FOUND_ON_MAP))).toBeInTheDocument()

    // Move map
    fireEvent.click(screen.getByTestId('mock-pin-map-canvas'))

    // Confirm
    fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
    expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()

    ;(updateSavedCustomer as jest.Mock).mockResolvedValue({ ...existingCustomer, addressLine1: 'Kartali 5' })

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    await waitFor(() => {
      expect(updateSavedCustomer).toHaveBeenCalledWith(
        existingCustomer.id,
        expect.objectContaining({
          addressLine1: 'Kartali 5',
          formattedAddress: null, // item 8: stale formattedAddress was cleared, not carried over!
        }),
      )
    })
  })

  it('item 9: an answer from Show on map that arrives after the street was edited is ignored', async () => {
    let resolveLookup: (val: any) => void
    const lookupPromise = new Promise((resolve) => {
      resolveLookup = resolve
    })
    ;(lookUpPinForAddress as jest.Mock).mockReturnValue(lookupPromise)

    render(
      <CustomerDialog
        customer={null}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'User' } })
    fireEvent.change(screen.getByLabelText(/^Phone$/i), { target: { value: '6912345678' } })
    fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Street A' } })
    fireEvent.change(screen.getByLabelText(/^City$/i), { target: { value: 'Volos' } })

    fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))

    await waitFor(() => {
      expect(lookUpPinForAddress).toHaveBeenCalled()
    })

    // While lookup is running, user edits street to 'Street B'
    fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Street B' } })

    // Lookup finishes for Street A
    act(() => {
      resolveLookup!({
        point: { latitude: 39.38, longitude: 22.98 },
        formattedAddress: 'Street A, Volos',
        message: null,
      })
    })

    await waitFor(() => {
      // PinMap should NOT have mounted for Street A's point; Show on map button stays
      expect(screen.getByRole('button', { name: 'Show on map' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Pin is on the entrance' })).not.toBeInTheDocument()
    })
  })

  it('item 10: after "Address not found", confirming is refused with MOVE_FALLBACK_FIRST until the map is moved', async () => {
    ;(lookUpPinForAddress as jest.Mock).mockResolvedValue({
      point: { latitude: 39.3622, longitude: 22.9425 },
      formattedAddress: null,
      message: ADDRESS_NOT_FOUND_ON_MAP,
    })

    render(
      <CustomerDialog
        customer={null}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Nikos' } })
    fireEvent.change(screen.getByLabelText(/^Phone$/i), { target: { value: '6912345678' } })
    fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Nowhere' } })
    fireEvent.change(screen.getByLabelText(/^City$/i), { target: { value: 'Volos' } })

    fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))

    const confirmBtn = await screen.findByRole('button', { name: 'Pin is on the entrance' })
    expect(confirmBtn).toBeInTheDocument()

    // Click confirm before moving the map
    fireEvent.click(confirmBtn)

    expect(await screen.findByText(t(MOVE_FALLBACK_FIRST))).toBeInTheDocument()
    expect(screen.queryByText('Pin confirmed')).not.toBeInTheDocument()

    // Move the map
    fireEvent.click(screen.getByTestId('mock-pin-map-canvas'))

    // Now confirm succeeds
    fireEvent.click(confirmBtn)
    expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()
    expect(screen.queryByText(t(MOVE_FALLBACK_FIRST))).not.toBeInTheDocument()
  })

  it('item 11: Floor and Name on the doorbell show LimitCounter and refuse lengths over limits', async () => {
    render(
      <CustomerDialog
        customer={existingCustomer}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    // Floor counter (limit 20, shown at 80% = 16)
    const floorInput = screen.getByLabelText(/Floor/i)
    fireEvent.change(floorInput, { target: { value: '1234567890123456' } }) // 16 chars
    expect(screen.getByText('16 / 20')).toBeInTheDocument()

    fireEvent.change(floorInput, { target: { value: '123456789012345678901' } }) // 21 chars
    const overLimitCounter = screen.getByText('21 / 20')
    expect(overLimitCounter).toBeInTheDocument()
    expect(overLimitCounter).toHaveClass('text-destructive')

    // Doorbell counter (limit 60, shown at 80% = 48)
    const doorbellInput = screen.getByLabelText(/Name on the doorbell/i)
    fireEvent.change(doorbellInput, { target: { value: 'd'.repeat(50) } })
    expect(screen.getByText('50 / 60')).toBeInTheDocument()

    // Save with over-limit fields
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    expect(await screen.findByText(`Keep this to ${FLOOR_MAX} characters`)).toBeInTheDocument()
    expect(updateSavedCustomer).not.toHaveBeenCalled()
  })

  it('shows 409 clash message when phone is taken by another saved customer', async () => {
    const error409 = Object.assign(new Error('Another saved customer has this phone'), {
      statusCode: 409,
      conflictingCustomerId: 'cust-clash-888',
    })
    ;(updateSavedCustomer as jest.Mock).mockRejectedValue(error409)

    ;(listSavedCustomers as jest.Mock).mockResolvedValue({
      items: [
        {
          id: 'cust-clash-888',
          name: 'Stefanos Tsitsipas',
          phone: '+306912345678',
        },
      ],
      total: 1,
    })

    render(
      <CustomerDialog
        customer={existingCustomer}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    expect(
      await screen.findByText(
        'Another saved customer has this phone: Stefanos Tsitsipas, +306912345678.',
      ),
    ).toBeInTheDocument()
  })

  it('shows 422 server message and keeps what was typed', async () => {
    const error422 = Object.assign(new Error('This address is outside the area the co-op serves'), {
      statusCode: 422,
    })
    ;(updateSavedCustomer as jest.Mock).mockRejectedValue(error422)

    render(
      <CustomerDialog
        customer={existingCustomer}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    expect(
      await screen.findByText('This address is outside the area the co-op serves'),
    ).toBeInTheDocument()

    expect(screen.getByLabelText(/^Name$/i)).toHaveValue('Eleni Foureira')
  })

  it('calls onGone when Edit answers 404', async () => {
    const error404 = Object.assign(new Error('Customer not found'), {
      statusCode: 404,
    })
    ;(updateSavedCustomer as jest.Mock).mockRejectedValue(error404)

    render(
      <CustomerDialog
        customer={existingCustomer}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    await waitFor(() => {
      expect(onGoneMock).toHaveBeenCalledWith('cust-100')
    })
  })

  it('spec 0065 (AC-6): shows common.tooManyRequests and keeps what was typed when save answers 429', async () => {
    const error429 = Object.assign(new Error('ThrottlerException: Too Many Requests'), {
      statusCode: 429,
      code: TOO_MANY_REQUESTS_CODE,
    })
    ;(updateSavedCustomer as jest.Mock).mockRejectedValueOnce(error429)

    render(
      <CustomerDialog
        customer={existingCustomer}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    // Edit several fields before saving so we can confirm nothing is cleared on 429.
    const nameInput = screen.getByLabelText(/^Name$/i)
    const phoneInput = screen.getByLabelText(/^Phone$/i)
    const notesInput = screen.getByLabelText(/Notes for the rider/i)
    fireEvent.change(nameInput, { target: { value: 'Eleni Updated' } })
    fireEvent.change(phoneInput, { target: { value: '+306911112222' } })
    fireEvent.change(notesInput, { target: { value: 'Ring the top bell' } })

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Too many requests. Wait a minute and try again.')
    expect(alert).not.toHaveTextContent('ThrottlerException')
    expect(alert).not.toHaveTextContent('The customer could not be saved.')

    // Form keeps what was typed and stays open.
    expect(nameInput).toHaveValue('Eleni Updated')
    expect(phoneInput).toHaveValue('+306911112222')
    expect(notesInput).toHaveValue('Ring the top bell')
    expect(onSavedMock).not.toHaveBeenCalled()
    expect(onCloseMock).not.toHaveBeenCalled()
  })

  it('spec 0065 (AC-6): non-429 save failures keep customerDialog.saveFailed and keep what was typed', async () => {
    const error500 = Object.assign(new Error('Internal server error'), {
      statusCode: 500,
    })
    ;(updateSavedCustomer as jest.Mock).mockRejectedValueOnce(error500)

    render(
      <CustomerDialog
        customer={existingCustomer}
        onClose={onCloseMock}
        onSaved={onSavedMock}
        onGone={onGoneMock}
      />,
    )

    const nameInput = screen.getByLabelText(/^Name$/i)
    fireEvent.change(nameInput, { target: { value: 'Eleni Still Here' } })
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('The customer could not be saved. Try again in a moment.')
    expect(alert).not.toHaveTextContent('Too many requests.')
    expect(nameInput).toHaveValue('Eleni Still Here')
    expect(onSavedMock).not.toHaveBeenCalled()
  })

  describe('Spec 0071: addresses keep their house number in CustomerDialog', () => {
    const originalFetch = global.fetch

    const numberlessResult = {
      place_id: 9001,
      display_name: 'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
      lat: '39.3615',
      lon: '22.9465',
      address: { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
    }

    const numberedResult = {
      place_id: 9002,
      display_name: 'Ιάσονος 18, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
      lat: '39.3601',
      lon: '22.9441',
      address: { road: 'Ιάσονος', house_number: '18', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
    }

    afterEach(() => {
      global.fetch = originalFetch
    })

    it('AC-5: editing a customer opens the search box with "street, town", not the long formattedAddress', () => {
      render(
        <CustomerDialog
          customer={{
            ...existingCustomer,
            addressLine1: 'Κουμουνδούρου 20',
            city: 'Βόλος',
            formattedAddress: 'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
          }}
          onClose={onCloseMock}
          onSaved={onSavedMock}
          onGone={onGoneMock}
        />,
      )

      expect(screen.getByPlaceholderText('Search address to auto-fill')).toHaveValue('Κουμουνδούρου 20, Βόλος')
    })

    it('AC-1, AC-2, AC-7, AC-9 & review Minor 5: kept typed number shows the line, dialog Clear keeps the pin and the line, confirm clears it, and Save sends the numbered addressLine1 and composed formattedAddress', async () => {
      global.fetch = jest.fn().mockResolvedValue(okAddressSearch([numberlessResult]))
      ;(addSavedCustomer as jest.Mock).mockResolvedValue({ ...existingCustomer, id: 'cust-71' })

      render(
        <CustomerDialog
          customer={null}
          onClose={onCloseMock}
          onSaved={onSavedMock}
          onGone={onGoneMock}
        />,
      )

      fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Μαρία' } })
      fireEvent.change(screen.getByLabelText(/^Phone$/i), { target: { value: '6912345678' } })

      const searchInput = screen.getByPlaceholderText('Search address to auto-fill')
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))
      fireEvent.click(await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ }))

      expect(screen.getByLabelText(/Street and number/i)).toHaveValue('Κουμουνδούρου 20')
      expect(searchInput).toHaveValue('Κουμουνδούρου 20, Βόλος')
      expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()

      // Review ruling (Minor 5): in the dialog (compact), Clear empties only the search box; fields, pin and line stay.
      fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
      expect(searchInput).toHaveValue('')
      expect(screen.getByLabelText(/Street and number/i)).toHaveValue('Κουμουνδούρου 20')
      expect(screen.getByTestId('mock-pin-map-canvas')).toBeInTheDocument()
      expect(screen.getByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()

      // Confirming clears the line and allows Save with the numbered street and composed formattedAddress
      fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
      expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()
      expect(screen.queryByText("The number isn't on the map. Check the pin.")).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))
      await waitFor(() => {
        expect(addSavedCustomer).toHaveBeenCalledWith(
          expect.objectContaining({
            addressLine1: 'Κουμουνδούρου 20',
            city: 'Βόλος',
            zipCode: '38221',
            formattedAddress: 'Κουμουνδούρου 20, Βόλος 38221',
            latitude: 39.3615,
            longitude: 22.9465,
          }),
        )
      })
    })

    it('AC-6: repeat pick of the same result after adding a number keeps the pin in CustomerDialog', async () => {
      global.fetch = jest.fn().mockResolvedValue(okAddressSearch([numberlessResult]))

      render(
        <CustomerDialog
          customer={null}
          onClose={onCloseMock}
          onSaved={onSavedMock}
          onGone={onGoneMock}
        />,
      )

      const searchInput = screen.getByPlaceholderText('Search address to auto-fill')
      // First pick without number
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))
      fireEvent.click(await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ }))

      expect(await screen.findByTestId('mock-pin-map-canvas')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
      expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()

      // Repeat pick with number added, same lat/lon: pin stays on screen and check-the-pin line appears
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))
      fireEvent.click(await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ }))

      expect(screen.getByTestId('mock-pin-map-canvas')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Show on map' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Pin is on the entrance' })).toBeInTheDocument()
      expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()
      expect(screen.getByLabelText(/Street and number/i)).toHaveValue('Κουμουνδούρου 20')
    })

    it('AC-2: moving the pin clears NUMBER_NOT_ON_MAP (but not ADDRESS_NOT_FOUND_ON_MAP), and a new numbered pick clears it', async () => {
      global.fetch = jest.fn().mockResolvedValue(okAddressSearch([numberlessResult]))

      render(
        <CustomerDialog
          customer={null}
          onClose={onCloseMock}
          onSaved={onSavedMock}
          onGone={onGoneMock}
        />,
      )

      const searchInput = screen.getByPlaceholderText('Search address to auto-fill')
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))
      fireEvent.click(await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ }))

      expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()

      // Moving the pin clears NUMBER_NOT_ON_MAP
      fireEvent.click(screen.getByTestId('mock-pin-map-canvas'))
      expect(screen.queryByText("The number isn't on the map. Check the pin.")).not.toBeInTheDocument()

      // Trigger line again, then pick a numbered result -> clears the line
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))
      fireEvent.click(await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ }))
      expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()

      global.fetch = jest.fn().mockResolvedValue(okAddressSearch([numberedResult]))
      fireEvent.change(searchInput, { target: { value: 'Ιάσονος 18' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))
      fireEvent.click(await screen.findByRole('button', { name: /Ιάσονος 18\s*Βόλος/ }))
      expect(screen.queryByText("The number isn't on the map. Check the pin.")).not.toBeInTheDocument()

      // Moving the pin does NOT clear ADDRESS_NOT_FOUND_ON_MAP from Show on map
      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Άγνωστη 5' } })
      ;(lookUpPinForAddress as jest.Mock).mockResolvedValueOnce({
        point: { latitude: 39.3622, longitude: 22.9425 },
        formattedAddress: null,
        message: ADDRESS_NOT_FOUND_ON_MAP,
      })
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
      expect(await screen.findByText(t(ADDRESS_NOT_FOUND_ON_MAP))).toBeInTheDocument()

      fireEvent.click(screen.getByTestId('mock-pin-map-canvas'))
      expect(screen.getByText(t(ADDRESS_NOT_FOUND_ON_MAP))).toBeInTheDocument()
    })

    it('AC-2: Show on map shows the check-the-pin line when lookUpPinForAddress returns NUMBER_NOT_ON_MAP', async () => {
      ;(lookUpPinForAddress as jest.Mock).mockResolvedValueOnce({
        point: { latitude: 39.3615, longitude: 22.9465 },
        formattedAddress: 'Κουμουνδούρου 20, Βόλος',
        message: NUMBER_NOT_ON_MAP,
      })

      render(
        <CustomerDialog
          customer={null}
          onClose={onCloseMock}
          onSaved={onSavedMock}
          onGone={onGoneMock}
        />,
      )

      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.change(screen.getByLabelText(/^City$/i), { target: { value: 'Βόλος' } })
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))

      expect(await screen.findByText("The number isn't on the map. Check the pin.")).toBeInTheDocument()
      expect(screen.getByLabelText(/Street and number/i)).toHaveValue('Κουμουνδούρου 20')
    })
  })

  describe('Spec 0073: own address service in CustomerDialog (AC-1 & AC-3)', () => {
    const originalFetch = global.fetch

    afterEach(() => {
      global.fetch = originalFetch
    })

    it('AC-1 & AC-3: search calls /api/partner-proxy/address-search with limit=10 and on 503 shows the unavailable line only (no Type it path)', async () => {
      const fetchMock = jest.fn().mockResolvedValue(
        errorAddressSearch(503, {
          error: true,
          result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
        }),
      )
      global.fetch = fetchMock

      render(
        <CustomerDialog
          customer={null}
          onClose={onCloseMock}
          onSaved={onSavedMock}
          onGone={onGoneMock}
        />,
      )

      fireEvent.change(screen.getByPlaceholderText('Search address to auto-fill'), {
        target: { value: 'Κουμουνδούρου & Ιάσονος' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(
        await screen.findByText("Search isn't answering. Type the address and place the pin."),
      ).toBeInTheDocument()
      // Saved customer dialog has no "Can't find it? Type it" path; its compact typed fields stay visible.
      expect(screen.queryByRole('button', { name: "Can't find it? Type it" })).not.toBeInTheDocument()
      expect(screen.getByLabelText(/Street and number/i)).toBeInTheDocument()

      const calledUrl = fetchMock.mock.calls[0][0] as string
      const parsed = new URL(calledUrl, 'http://localhost:3090')
      expect(parsed.pathname).toBe('/api/partner-proxy/address-search')
      expect(parsed.searchParams.get('q')).toBe('Κουμουνδούρου & Ιάσονος')
      expect(parsed.searchParams.get('limit')).toBe('10')
    })

    it('AC-1 & AC-3: Show on map calls lookUpPinForAddress with 2 args (no near), requests limit=1, opens the map at Volos centre on 503/502/timeout/400, and no map on 429 and 401 (row 283)', async () => {
      // Delegate to the real lookUpPinForAddress so the dialog exercises the full proxy fetch + failure mapping.
      ;(lookUpPinForAddress as jest.Mock).mockImplementation((...args) => actualGeocode.lookUpPinForAddress(...args))

      const abortErr = new Error('The operation was aborted')
      abortErr.name = 'AbortError'

      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce(
          errorAddressSearch(503, {
            error: true,
            result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
          }),
        )
        .mockResolvedValueOnce(
          errorAddressSearch(502, { message: 'Backend unreachable.', code: NO_ANSWER_CODE }),
        )
        .mockRejectedValueOnce(abortErr)
        .mockResolvedValueOnce(
          errorAddressSearch(400, { error: true, result: [{ message: 'q too long', statusCode: 400 }] }),
        )
        .mockResolvedValueOnce(errorAddressSearch(429, { message: 'Too Many Requests' }))
        .mockResolvedValueOnce(errorAddressSearch(401, { message: 'Unauthorized' }))
      global.fetch = fetchMock

      render(
        <CustomerDialog
          customer={null}
          onClose={onCloseMock}
          onSaved={onSavedMock}
          onGone={onGoneMock}
        />,
      )

      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.change(screen.getByLabelText(/^City$/i), { target: { value: 'Βόλος' } })

      // 503, 502, timeout, 400 all show the unavailable line and open the map at Volos centre.
      for (let i = 0; i < 4; i += 1) {
        fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(i + 1))
        expect(await screen.findByTestId('mock-pin-map-canvas')).toHaveAttribute(
          'data-center',
          JSON.stringify(VOLOS_CENTRE),
        )
        expect(screen.getByTestId('pin-map')).toHaveTextContent(
          "Search isn't answering. Type the address and place the pin.",
        )

        // The town's centre is nobody's door: refused until the map is moved.
        fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
        expect(screen.getByTestId('pin-map')).toHaveTextContent(t(MOVE_FALLBACK_FIRST))
        expect(screen.queryByText('Pin confirmed')).not.toBeInTheDocument()

        // Another street: the map goes, so the next answer is seen on its own.
        fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: `Ιάσονος ${i + 1}` } })
        expect(screen.queryByTestId('mock-pin-map-canvas')).not.toBeInTheDocument()
      }

      // Check the 2-argument call shape (no near) and limit=1 on the wire.
      expect(lookUpPinForAddress).toHaveBeenCalledWith(expect.any(Object), VOLOS_CENTRE)
      const firstUrl = new URL(fetchMock.mock.calls[0][0] as string, 'http://localhost:3090')
      expect(firstUrl.pathname).toBe('/api/partner-proxy/address-search')
      expect(firstUrl.searchParams.get('limit')).toBe('1')

      // 429 shows too many requests.
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5))
      await waitFor(() =>
        expect(screen.getByRole('alert')).toHaveTextContent('Too many requests. Wait a minute and try again.'),
      )
      expect(screen.queryByTestId('mock-pin-map-canvas')).not.toBeInTheDocument()

      // 401 shows no alert in the pin area and notifies session check.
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

    it('row 283: with the service down, a new customer is saved once the pin is moved and confirmed, and not before', async () => {
      ;(lookUpPinForAddress as jest.Mock).mockImplementation((...args) => actualGeocode.lookUpPinForAddress(...args))
      ;(addSavedCustomer as jest.Mock).mockResolvedValue({ ...existingCustomer, id: 'cust-283' })
      global.fetch = jest.fn().mockResolvedValue(
        errorAddressSearch(503, {
          error: true,
          result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
        }),
      )

      render(
        <CustomerDialog customer={null} onClose={onCloseMock} onSaved={onSavedMock} onGone={onGoneMock} />,
      )

      fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Kostas' } })
      fireEvent.change(screen.getByLabelText(/^Phone$/i), { target: { value: '6912345678' } })
      fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.change(screen.getByLabelText(/^City$/i), { target: { value: 'Βόλος' } })
      fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
      const canvas = await screen.findByTestId('mock-pin-map-canvas')

      // Unmoved: the pin is refused, and so is Save.
      fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))
      expect(await screen.findByText(t(CONFIRM_PIN_MESSAGE))).toBeInTheDocument()
      expect(addSavedCustomer).not.toHaveBeenCalled()

      // Moved and confirmed: saved with the moved point and the street as typed.
      fireEvent.click(canvas)
      fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
      expect(await screen.findByText('Pin confirmed')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }))

      await waitFor(() => expect(onSavedMock).toHaveBeenCalledTimes(1))
      expect(addSavedCustomer).toHaveBeenCalledWith(
        expect.objectContaining({ addressLine1: 'Κουμουνδούρου 20', latitude: 39.365, longitude: 22.945 }),
      )
    })
  })
})
