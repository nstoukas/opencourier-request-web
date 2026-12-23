import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { CustomersPage } from './CustomersPage'
import { lookUpPinForAddress } from '../../manual-request/utils/geocode'
import { createI18n } from '../../../i18n/createI18n'
import type { SavedCustomer } from '../types'

// Row 245, through the path the app uses: the real Customers page, the real Add and Edit dialog, the
// real savedCustomersApi and manualRequestFetch. Only `fetch` (the partner proxy), the map lookup and
// Leaflet's canvas are faked. The backend sends `lastUsedAt: null` for a customer no order has used.

const mockToast = jest.fn()
jest.mock('../../../admin-web-components', () => {
  const actual = jest.requireActual('../../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: mockToast, toasts: [] }) }
})

jest.mock('../../manual-request/utils/geocode', () => {
  const actual = jest.requireActual('../../manual-request/utils/geocode')
  return { ...actual, lookUpPinForAddress: jest.fn(), geocodeCoordinatesFromAddress: jest.fn() }
})

// Leaflet is ESM only and needs a real window: the canvas is a stand in (as in CustomerDialog.test.tsx).
jest.mock('../../manual-request/components/PinMapCanvas', () => ({
  PinMapCanvas: () => <div data-testid="mock-pin-map-canvas" />,
}))

const NOW = Date.now()
const hoursAgo = (hours: number) => new Date(NOW - hours * 3600_000).toISOString()

function customer(overrides: Partial<SavedCustomer> & { id: string; name: string }): SavedCustomer {
  return {
    phone: '+306900000000',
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
    lastUsedAt: null,
    createdAt: hoursAgo(48),
    updatedAt: hoursAgo(48),
    ...overrides,
  }
}

// The backend's order (row 245 ruling): last use, or the day added for one never used, newest first.
const usedHourAgo = customer({ id: 'c-a', name: 'Anna Used', phone: '+306900000001', lastUsedAt: hoursAgo(1), createdAt: hoursAgo(200) })
const neverUsed = customer({ id: 'c-b', name: 'Babis Never', phone: '+306900000002', lastUsedAt: null, createdAt: hoursAgo(48) })
const usedDaysAgo = customer({ id: 'c-c', name: 'Chrysa Older', phone: '+306900000003', lastUsedAt: hoursAgo(120), createdAt: hoursAgo(300) })

type Call = { url: string; method: string; body: any }

function answer(status: number, body: unknown) {
  const text = JSON.stringify(body)
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    text: jest.fn().mockResolvedValue(text),
    json: jest.fn().mockResolvedValue(body),
  }
}

// A fake partner proxy: GET /customers answers the next list in `lists` (the last one again after that),
// POST and PATCH /customers answer with `saved`.
function fakeProxy(lists: SavedCustomer[][], saved?: SavedCustomer) {
  const calls: Call[] = []
  let listIndex = 0
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = (init?.method ?? 'GET').toUpperCase()
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ url, method, body })
    if (url.startsWith('/api/partner-metadata')) return answer(200, { savedCustomerRetentionMonths: 6 })
    if (url.startsWith('/api/partner-proxy/customers') && method === 'GET') {
      const items = lists[Math.min(listIndex, lists.length - 1)]
      listIndex += 1
      return answer(200, { result: { items, total: items.length } })
    }
    if (url.startsWith('/api/partner-proxy/customers') && (method === 'POST' || method === 'PATCH')) {
      return answer(method === 'POST' ? 201 : 200, { result: { customer: saved } })
    }
    return answer(404, { message: 'not faked' })
  }) as unknown as typeof fetch
  return calls
}

function renderPage(language: 'en' | 'el' = 'en') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <CustomersPage />
    </I18nextProvider>,
  )
}

// The names of the cards, top to bottom, and each card's last used line.
async function shownCards() {
  const list = await screen.findByRole('list')
  return within(list)
    .getAllByRole('listitem')
    .map((item) => ({
      name: within(item).getByRole('heading').textContent,
      line: item.textContent ?? '',
      hasTime: item.querySelector('time') !== null,
    }))
}

