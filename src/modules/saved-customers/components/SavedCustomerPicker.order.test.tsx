import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent } from '@testing-library/react'
import { SavedCustomerPicker } from './SavedCustomerPicker'
import type { SavedCustomer } from '../types'

// Row 245's ruling: the backend sorts saved customers on their last use, or the day added for one never
// used, newest first, "in the list and the order form's search alike". The order form's picker must show
// the backend's order as it came. The real picker, search hook and savedCustomersApi run; only `fetch`
// (the partner proxy) is faked.

function customer(id: string, name: string, lastUsedAt: string | null): SavedCustomer {
  return {
    id,
    name,
    phone: `+30690000${id.slice(-4)}`,
    notes: null,
    addressLine1: 'Iasonos 1',
    addressLine2: null,
    floor: null,
    doorbell: null,
    city: 'Volos',
    zipCode: null,
    latitude: 39.36,
    longitude: 22.94,
    formattedAddress: null,
    lastUsedAt,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  }
}

describe('SavedCustomerPicker keeps the backend order (row 245 ruling)', () => {
  const originalFetch = global.fetch

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('shows a never used customer where the backend put it, between used ones', async () => {
    const items = [
      customer('c-0001', 'Maria Used Today', '2026-12-13T10:00:00.000Z'),
      customer('c-0002', 'Mairi Never Used', null),
      customer('c-0003', 'Marina Used Last Week', '2026-12-06T10:00:00.000Z'),
    ]
    const fetchSpy = jest.fn(async () => ({
      ok: true,
      status: 200,
      statusText: '',
      text: async () => JSON.stringify({ result: { items, total: items.length } }),
      json: async () => ({ result: { items, total: items.length } }),
    }))
    global.fetch = fetchSpy as unknown as typeof fetch

    render(<SavedCustomerPicker linked={null} onPick={jest.fn()} changeRef={{ current: null }} />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved customer' }), { target: { value: 'Ma' } })

    const options = await screen.findAllByRole('option', {}, { timeout: 2000 })
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('Maria Used Today'),
      expect.stringContaining('Mairi Never Used'),
      expect.stringContaining('Marina Used Last Week'),
    ])
    expect(String((fetchSpy.mock.calls[0] as unknown[])[0])).toMatch(/^\/api\/partner-proxy\/customers\?q=Ma/)
  })
})
