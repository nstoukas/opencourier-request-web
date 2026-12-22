// Spec 0078 (AC-5): an ended order whose customer was erased, on every portal page that shows one. Driven through the
// two real pages (My Orders and the order's page), with answers shaped as the partner API gives them after the erase:
// empty name and phone, null notes and items, and an address of which only the town is left.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveriesPage from '../../pages/manual-request/deliveries/index'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import {
  createDelivery,
  fetchDeliveryProductReports,
  fetchOrderLegs,
  requestQuote,
  useGetManualRequestDeliveryQuery,
  useListManualRequestDeliveriesQuery,
  usePartnerAvailabilityQuery,
  useWaitRecordQuery,
} from '../../api/manualRequestApi'
import { fetchOrderComplaints } from '../../api/complaintsApi'
import { getManualRequestApiMode } from '../../utils/manualRequestAuth'
import { createI18n } from '../../i18n/createI18n'
import { legFixture } from '../legs/legFixtures'
import type { ManualRequestDeliveryDto, PartnerDeliveryDto } from './types'

const mockRouter = { query: { deliveryId: 'del-1' } as Record<string, string> }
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

const ERASED_AT = '2026-12-01T02:00:00.000Z'

// Written out here, not read from the language files, so a changed wording fails.
const WORDS = {
  en: {
    erased: 'Customer details erased',
    pickup: 'Pickup',
    dropoff: 'Dropoff',
    notes: 'Notes',
    name: 'Name',
    customerRows: ['Recipient', 'Phone', 'Floor', 'Doorbell', 'Notes'],
    report: 'Report a product',
    sentReports: 'Reports you sent',
    complain: 'Complain about the rider',
    edit: 'Edit',
    cancel: 'Cancel',
    neverSent: 'Leg 2 of 2 was never sent',
    retry: 'Retry: get a price',
  },
  el: {
    erased: 'Τα στοιχεία του πελάτη διαγράφηκαν',
    pickup: 'Παραλαβή',
    dropoff: 'Παράδοση',
    notes: 'Σημειώσεις',
    name: 'Όνομα',
    customerRows: ['Παραλήπτης', 'Τηλέφωνο', 'Όροφος', 'Κουδούνι', 'Σημειώσεις'],
    report: 'Αναφορά προϊόντος',
    sentReports: 'Αναφορές που στείλατε',
    complain: 'Παράπονο για τον διανομέα',
    edit: 'Επεξεργασία',
    cancel: 'Ακύρωση',
    neverSent: 'Σκέλος 2 από 2: δεν στάλθηκε ποτέ',
    retry: 'Ξανά: λήψη τιμής',
  },
} as const

// An ended single order with everything a restaurant can send, its customer still held.
function heldOrder(overrides: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  const leg = legFixture('del-1', 1)
  return {
    ...leg,
    status: 'DROPPED_OFF',
    orderReference: 'ORD-77',
    legNumber: null,
    legCount: null,
    fee: 356,
    tips: 0,
    customerNotes: ['Allergic to nuts'],
    courier: { id: 'c-1', firstName: 'Maria', lastName: 'Papadopoulou' },
    pickup: { ...leg.pickup!, pickupNotes: 'Bag for Spanoulis' },
    ...overrides,
  }
}

// What the backend leaves of an order's customer (its ERASED_DELIVERY_VALUES and the area only address).
function erase(order: PartnerDeliveryDto): PartnerDeliveryDto {
  return {
    ...order,
    customerErasedAt: ERASED_AT,
    undeliverableReason: null,
    customerNotes: [],
    // The answer holds null, though the portal's type only knows a list or a missing one.
    orderItems: null as unknown as undefined,
    pickup: { ...order.pickup!, pickupNotes: null },
    dropoff: {
      id: 'loc-area',
      latitude: 39.36,
      longitude: 22.94,
      formattedAddress: null,
      addressLine1: null,
      addressLine2: null,
      street: null,
      houseNumber: null,
      city: 'Volos',
      state: null,
      stateCode: null,
      zipCode: null,
      countryCode: 'GR',
      dropoffName: '',
      dropoffPhoneNumber: '',
      dropoffBusinessName: null,
      dropoffNotes: null,
      dropoffSellerNotes: null,
      dropoffFloor: null,
      dropoffDoorbell: null,
    },
  }
}

