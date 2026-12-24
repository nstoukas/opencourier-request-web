import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CreateDeliveryForm } from './CreateDeliveryForm'

// Row 361: a restaurant whose pickup address has no region (the admin page saves none after an address search) can price
// and send an order, and the region leaves the browser as an empty text, which the backend accepts (null it refuses).
// The real form, API hooks and `manualRequestFetch`; only `fetch`, the map canvas and the router are faked.

jest.mock('./PinMapCanvas', () => ({
  PinMapCanvas: () => <div data-testid="mock-pin-map-canvas" />,
}))

const mockPush = jest.fn()
jest.mock('next/router', () => ({ useRouter: () => ({ push: mockPush, query: {} }) }))

const profileWith = (address: { city?: string | null; state?: string | null }) => ({
  name: 'Nosh',
  phoneNumber: '+302421012345',
  pickupAddress: {
    street: 'Ερμού',
    houseNumber: '120',
    city: 'Βόλος',
    state: 'Θεσσαλία',
    zipCode: '38221',
    countryCode: 'GR',
    latitude: 39.3628,
    longitude: 22.9435,
    formattedAddress: null,
    ...address,
  },
})

const savedCustomer = {
  id: 'cust-361',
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

describe('the order form of a restaurant with no region (row 361)', () => {
  const originalFetch = global.fetch
  let fetchMock: jest.Mock
  let profile: ReturnType<typeof profileWith>

  beforeEach(() => {
    mockPush.mockReset()
    fetchMock = jest.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (url.includes('/api/partner-metadata')) return jsonAnswer({ savedCustomerRetentionMonths: 12 })
      if (url.endsWith('/api/partner-proxy/partner/profile')) return jsonAnswer({ result: profile })
      if (url.includes('/api/partner-proxy/customers?')) return jsonAnswer({ result: { items: [savedCustomer], total: 1 } })
      if (url.endsWith('/api/partner-proxy/delivery-quotes') && method === 'POST') {
        return jsonAnswer({
          result: {
            id: 'quote-361',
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
        return jsonAnswer({ result: { id: 'del-361', status: 'CREATED' } })
      }
      // Anything else (a saved customer's "used" mark): an empty success.
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(''), json: () => Promise.resolve({}) })
    })
    global.fetch = fetchMock as unknown as typeof fetch
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  const bodyOf = (path: string) => {
    const call = fetchMock.mock.calls.find(
      ([url, init]: [string, RequestInit | undefined]) => url.endsWith(path) && init?.method === 'POST',
    )
    expect(call).toBeDefined()
    return JSON.parse(call![1].body as string)
  }

  it.each([
    ['null', null],
    ['empty', ''],
    ['only spaces', '   '],
  ])('prices and sends the order when the region is %s, sending it as an empty text', async (_case, state) => {
    profile = profileWith({ state })
    render(<CreateDeliveryForm />)
    expect(await screen.findByText(/Ερμού 120/)).toBeInTheDocument()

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

    for (const path of ['/api/partner-proxy/delivery-quotes', '/api/partner-proxy/deliveries']) {
      expect(bodyOf(path).pickupAddress).toMatchObject({ streetAddress: ['Ερμού 120'], city: 'Βόλος', state: '' })
    }
  })

  it('with no town it says so and offers no price', async () => {
    profile = profileWith({ city: null, state: null })
    render(<CreateDeliveryForm />)

    // Said twice on purpose: in the From card and beside the greyed button.
    expect(await screen.findAllByText('Your restaurant pickup address is missing a town.')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Get price' })).toBeDisabled()
  })
})