describe('CustomersPage, a saved customer never used (row 245)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('reads a null lastUsedAt from the proxy as "not used yet", keeping the server order (English)', async () => {
    const calls = fakeProxy([[usedHourAgo, neverUsed, usedDaysAgo]])
    renderPage('en')

    const cards = await shownCards()
    // The ruling: the backend sorts; the page shows its order as it came, never the never used first.
    expect(cards.map((card) => card.name)).toEqual(['Anna Used', 'Babis Never', 'Chrysa Older'])
    expect(cards[1].line).toContain('not used yet')
    expect(cards[1].hasTime).toBe(false)
    expect(cards[1].line).not.toMatch(/used .*ago|1970|Invalid/)
    expect(cards[0].line).toMatch(/used about 1 hour ago/)
    expect(cards[0].hasTime).toBe(true)
    expect(cards[2].line).toMatch(/used 5 days ago/)
    // It came through the partner proxy, never straight to the backend.
    expect(calls.some((call) => call.url.startsWith('/api/partner-proxy/customers'))).toBe(true)
  })

  it('reads a null lastUsedAt from the proxy as «αχρησιμοποίητος», keeping the server order (Greek)', async () => {
    fakeProxy([[usedHourAgo, neverUsed, usedDaysAgo]])
    renderPage('el')

    const cards = await shownCards()
    expect(cards.map((card) => card.name)).toEqual(['Anna Used', 'Babis Never', 'Chrysa Older'])
    expect(cards[1].line).toContain('αχρησιμοποίητος')
    expect(cards[1].line).not.toContain('χρησιμοποιήθηκε')
    expect(cards[1].hasTime).toBe(false)
    expect(cards[0].line).toContain('χρησιμοποιήθηκε')
    expect(cards[0].hasTime).toBe(true)
  })

  it('a customer added on the Customers page is sent without markUsed, and then reads "not used yet" on top', async () => {
    const added = customer({
      id: 'c-new',
      name: 'Dora Added',
      phone: '+306912345245',
      addressLine1: 'Ermou 12',
      lastUsedAt: null,
      createdAt: new Date(NOW).toISOString(),
    })
    const calls = fakeProxy([[usedHourAgo, usedDaysAgo], [added, usedHourAgo, usedDaysAgo]], added)
    ;(lookUpPinForAddress as jest.Mock).mockResolvedValue({
      point: { latitude: 39.3628, longitude: 22.9435 },
      formattedAddress: 'Ermou 12, Volos',
      message: null,
    })
    renderPage('en')
    await shownCards()

    fireEvent.click(screen.getByRole('button', { name: 'Add customer' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^Name$/i), { target: { value: 'Dora Added' } })
    fireEvent.change(within(dialog).getByLabelText(/^Phone$/i), { target: { value: '+306912345245' } })
    fireEvent.change(within(dialog).getByLabelText(/^Street (address|and number)/i), { target: { value: 'Ermou 12' } })
    fireEvent.change(within(dialog).getByLabelText(/^City$/i), { target: { value: 'Volos' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show on map' }))
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Pin is on the entrance' }))
    await within(dialog).findByText('Pin confirmed')
    fireEvent.click(within(dialog).getByRole('button', { name: /^Save$/i }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const posts = calls.filter((call) => call.method === 'POST' && call.url === '/api/partner-proxy/customers')
    expect(posts).toHaveLength(1)
    // A hand Add is not a use: no markUsed key at all, so the backend leaves lastUsedAt null.
    expect(posts[0].body).not.toHaveProperty('markUsed')
    expect(posts[0].body.onPhoneClash).toBe('refuse')

    // The page reads its first page again; the backend puts the new customer first.
    await waitFor(async () => expect((await shownCards())[0].name).toBe('Dora Added'))
    const cards = await shownCards()
    expect(cards[0].line).toContain('not used yet')
    expect(cards[0].hasTime).toBe(false)
    expect(cards[0].line).not.toMatch(/less than a minute/)
  })

  it('an edit on the Customers page is not a use: the PATCH carries no markUsed and the card stays "not used yet"', async () => {
    const edited = { ...neverUsed, name: 'Babis Edited' }
    const calls = fakeProxy([[usedHourAgo, neverUsed, usedDaysAgo]], edited)
    renderPage('en')
    await shownCards()

    fireEvent.click(screen.getByRole('button', { name: 'Edit: Babis Never' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^Name$/i), { target: { value: 'Babis Edited' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /^Save$/i }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const patches = calls.filter((call) => call.method === 'PATCH')
    expect(patches).toHaveLength(1)
    expect(patches[0].url).toBe('/api/partner-proxy/customers/c-b')
    expect(patches[0].body).not.toHaveProperty('markUsed')

    const cards = await shownCards()
    expect(cards.map((card) => card.name)).toEqual(['Anna Used', 'Babis Edited', 'Chrysa Older'])
    expect(cards[1].line).toContain('not used yet')
  })
})
