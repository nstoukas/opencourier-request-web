import { saveCustomerAfterOrder } from './saveAfterOrder'
import type { SavedCustomer, SavedCustomerFields } from '../types'

// Row 245: a saved customer reads "not used yet" until an order uses it. The backend sets lastUsedAt only
// when told an order used the customer, so every order path must say so on the wire. Here the real
// saveAfterOrder and savedCustomersApi run, with only `fetch` (the partner proxy) faked.

const fields: SavedCustomerFields = {
  name: 'Eva Order',
  phone: '+306912340777',
  notes: null,
  addressLine1: 'Ermou 7',
  floor: null,
  doorbell: null,
  city: 'Volos',
  zipCode: null,
  latitude: 39.36,
  longitude: 22.94,
  formattedAddress: null,
}

const stored: SavedCustomer = {
  id: 'cust-777',
  ...fields,
  addressLine2: null,
  lastUsedAt: '2026-12-13T12:00:00.000Z',
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-13T12:00:00.000Z',
}

type Call = { url: string; method: string; body: any }

function answer(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    text: jest.fn().mockResolvedValue(body === undefined ? '' : JSON.stringify(body)),
    json: jest.fn().mockResolvedValue(body),
  }
}

// `patchStatus` lets the picked customer be gone (404) by the time the order is sent.
function fakeProxy(patchStatus = 200) {
  const calls: Call[] = []
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase()
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ url: String(input), method, body })
    if (method === 'PATCH' && patchStatus === 404) {
      return answer(404, { error: true, result: [{ message: 'Not found', code: 'NOT_FOUND', statusCode: 404 }] })
    }
    if (method === 'POST' && String(input).endsWith('/used')) return answer(204, undefined)
    return answer(200, { result: { customer: stored } })
  }) as unknown as typeof fetch
  return calls
}

describe('saveCustomerAfterOrder tells the backend the order used the customer (row 245)', () => {
  const originalFetch = global.fetch

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('a typed customer with the tick on is saved with markUsed true', async () => {
    const calls = fakeProxy()
    await expect(saveCustomerAfterOrder({ fields, linkedCustomerId: null, saveTicked: true })).resolves.toBe('saved')

    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ url: '/api/partner-proxy/customers', method: 'POST' })
    expect(calls[0].body.markUsed).toBe(true)
    expect(calls[0].body.onPhoneClash).toBe('update')
  })

  it('a picked customer with the tick on is updated with markUsed true', async () => {
    const calls = fakeProxy()
    await expect(saveCustomerAfterOrder({ fields, linkedCustomerId: 'cust-777', saveTicked: true })).resolves.toBe('saved')

    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ url: '/api/partner-proxy/customers/cust-777', method: 'PATCH' })
    expect(calls[0].body.markUsed).toBe(true)
  })

  it('a picked customer with the tick off is marked used through POST /customers/:id/used', async () => {
    const calls = fakeProxy()
    await expect(saveCustomerAfterOrder({ fields, linkedCustomerId: 'cust-777', saveTicked: false })).resolves.toBe('none')

    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ url: '/api/partner-proxy/customers/cust-777/used', method: 'POST' })
  })

  it('a picked customer deleted meanwhile is saved again as new, with markUsed true', async () => {
    const calls = fakeProxy(404)
    await expect(saveCustomerAfterOrder({ fields, linkedCustomerId: 'cust-777', saveTicked: true })).resolves.toBe('saved')

    expect(calls.map((call) => call.method)).toEqual(['PATCH', 'POST'])
    expect(calls[0].body.markUsed).toBe(true)
    expect(calls[1]).toMatchObject({ url: '/api/partner-proxy/customers', method: 'POST' })
    expect(calls[1].body.markUsed).toBe(true)
  })

  it('a typed customer with the tick off sends nothing, so no customer is marked', async () => {
    const calls = fakeProxy()
    await expect(saveCustomerAfterOrder({ fields, linkedCustomerId: null, saveTicked: false })).resolves.toBe('none')
    expect(calls).toHaveLength(0)
  })
})