// My Orders' answer carries no drop off today, only the date.
const withoutDropoff = (order: PartnerDeliveryDto): PartnerDeliveryDto => ({ ...order, dropoff: undefined })

// The server can keep an area with no town.
const withoutTown = (order: PartnerDeliveryDto): PartnerDeliveryDto => ({
  ...order,
  dropoff: { ...order.dropoff!, city: null as unknown as string },
})

function show(page: React.ReactElement, lang: Lang) {
  return render(<I18nextProvider i18n={createI18n(lang)}>{page}</I18nextProvider>)
}

function showMyOrders(orders: PartnerDeliveryDto[], lang: Lang = 'en') {
  ;(useListManualRequestDeliveriesQuery as jest.Mock).mockReturnValue({
    data: { data: orders, pagination: { currentPage: 1, totalPages: 1 }, historyDays: 365 },
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  })
  return show(<DeliveriesPage />, lang)
}

// The order's page. It waits for the reads an ended order starts, so nothing lands after the test looked.
async function showOrderPage(order: PartnerDeliveryDto | ManualRequestDeliveryDto, lang: Lang = 'en') {
  ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue({
    data: order,
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  })
  const view = show(<DeliveryStatusPage />, lang)
  if (getManualRequestApiMode() === 'partner') {
    await waitFor(() => expect(fetchOrderComplaints).toHaveBeenCalled())
  }
  return view
}

// The section of the order's page under this heading.
function section(heading: string): HTMLElement {
  const found = screen.getByRole('heading', { name: heading }).closest('section')
  if (!found) throw new Error(`no section under "${heading}"`)
  return found
}

// The value beside a label in a section's list.
const valueOf = (within_: HTMLElement, label: string) =>
  within(within_).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent

const labelsOf = (within_: HTMLElement) => Array.from(within_.querySelectorAll('dt')).map((dt) => dt.textContent)

// AC-5: never a blank, "undefined" or "null" where the customer was.
function expectNoHoles(container: HTMLElement) {
  expect(container.textContent).not.toMatch(/undefined|null|NaN|Invalid Date|\[object/)
  container.querySelectorAll('p, dd, li, span').forEach((element) => {
    if (element.children.length === 0) expect(element.textContent?.trim()).not.toBe('')
  })
}

beforeEach(() => {
  jest.resetAllMocks()
  mockRouter.query = { deliveryId: 'del-1' }
  ;(getManualRequestApiMode as jest.Mock).mockReturnValue('partner')
  ;(usePartnerAvailabilityQuery as jest.Mock).mockReturnValue({ availability: undefined, refetch: jest.fn() })
  ;(useWaitRecordQuery as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, refetch: jest.fn() })
  ;(fetchDeliveryProductReports as jest.Mock).mockResolvedValue([])
  ;(fetchOrderComplaints as jest.Mock).mockResolvedValue([])
})

