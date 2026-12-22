// Row 325: My Orders shows who each order is for (name and address, built the same way as the order's own page,
// including multi-leg cards, erased customers, older servers without a dropoff, and long unbroken names).
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveriesPage from '../../pages/manual-request/deliveries/index'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import {
  fetchDeliveryProductReports,
  fetchOrderLegs,
  useGetManualRequestDeliveryQuery,
  useListManualRequestDeliveriesQuery,
  usePartnerAvailabilityQuery,
  useWaitRecordQuery,
} from '../../api/manualRequestApi'
import { fetchOrderComplaints } from '../../api/complaintsApi'
import { getManualRequestApiMode } from '../../utils/manualRequestAuth'
import { createI18n } from '../../i18n/createI18n'
import { legFixture } from '../legs/legFixtures'
import type { PartnerDeliveryDropoffDto, PartnerDeliveryDto } from './types'

const mockRouter = { query: { deliveryId: 'del-325-1' } as Record<string, string> }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))

jest.mock('next/head', () => ({ __esModule: true, default: () => null }))

jest.mock('../../api/manualRequestApi', () => ({
  cancelDelivery: jest.fn(),
  createDelivery: jest.fn(),
  delayDeliveryReady: jest.fn(),
  fetchDeliveryProductReports: jest.fn(),
  fetchOrderLegs: jest.fn(),
  fetchPartnerDelivery: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
  reportDeliveryProduct: jest.fn(),
  requestQuote: jest.fn(),
  useGetManualRequestDeliveryQuery: jest.fn(),
  useListManualRequestDeliveriesQuery: jest.fn(),
  usePartnerAvailabilityQuery: jest.fn(),
  useWaitRecordQuery: jest.fn(),
}))

jest.mock('../../api/complaintsApi', () => ({
  ...jest.requireActual('../../api/complaintsApi'),
  fetchOrderComplaints: jest.fn(),
}))

jest.mock('../../utils/manualRequestAuth', () => ({ getManualRequestApiMode: jest.fn() }))

type Lang = 'en' | 'el'

const WORDS = {
  en: {
    dropoff: 'Dropoff',
    erased: 'Customer details erased',
  },
  el: {
    dropoff: 'Παράδοση',
    erased: 'Τα στοιχεία του πελάτη διαγράφηκαν',
  },
} as const

// A single order shaped like most stored orders: formattedAddress is empty and the address lives in structured parts.
function singleOrder(overrides: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  const base = legFixture('del-325-1', 1)
  return {
    ...base,
    status: 'ACCEPTED',
    orderReference: 'ORD-325',
    legNumber: null,
    legCount: null,
    customerErasedAt: null,
    dropoff: {
      ...base.dropoff!,
      formattedAddress: '',
      addressLine1: null,
      street: 'Ιάσονος',
      houseNumber: '12',
      zipCode: '38221',
      city: 'Βόλος',
      state: 'Θεσσαλία',
      countryCode: 'GR',
      dropoffName: 'Ελένη Παπαδοπούλου',
      dropoffBusinessName: null,
    },
    ...overrides,
  }
}

function renderMyOrders(orders: PartnerDeliveryDto[], lang: Lang = 'en') {
  ;(useListManualRequestDeliveriesQuery as jest.Mock).mockReturnValue({
    data: { data: orders, pagination: { currentPage: 1, totalPages: 1 }, historyDays: 30 },
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  })
  return render(
    <I18nextProvider i18n={createI18n(lang)}>
      <DeliveriesPage />
    </I18nextProvider>,
  )
}

async function renderOrderPage(order: PartnerDeliveryDto, lang: Lang = 'en') {
  mockRouter.query = { deliveryId: order.id }
  ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue({
    data: order,
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  })
  const view = render(
    <I18nextProvider i18n={createI18n(lang)}>
      <DeliveryStatusPage />
    </I18nextProvider>,
  )
  // Wait for the order page's background reads so no state update lands after assertions.
  await waitFor(() => expect(fetchOrderComplaints).toHaveBeenCalled())
  return view
}

// Helper to get the Dropoff section on the order's own page.
function orderPageDropoffSection(lang: Lang = 'en'): HTMLElement {
  const section = screen.getByRole('heading', { name: WORDS[lang].dropoff }).closest('section')
  if (!section) throw new Error('Dropoff section not found on order page')
  return section
}

