import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CreateDeliveryForm } from './CreateDeliveryForm'

// Operator ruling run9.61 (13 Dec, row 250): "Losing the number should never happen, better to show it twice."
// The restaurant's pickup street comes from its profile through `mapPartnerProfileToPickupValues` and is SENT on
// every quote and order. A restaurant on "Πάροδος 3" at number 3 must send "Πάροδος 3 3". This test runs the real
// form, the real API hooks and `manualRequestFetch`; only `fetch` is mocked (plus the map canvas, which JSDOM cannot
// load, and the router), so it reads the bodies that would leave the browser.

jest.mock('./PinMapCanvas', () => ({
  PinMapCanvas: () => <div data-testid="mock-pin-map-canvas" />,
}))

const mockPush = jest.fn()
jest.mock('next/router', () => ({ useRouter: () => ({ push: mockPush, query: {} }) }))

const parodosProfile = {
  name: 'Nosh',
  phoneNumber: '+302421012345',
  pickupAddress: {
    street: 'Πάροδος 3',
    houseNumber: '3',
    city: 'Βόλος',
    state: 'Θεσσαλία',
    zipCode: '38221',
    countryCode: 'GR',
    latitude: 39.3628,
    longitude: 22.9435,
    formattedAddress: null,
  },
}

const savedCustomer = {
  id: 'cust-250',
  name: 'Ελένη Κ.',
  phone: '+306900250250',
  notes: null,
  addressLine1: 'Ιάσονος 12',
  addressLine2: null,
  floor: null,
  doorbell: null,
  city: 'Βόλος',
  zipCode: '38221',
  latitude: 39.361,
  longitude: 22.942,
  formattedAddress: 'Ιάσονος 12, Βόλος',
  lastUsedAt: '2026-12-10T10:00:00Z',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-10T10:00:00Z',
}

const jsonAnswer = (body: unknown) =>
  Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)), json: () => Promise.resolve(body) })

describe('order form sends the pickup street with its number kept (ruling run9.61)', () => {
  const originalFetch = global.fetch
  const originalMode = process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE
  let fetchMock: jest.Mock

  beforeEach(() => {
    process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE = 'partner'
    mockPush.mockReset()
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (url.includes('/api/partner-metadata')) return jsonAnswer({ savedCustomerRetentionMonths: 12 })
      if (url.endsWith('/api/partner-proxy/partner/profile')) return jsonAnswer({ result: parodosProfile })
      if (url.includes('/api/partner-proxy/customers?')) return jsonAnswer({ result: { items: [savedCustomer], total: 1 } })
      if (url.endsWith('/api/partner-proxy/delivery-quotes') && method === 'POST') {
        return jsonAnswer({
          result: {
            id: 'quote-250',
            quoteRangeFrom: 350,
            quoteRangeTo: 350,
            currency: 'EUR',
            duration: 12,
            distance: 1.5,
            distanceUnit: 'km',
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            dropoffEta: null,
            createdAt: new Date().toISOString(),
          },
        })
      }
      if (url.endsWith('/api/partner-proxy/deliveries') && method === 'POST') {
        return jsonAnswer({ result: { id: 'del-250', status: 'CREATED' } })
      }
      // Anything else (a saved customer's "used" mark): an empty success.
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(''), json: () => Promise.resolve({}) })
    })
    global.fetch = fetchMock as unknown as typeof fetch
  })

  afterEach(() => {
    global.fetch = originalFetch
    process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE = originalMode
  })

  const bodyOf = (path: string) => {
    const call = fetchMock.mock.calls.find(
      ([url, init]: [string, RequestInit | undefined]) => url.endsWith(path) && init?.method === 'POST',
    )
    expect(call).toBeDefined()
    return JSON.parse(call![1].body as string)
  }

  it('the quote body and the delivery body carry the pickup street "Πάροδος 3 3"', async () => {
    render(<CreateDeliveryForm />)

    // The profile arrives through the real hook; the From line shows the pickup it will send.
    expect(await screen.findByText(/Πάροδος 3 3/)).toBeInTheDocument()

    fireEvent.change(screen.getByPlaceholderText('Type a name or phone'), { target: { value: 'Ελένη' } })
    const option = await screen.findByText('Ελένη Κ.', {}, { timeout: 3000 })
    fireEvent.click(option.closest('[role="option"]')!)

    fireEvent.click(screen.getByRole('radio', { name: 'Now' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }))
    fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '12' } })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Get price' }))
    })
    const send = await screen.findByRole('button', { name: 'Send order' })
    await act(async () => {
      fireEvent.click(send)
    })
    await waitFor(() => expect(mockPush).toHaveBeenCalled())

    const quoteBody = bodyOf('/api/partner-proxy/delivery-quotes')
    expect(quoteBody.pickupAddress.streetAddress).toEqual(['Πάροδος 3 3'])
    expect(quoteBody.pickupAddress.formattedAddress).toMatch(/^Πάροδος 3 3\b/)
    expect(quoteBody.pickupLocationFormattedAddress).toMatch(/^Πάροδος 3 3\b/)

    const deliveryBody = bodyOf('/api/partner-proxy/deliveries')
    expect(deliveryBody.pickupAddress.streetAddress).toEqual(['Πάροδος 3 3'])
    expect(deliveryBody.pickupAddress.formattedAddress).toMatch(/^Πάροδος 3 3\b/)
    expect(deliveryBody.pickupLocationFormattedAddress).toMatch(/^Πάροδος 3 3\b/)
  })
})