describe.each<Lang>(['en', 'el'])('an order whose customer was erased (spec 0078, AC-5), in %s', (lang) => {
  const words = WORDS[lang]

  describe('My Orders', () => {
    it('says so under Dropoff, with the town when the answer has one', () => {
      const { container } = showMyOrders([erase(heldOrder())], lang)

      const dropoff = screen.getByText(words.dropoff).parentElement as HTMLElement
      expect(Array.from(dropoff.children).map((line) => line.textContent)).toEqual([words.dropoff, words.erased, 'Volos'])
      expectNoHoles(container)
    })

    it('says so when the answer has no drop off at all, as the list is today', () => {
      const { container } = showMyOrders([withoutDropoff(erase(heldOrder()))], lang)

      const dropoff = screen.getByText(words.dropoff).parentElement as HTMLElement
      expect(Array.from(dropoff.children).map((line) => line.textContent)).toEqual([words.dropoff, words.erased])
      expectNoHoles(container)
    })

    it('offers neither Edit nor Cancel on it', () => {
      // First an order still running, which has both, so the names looked for below are the right ones.
      const running = showMyOrders([heldOrder({ status: 'ACCEPTED' })], lang)
      expect(screen.getByRole('button', { name: words.edit })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: words.cancel })).toBeInTheDocument()
      running.unmount()

      showMyOrders([erase(heldOrder())], lang)

      expect(screen.queryByRole('button', { name: words.edit })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: words.cancel })).not.toBeInTheDocument()
    })

    it.each([
      ['with the town', (order: PartnerDeliveryDto) => order, true],
      ['with no drop off in the answer', withoutDropoff, false],
    ])('an order sent in legs says so once on its card, %s', (_name, shape, townShown) => {
      const legs = [1, 2].map((number) => shape(erase(legFixture(`del-${number}`, number, { status: 'DROPPED_OFF' }))))
      const { container } = showMyOrders(legs, lang)

      const card = screen.getByTestId('order-legs-card')
      const line = within(card).getByText(new RegExp(words.erased))
      expect(line.textContent).toBe(townShown ? `${words.erased} · Volos` : words.erased)
      expectNoHoles(container)
    })

    // Each leg is erased on its own night: a leg with an open case waits.
    it.each([1, 2])('an order sent in legs says so when only leg %i is erased', (erasedNumber) => {
      const legs = [1, 2].map((number) => {
        const leg = legFixture(`del-${number}`, number, { status: 'DROPPED_OFF' })
        return number === erasedNumber ? erase(leg) : leg
      })
      const list = showMyOrders(legs, lang)
      const card = screen.getByTestId('order-legs-card')
      expect(within(card).getByText(new RegExp(words.erased)).textContent).toBe(`${words.erased} · Volos`)
      expect(card).not.toHaveTextContent('Spanoulis')
      list.unmount()

      showMyOrders(legs.map(withoutDropoff), lang)
      expect(within(screen.getByTestId('order-legs-card')).getByText(words.erased)).toBeInTheDocument()
    })

    it('with no town left there is no dash after the line, on an order or on the card of legs', () => {
      const single = showMyOrders([withoutTown(erase(heldOrder()))], lang)
      const dropoff = screen.getByText(words.dropoff).parentElement as HTMLElement
      expect(Array.from(dropoff.children).map((line) => line.textContent)).toEqual([words.dropoff, words.erased])
      single.unmount()

      showMyOrders(
        [1, 2].map((number) => withoutTown(erase(legFixture(`del-${number}`, number, { status: 'DROPPED_OFF' })))),
        lang,
      )
      const card = screen.getByTestId('order-legs-card')
      expect(within(card).getByText(new RegExp(words.erased)).textContent).toBe(words.erased)
    })
  })

  describe("the order's page", () => {
    it('Dropoff holds only the line and the town, with no row for a detail that is gone', async () => {
      const { container } = await showOrderPage(erase(heldOrder()), lang)

      const dropoff = section(words.dropoff)
      expect(Array.from(dropoff.children).map((line) => line.textContent)).toEqual([words.dropoff, words.erased, 'Volos'])
      for (const label of words.customerRows) expect(within(dropoff).queryByText(label)).not.toBeInTheDocument()
      expectNoHoles(container)
    })

    it('Dropoff holds the line alone when no town is left, with no dash under it', async () => {
      await showOrderPage(withoutTown(erase(heldOrder())), lang)

      expect(Array.from(section(words.dropoff).children).map((line) => line.textContent)).toEqual([
        words.dropoff,
        words.erased,
      ])
    })

    it("Pickup keeps the restaurant's own details, and its note says the line instead of a dash", async () => {
      await showOrderPage(erase(heldOrder()), lang)

      const pickup = section(words.pickup)
      expect(valueOf(pickup, words.notes)).toBe(words.erased)
      expect(within(pickup).getByText('Ermou 120, Volos')).toBeInTheDocument()
      expect(within(pickup).getByText('+302421012345')).toBeInTheDocument()
    })

    it('offers no product report, whose items are gone, and still shows the ones already sent', async () => {
      ;(fetchDeliveryProductReports as jest.Mock).mockResolvedValue([
        {
          id: 'report-1',
          kind: 'WRONG_ITEM',
          itemName: 'Souvlaki',
          note: null,
          createdAt: '2026-05-01T20:30:00.000Z',
          resolved: false,
          resolvedAt: null,
        },
      ])
      await showOrderPage(erase(heldOrder()), lang)

      expect(await screen.findByRole('list', { name: words.sentReports })).toHaveTextContent('Souvlaki')
      expect(screen.queryByRole('button', { name: words.report })).not.toBeInTheDocument()
    })

    it('a complaint about the rider, which needs no customer, is still offered', async () => {
      await showOrderPage(erase(heldOrder()), lang)

      expect(await screen.findByRole('button', { name: words.complain })).toBeInTheDocument()
    })

    it('a leg that was never sent is named, with nothing to pick, price or send', async () => {
      const leg = erase(legFixture('del-1', 1, { status: 'DROPPED_OFF' }))
      ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs: [leg], missingLegNumbers: [2] })
      const { container } = await showOrderPage(leg, lang)

      const legs = await screen.findByTestId('order-legs')
      expect(within(legs).getByText(words.neverSent)).toBeInTheDocument()
      expect(within(legs).queryByRole('radio')).not.toBeInTheDocument()
      expect(within(legs).queryByRole('button')).not.toBeInTheDocument()
      expect(requestQuote).not.toHaveBeenCalled()
      expect(createDelivery).not.toHaveBeenCalled()
      expectNoHoles(container)
    })

    it('the admin view of this page says it in one row, in place of the name, business, phone and notes', async () => {
      ;(getManualRequestApiMode as jest.Mock).mockReturnValue('admin')
      await showOrderPage(
        adminOrder({
          customerErasedAt: ERASED_AT,
          dropoffName: '',
          dropoffPhoneNumber: '',
          dropoffBusinessName: null,
          dropoffNotes: null,
        }),
        lang,
      )

      const dropoff = section(words.dropoff)
      expect(valueOf(dropoff, words.name)).toBe(words.erased)
      expect(labelsOf(dropoff)).not.toContain(words.customerRows[1])
      expect(labelsOf(dropoff)).not.toContain(words.notes)
      // The pickup note is erased too: its row says the line, not a dash.
      expect(valueOf(section(words.pickup), words.notes)).toBe(words.erased)
    })
  })
})