// Helper to get the Dropoff block inside a single-order card on My Orders.
function listDropoffBlock(lang: Lang = 'en'): HTMLElement {
  const block = screen.getByText(WORDS[lang].dropoff).parentElement
  if (!block) throw new Error('Dropoff block not found on My Orders')
  return block
}

beforeEach(() => {
  jest.resetAllMocks()
  mockRouter.query = { deliveryId: 'del-325-1' }
  ;(getManualRequestApiMode as jest.Mock).mockReturnValue('partner')
  ;(usePartnerAvailabilityQuery as jest.Mock).mockReturnValue({ availability: undefined, refetch: jest.fn() })
  ;(useWaitRecordQuery as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, refetch: jest.fn() })
  ;(fetchDeliveryProductReports as jest.Mock).mockResolvedValue([])
  ;(fetchOrderComplaints as jest.Mock).mockResolvedValue([])
  ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs: [], missingLegNumbers: [] })
})

describe('Row 325: My Orders shows who each order is for', () => {
  describe('address built from parts matches the order page', () => {
    it.each<[string, Partial<PartnerDeliveryDropoffDto>, string]>([
      [
        'empty formattedAddress (most stored orders)',
        { formattedAddress: '', addressLine1: null, street: 'Ιάσονος', houseNumber: '12', zipCode: '38221', city: 'Βόλος', state: 'Θεσσαλία', countryCode: 'GR' },
        'Ιάσονος 12, 38221 Βόλος, Θεσσαλία',
      ],
      [
        'null formattedAddress with addressLine1 and no state',
        { formattedAddress: null, addressLine1: 'Δημητριάδος 40', street: 'Ignored', houseNumber: '99', zipCode: '38221', city: 'Βόλος', state: null, countryCode: 'GR' },
        'Δημητριάδος 40, 38221 Βόλος',
      ],
      [
        'whitespace-only formattedAddress with non-Greek country code',
        { formattedAddress: '   ', addressLine1: null, street: 'Ledras', houseNumber: '5', zipCode: '1011', city: 'Nicosia', state: null, countryCode: 'CY' },
        'Ledras 5, 1011 Nicosia, CY',
      ],
    ])('prints the exact same address on My Orders and the order page for %s', async (_label, dropoffOverrides, expectedAddress) => {
      const order = singleOrder({
        dropoff: { ...singleOrder().dropoff!, ...dropoffOverrides },
      })

      // 1. Check My Orders
      const listView = renderMyOrders([order], 'en')
      const listDropoff = listDropoffBlock('en')
      const listLines = Array.from(listDropoff.children).map((el) => el.textContent)
      expect(listLines).toEqual(['Dropoff', 'Ελένη Παπαδοπούλου', expectedAddress])
      const listAddressText = listLines[2]
      listView.unmount()

      // 2. Check the order's own page for the exact same order
      await renderOrderPage(order, 'en')
      const pageDropoff = orderPageDropoffSection('en')
      // Children: <h2>Dropoff</h2>, <p>name</p>, <p>address</p>, ...
      const pageAddressText = pageDropoff.querySelectorAll('p')[1]?.textContent
      expect(pageAddressText).toBe(expectedAddress)
      expect(listAddressText).toBe(pageAddressText)
    })

    it('shows only customer name and address under Dropoff on My Orders (nothing extra beyond the order page)', () => {
      const order = singleOrder()
      const { container } = renderMyOrders([order], 'en')

      const dropoff = listDropoffBlock('en')
      expect(Array.from(dropoff.children).map((el) => el.textContent)).toEqual([
        'Dropoff',
        'Ελένη Παπαδοπούλου',
        'Ιάσονος 12, 38221 Βόλος, Θεσσαλία',
      ])
      // Coordinates and internal location id are never shown to the restaurant.
      expect(container.textContent).not.toContain('39.361')
      expect(container.textContent).not.toContain('22.942')
      expect(container.textContent).not.toContain('loc-d')
    })
  })

  describe('house number is never dropped (ruling run9.61)', () => {
    it.each([
      ['Πάροδος 3', '3', 'Βόλος', 'Πάροδος 3 3, 38221 Βόλος'],
      ['Ermou 120', '120', 'Volos', 'Ermou 120 120, 38221 Volos'],
    ])(
      'keeps the house number on My Orders and the order page when street "%s" already ends with "%s"',
      async (street, houseNumber, city, expectedAddress) => {
        const order = singleOrder({
          dropoff: {
            ...singleOrder().dropoff!,
            formattedAddress: '',
            addressLine1: null,
            street,
            houseNumber,
            zipCode: '38221',
            city,
            state: null,
            countryCode: 'GR',
          },
        })

        const listView = renderMyOrders([order], 'en')
        expect(within(listDropoffBlock('en')).getByText(expectedAddress)).toBeInTheDocument()
        listView.unmount()

        await renderOrderPage(order, 'en')
        expect(within(orderPageDropoffSection('en')).getByText(expectedAddress)).toBeInTheDocument()
      },
    )
  })

  describe.each<Lang>(['en', 'el'])('erased customer on My Orders, in %s', (lang) => {
    const words = WORDS[lang]

    function erasedOrder(city: string | null): PartnerDeliveryDto {
      const base = singleOrder({ status: 'DROPPED_OFF' })
      return {
        ...base,
        customerErasedAt: '2026-12-01T02:00:00.000Z',
        dropoff: {
          ...base.dropoff!,
          // Empty strings as returned by the partner API after erasure (row 325 B2).
          dropoffName: '',
          dropoffPhoneNumber: '',
          dropoffBusinessName: null,
          formattedAddress: '',
          addressLine1: null,
          street: null,
          houseNumber: null,
          zipCode: null,
          state: null,
          city,
          countryCode: 'GR',
          dropoffNotes: null,
          dropoffSellerNotes: null,
          dropoffFloor: null,
          dropoffDoorbell: null,
        },
      }
    }

    it('shows the erased sentence and the remaining town, with no empty name, no "undefined", and no stray comma', () => {
      const { container } = renderMyOrders([erasedOrder('Βόλος')], lang)

      const dropoff = listDropoffBlock(lang)
      const lines = Array.from(dropoff.children).map((el) => el.textContent)
      expect(lines).toEqual([words.dropoff, words.erased, 'Βόλος'])
      // No stray comma around the town, no empty text, no "undefined" or "null".
      expect(dropoff.textContent).not.toContain(',')
      expect(container.textContent).not.toMatch(/undefined|null/)
      dropoff.querySelectorAll('p').forEach((p) => {
        expect(p.textContent?.trim()).not.toBe('')
      })
    })

    it('shows only the erased sentence when no town is left (no dash, no stray comma, no empty line)', () => {
      const { container } = renderMyOrders([erasedOrder(null)], lang)

      const dropoff = listDropoffBlock(lang)
      const lines = Array.from(dropoff.children).map((el) => el.textContent)
      expect(lines).toEqual([words.dropoff, words.erased])
      expect(dropoff.textContent).not.toContain('—')
      expect(dropoff.textContent).not.toContain(',')
      expect(container.textContent).not.toMatch(/undefined|null/)
    })
  })

  describe('older server sending no dropoff at all', () => {
    it.each([undefined, null])('draws a single order card without crashing when dropoff is %s', (dropoff) => {
      const order = singleOrder({ dropoff })
      const { container } = renderMyOrders([order], 'en')

      expect(screen.getByTestId('order-code')).toHaveTextContent('#-325-1')
      expect(screen.getByText('Your reference: ORD-325')).toBeInTheDocument()
      expect(screen.queryByText('Dropoff')).not.toBeInTheDocument()
      expect(container.textContent).not.toMatch(/undefined|null/)
    })

    it('draws a multi-leg card without crashing when no leg carries a dropoff', () => {
      const legs = [1, 2].map((n) => legFixture(`del-old-${n}`, n, { dropoff: undefined }))
      const { container } = renderMyOrders(legs, 'en')

      const card = screen.getByTestId('order-legs-card')
      expect(within(card).getByText('Order in 2 deliveries')).toBeInTheDocument()
      expect(within(card).queryByText(/Spanoulis/)).not.toBeInTheDocument()
      expect(container.textContent).not.toMatch(/undefined|null/)
    })
  })

  describe('very long customer name with no spaces keeps wrapping classes', () => {
    const LONG_NAME = 'ΠαπαδοπουλοκωνσταντινοπουλοςΧωριςΚεναΓιαΤριακοσιαΕξηνταΠιξελ'

    it('single-order dropoff column keeps min-w-0 and break-words so it wraps inside the grid', () => {
      const order = singleOrder({
        dropoff: {
          ...singleOrder().dropoff!,
          dropoffName: LONG_NAME,
        },
      })
      renderMyOrders([order], 'el')

      const dropoff = listDropoffBlock('el')
      expect(within(dropoff).getByText(LONG_NAME)).toBeInTheDocument()
      expect(dropoff).toHaveClass('min-w-0')
      expect(dropoff).toHaveClass('break-words')
    })

    it('multi-leg card customer line keeps break-words so a long unbroken name wraps', () => {
      const legs = [1, 2].map((n) =>
        legFixture(`del-long-${n}`, n, {
          dropoff: {
            ...legFixture(`del-long-${n}`, n).dropoff!,
            formattedAddress: '',
            street: 'Ιάσονος',
            houseNumber: '12',
            zipCode: '38221',
            city: 'Βόλος',
            state: null,
            countryCode: 'GR',
            dropoffName: LONG_NAME,
          },
        }),
      )
      renderMyOrders(legs, 'el')

      const card = screen.getByTestId('order-legs-card')
      const customerParagraph = within(card).getByText(new RegExp(LONG_NAME)).closest('p')
      expect(customerParagraph).not.toBeNull()
      expect(customerParagraph).toHaveClass('break-words')
    })
  })

  describe('OrderLegsCard shows the address the same way', () => {
    it('builds the address from parts when formattedAddress is empty, matching the order page', async () => {
      const legs = [1, 2].map((n) =>
        legFixture(`del-leg-325-${n}`, n, {
          dropoff: {
            ...legFixture(`del-leg-325-${n}`, n).dropoff!,
            formattedAddress: '',
            addressLine1: null,
            street: 'Πάροδος 3',
            houseNumber: '3',
            zipCode: '38221',
            city: 'Βόλος',
            state: null,
            countryCode: 'GR',
            dropoffName: 'Ελένη Παπαδοπούλου',
          },
        }),
      )

      // 1. My Orders legs card
      const listView = renderMyOrders(legs, 'en')
      const card = screen.getByTestId('order-legs-card')
      const customerLineEl = within(card).getByText(/Ελένη Παπαδοπούλου/)
      expect(customerLineEl.textContent).toBe('Ελένη Παπαδοπούλου · Πάροδος 3 3, 38221 Βόλος')
      listView.unmount()

      // 2. Order's own page for leg 1 prints the exact same address string
      ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs, missingLegNumbers: [] })
      await renderOrderPage(legs[0], 'en')
      const pageDropoff = orderPageDropoffSection('en')
      expect(within(pageDropoff).getByText('Πάροδος 3 3, 38221 Βόλος')).toBeInTheDocument()
    })

    it.each<Lang>(['en', 'el'])(
      'shows the erased sentence on the legs card in %s with no stray separator or comma',
      (lang) => {
        const words = WORDS[lang]
        const erasedLegs = (city: string | null) =>
          [1, 2].map((n) =>
            legFixture(`del-leg-erased-${n}`, n, {
              status: 'DROPPED_OFF',
              customerErasedAt: '2026-12-01T02:00:00.000Z',
              dropoff: {
                ...legFixture(`del-leg-erased-${n}`, n).dropoff!,
                dropoffName: '',
                dropoffPhoneNumber: '',
                formattedAddress: '',
                addressLine1: null,
                street: null,
                houseNumber: null,
                zipCode: null,
                state: null,
                city,
                countryCode: 'GR',
              },
            }),
          )

        // With town left
        const withTown = renderMyOrders(erasedLegs('Βόλος'), lang)
        const cardWithTown = screen.getByTestId('order-legs-card')
        const lineWithTown = within(cardWithTown).getByText(new RegExp(words.erased))
        expect(lineWithTown.textContent).toBe(`${words.erased} · Βόλος`)
        expect(lineWithTown.textContent).not.toContain(',')
        withTown.unmount()

        // Without town left: no " · " and no "—"
        const withoutTown = renderMyOrders(erasedLegs(null), lang)
        const cardWithoutTown = screen.getByTestId('order-legs-card')
        const lineWithoutTown = within(cardWithoutTown).getByText(new RegExp(words.erased))
        expect(lineWithoutTown.textContent).toBe(words.erased)
        expect(lineWithoutTown.textContent).not.toContain('·')
        expect(lineWithoutTown.textContent).not.toContain('—')
        expect(withoutTown.container.textContent).not.toMatch(/undefined|null/)
      },
    )
  })
})