function adminOrder(overrides: Partial<ManualRequestDeliveryDto> = {}): ManualRequestDeliveryDto {
  return {
    id: 'del-1',
    status: 'DROPPED_OFF',
    pickupName: 'Nosh',
    pickupPhoneNumber: '+302421012345',
    pickupBusinessName: 'Nosh',
    pickupNotes: null,
    pickupLocationId: 'loc-p',
    pickupReadyAt: null,
    pickupDeadlineAt: null,
    dropoffName: 'Vassilis Spanoulis',
    dropoffPhoneNumber: '+306911223344',
    dropoffBusinessName: 'Spanoulis Books',
    dropoffNotes: 'Ring twice',
    dropoffLocationId: 'loc-d',
    dropoffReadyAt: null,
    dropoffEta: null,
    dropoffDeadlineAt: null,
    deliverableAction: 'MEET_AT_DOOR',
    undeliverableAction: null,
    currencyCode: 'EUR',
    totalCost: 356,
    pay: 300,
    fee: 356,
    deliveryQuoteId: 'quote-1',
    courierId: null,
    partnerId: null,
    orderReference: 'ORD-77',
    createdAt: '2026-05-01T18:00:00.000Z',
    updatedAt: '2026-05-01T18:40:00.000Z',
    ...overrides,
  }
}

// Only a delivered order shows the product report, but a cancelled or failed one loses its customer too.
it.each(['CANCELED', 'FAILED'])('AC-5: an erased order that ended as %s says it on both pages', async (status) => {
  const order = erase(heldOrder({ status }))
  const list = showMyOrders([order])
  expect(screen.getByText(WORDS.en.erased)).toBeInTheDocument()
  list.unmount()

  await showOrderPage(order)
  expect(within(section('Dropoff')).getByText(WORDS.en.erased)).toBeInTheDocument()
})

// `customerErasedAt` null: the customer is still held. Absent: a server older than this spec.
describe.each<[string, Partial<PartnerDeliveryDto>]>([
  ['an ordinary order (customerErasedAt null)', { customerErasedAt: null }],
  ["an older server's answer (no customerErasedAt)", {}],
])('AC-5: %s looks as before', (_name, field) => {
  afterEach(() => {
    expect(screen.queryByText(new RegExp(WORDS.en.erased))).not.toBeInTheDocument()
  })

  it('My Orders names the customer and the address', () => {
    showMyOrders([heldOrder(field)])

    const dropoff = screen.getByText('Dropoff').parentElement as HTMLElement
    expect(Array.from(dropoff.children).map((line) => line.textContent)).toEqual([
      'Dropoff',
      'Vassilis Spanoulis',
      'Iasonos 80, Volos',
    ])
  })

  it('My Orders still shows a dash for a held customer with no address', () => {
    const order = heldOrder(field)
    // Clear every address part (row 325 builds the address from parts when formattedAddress is empty).
    showMyOrders([
      withoutTown({
        ...order,
        dropoff: {
          ...order.dropoff!,
          formattedAddress: null,
          addressLine1: null,
          street: null,
          houseNumber: null,
          zipCode: null,
          state: null,
        },
      }),
    ])

    expect(screen.getByText('Dropoff').parentElement?.lastElementChild?.textContent).toBe('—')
  })

  it('My Orders shows no Dropoff at all when the answer has none', () => {
    showMyOrders([withoutDropoff(heldOrder(field))])

    expect(screen.getByText('Pickup')).toBeInTheDocument()
    expect(screen.queryByText('Dropoff')).not.toBeInTheDocument()
  })

  it("the legs' card names the customer, or nobody when the answer has no drop off", () => {
    const legs = [1, 2].map((number) => legFixture(`del-${number}`, number, { status: 'DROPPED_OFF', ...field }))
    const list = showMyOrders(legs)
    expect(screen.getByText(/Vassilis Spanoulis/).textContent).toBe('Vassilis Spanoulis · Iasonos 80, Volos')
    list.unmount()

    showMyOrders(legs.map(withoutDropoff))
    expect(screen.getByTestId('order-legs-card')).not.toHaveTextContent('Spanoulis')
  })

  it("the order's page shows every detail, the pickup note and the product report", async () => {
    await showOrderPage(heldOrder(field))

    const dropoff = section('Dropoff')
    expect(valueOf(dropoff, 'Recipient')).toBe('Vassilis Spanoulis')
    expect(valueOf(dropoff, 'Phone')).toBe('+306911223344')
    expect(valueOf(dropoff, 'Floor')).toBe('4')
    expect(valueOf(dropoff, 'Doorbell')).toBe('Spanoulis')
    expect(within(dropoff).getByText('Iasonos 80, Volos')).toBeInTheDocument()
    expect(valueOf(section('Pickup'), 'Notes')).toBe('Bag for Spanoulis')
    expect(screen.getByRole('button', { name: 'Report a product' })).toBeInTheDocument()
  })

  it('a pickup with no note still reads as a dash', async () => {
    const order = heldOrder(field)
    await showOrderPage({ ...order, pickup: { ...order.pickup!, pickupNotes: null } })

    expect(valueOf(section('Pickup'), 'Notes')).toBe('—')
  })

  it('a leg that was never sent can still be priced and sent', async () => {
    const leg = legFixture('del-1', 1, { status: 'DROPPED_OFF', ...field })
    ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs: [leg], missingLegNumbers: [2] })
    await showOrderPage(leg)

    const missing = await screen.findByTestId('missing-leg-2')
    expect(within(missing).getAllByRole('radio')).toHaveLength(3)
    expect(within(missing).getByRole('button', { name: WORDS.en.retry })).toBeInTheDocument()
  })

  it('the admin view keeps its rows', async () => {
    ;(getManualRequestApiMode as jest.Mock).mockReturnValue('admin')
    await showOrderPage(adminOrder(field as Partial<ManualRequestDeliveryDto>))

    const dropoff = section('Dropoff')
    expect(valueOf(dropoff, 'Name')).toBe('Vassilis Spanoulis')
    expect(valueOf(dropoff, 'Business')).toBe('Spanoulis Books')
    expect(valueOf(dropoff, 'Phone')).toBe('+306911223344')
    expect(valueOf(dropoff, 'Notes')).toBe('Ring twice')
    expect(valueOf(section('Pickup'), 'Notes')).toBe('—')
  })
})
