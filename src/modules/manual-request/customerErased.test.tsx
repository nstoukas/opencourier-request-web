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
  useWaitRecordQuery,
} from '../../api/manualRequestApi'
import { fetchOrderComplaints } from '../../api/complaintsApi'
import { createI18n } from '../../i18n/createI18n'
import { legFixture } from '../legs/legFixtures'
import type { PartnerDeliveryDto } from './types'

const mockRouter = { query: { deliveryId: 'del-1' } as Record<string, string> }
import { answeringAsAsked } from '../../test-utils/listAnswer'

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
  useWaitRecordQuery: jest.fn(),
}))

jest.mock('../../api/complaintsApi', () => ({
  ...jest.requireActual('../../api/complaintsApi'),
  fetchOrderComplaints: jest.fn(),
}))

type Lang = 'en' | 'el'

const ERASED_AT = '2026-12-01T02:00:00.000Z'

// Written out here, not read from the language files, so a changed wording fails.
const WORDS = {
  en: {
    erased: 'Customer details erased',
    pickup: 'Pickup',
    customer: 'Customer',
    pickupNote: 'Pickup note',
    customerRows: ['Floor', 'Doorbell', 'Note', 'Note as first sent'],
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
    customer: 'Πελάτης',
    pickupNote: 'Σημείωση παραλαβής',
    customerRows: ['Όροφος', 'Κουδούνι', 'Σημείωση', 'Σημείωση όπως στάλθηκε αρχικά'],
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
  ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
    data: { data: orders, pagination: { currentPage: 1, totalPages: 1 }, historyDays: 365 },
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  }))
  return show(<DeliveriesPage />, lang)
}

// The order's page. It waits for the reads an ended order starts, so nothing lands after the test looked.
async function showOrderPage(order: PartnerDeliveryDto, lang: Lang = 'en') {
  ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue({
    data: order,
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  })
  const view = show(<DeliveryStatusPage />, lang)
  await waitFor(() => expect(fetchOrderComplaints).toHaveBeenCalled())
  return view
}

// The block under a single order's code and badge: who it is for and where (spec 0096, AC-5: no "Dropoff" label).
function listCustomerBlock(): HTMLElement {
  return screen.getByTestId('order-code').closest('h2')!.parentElement!.nextElementSibling as HTMLElement
}

const linesOf = (block: HTMLElement) => Array.from(block.children).map((line) => line.textContent)

// The section of the order's page under this heading.
function section(heading: string): HTMLElement {
  const found = screen.getByRole('heading', { name: heading }).closest('section')
  if (!found) throw new Error(`no section under "${heading}"`)
  return found
}

// The closed More box of the order's page (spec 0096, AC-20), where the pickup's details are.
const more = () => screen.getByTestId('order-more')

// The value beside a label in a section's list.
const valueOf = (within_: HTMLElement, label: string) =>
  within(within_).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent

const labelsOf = (within_: HTMLElement) => Array.from(within_.querySelectorAll('dt')).map((dt) => dt.textContent)

// AC-5: never a blank, "undefined" or "null" where the customer was.
function expectNoHoles(container: HTMLElement) {
  expect(container.textContent).not.toMatch(/undefined|null|NaN|Invalid Date|\[object/)
  // aria-hidden: the steps' marks and lines are drawings, with no words on purpose.
  // The search's status box of My Orders is empty on purpose until there is a result to say (spec 0097, AC-15).
  container.querySelectorAll('p:not([role="status"][aria-label]), dd, li, span:not([aria-hidden])').forEach((element) => {
    if (element.children.length === 0) expect(element.textContent?.trim()).not.toBe('')
  })
}

beforeEach(() => {
  jest.resetAllMocks()
  mockRouter.query = { deliveryId: 'del-1' }
  ;(useWaitRecordQuery as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, refetch: jest.fn() })
  ;(fetchDeliveryProductReports as jest.Mock).mockResolvedValue([])
  ;(fetchOrderComplaints as jest.Mock).mockResolvedValue([])
})

describe.each<Lang>(['en', 'el'])('an order whose customer was erased (spec 0078, AC-5), in %s', (lang) => {
  const words = WORDS[lang]

  describe('My Orders', () => {
    it('says so where the customer stands, with the town when the answer has one', () => {
      const { container } = showMyOrders([erase(heldOrder())], lang)

      const dropoff = listCustomerBlock()
      expect(Array.from(dropoff.children).map((line) => line.textContent)).toEqual([words.erased, 'Volos'])
      expectNoHoles(container)
    })

    it('says so when the answer has no drop off at all, as the list is today', () => {
      const { container } = showMyOrders([withoutDropoff(erase(heldOrder()))], lang)

      const dropoff = listCustomerBlock()
      expect(Array.from(dropoff.children).map((line) => line.textContent)).toEqual([words.erased])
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
      // The customer and the town are two lines of one block.
      const block = within(card).getByText(words.erased).parentElement!
      expect(linesOf(block)).toEqual(townShown ? [words.erased, 'Volos'] : [words.erased])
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
      expect(linesOf(within(card).getByText(words.erased).parentElement!)).toEqual([words.erased, 'Volos'])
      expect(card).not.toHaveTextContent('Spanoulis')
      list.unmount()

      showMyOrders(legs.map(withoutDropoff), lang)
      expect(within(screen.getByTestId('order-legs-card')).getByText(words.erased)).toBeInTheDocument()
    })

    it('with no town left there is no dash after the line, on an order or on the card of legs', () => {
      const single = showMyOrders([withoutTown(erase(heldOrder()))], lang)
      const dropoff = listCustomerBlock()
      expect(Array.from(dropoff.children).map((line) => line.textContent)).toEqual([words.erased])
      single.unmount()

      showMyOrders(
        [1, 2].map((number) => withoutTown(erase(legFixture(`del-${number}`, number, { status: 'DROPPED_OFF' })))),
        lang,
      )
      const card = screen.getByTestId('order-legs-card')
      expect(linesOf(within(card).getByText(words.erased).parentElement!)).toEqual([words.erased])
    })
  })

  describe("the order's page", () => {
    it('Customer holds only the line and the town, with no row or phone link for a detail that is gone', async () => {
      const { container } = await showOrderPage(erase(heldOrder()), lang)

      const customer = section(words.customer)
      expect(Array.from(customer.children).map((line) => line.textContent)).toEqual([words.customer, words.erased, 'Volos'])
      for (const label of words.customerRows) expect(within(customer).queryByText(label)).not.toBeInTheDocument()
      // AC-18: nothing to call.
      expect(within(customer).queryByRole('link')).not.toBeInTheDocument()
      expect(container.querySelector('a[href^="tel:"]')).toBeNull()
      expectNoHoles(container)
    })

    it('Customer holds the line alone when no town is left, with no dash under it', async () => {
      await showOrderPage(withoutTown(erase(heldOrder())), lang)

      expect(Array.from(section(words.customer).children).map((line) => line.textContent)).toEqual([
        words.customer,
        words.erased,
      ])
    })

    it("Pickup keeps the restaurant's own details, and its note says the line instead of a dash", async () => {
      await showOrderPage(erase(heldOrder()), lang)

      expect(valueOf(more(), words.pickupNote)).toBe(words.erased)
      expect(valueOf(more(), words.pickup)).toContain('Ermou 120, Volos')
      expect(more()).toHaveTextContent('+302421012345')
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
  })
})

// Only a delivered order shows the product report, but a cancelled or failed one loses its customer too.
it.each(['CANCELED', 'FAILED'])('AC-5: an erased order that ended as %s says it on both pages', async (status) => {
  const order = erase(heldOrder({ status }))
  const list = showMyOrders([order])
  expect(screen.getByText(WORDS.en.erased)).toBeInTheDocument()
  list.unmount()

  await showOrderPage(order)
  expect(within(section('Customer')).getByText(WORDS.en.erased)).toBeInTheDocument()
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

    const dropoff = listCustomerBlock()
    expect(Array.from(dropoff.children).map((line) => line.textContent)).toEqual([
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

    expect(listCustomerBlock().lastElementChild?.textContent).toBe('—')
  })

  it('My Orders shows no customer at all when the answer has no drop off', () => {
    const { container } = showMyOrders([withoutDropoff(heldOrder(field))])

    expect(screen.getByTestId('order-code')).toBeInTheDocument()
    expect(container).not.toHaveTextContent('Spanoulis')
    expect(container).not.toHaveTextContent('Iasonos')
    expect(container).not.toHaveTextContent('—')
  })

  it("the legs' card names the customer, or nobody when the answer has no drop off", () => {
    const legs = [1, 2].map((number) => legFixture(`del-${number}`, number, { status: 'DROPPED_OFF', ...field }))
    const list = showMyOrders(legs)
    expect(linesOf(screen.getByText('Vassilis Spanoulis').parentElement!)).toEqual(['Vassilis Spanoulis', 'Iasonos 80, Volos'])
    list.unmount()

    showMyOrders(legs.map(withoutDropoff))
    expect(screen.getByTestId('order-legs-card')).not.toHaveTextContent('Spanoulis')
  })

  it("the order's page shows every detail, the pickup note and the product report", async () => {
    await showOrderPage(heldOrder(field))

    const customer = section('Customer')
    expect(within(customer).getByText('Vassilis Spanoulis', { selector: 'p' })).toBeInTheDocument()
    expect(within(customer).getByRole('link', { name: '+306911223344' })).toHaveAttribute('href', 'tel:+306911223344')
    expect(valueOf(customer, 'Floor')).toBe('4')
    expect(valueOf(customer, 'Doorbell')).toBe('Spanoulis')
    expect(within(customer).getByText('Iasonos 80, Volos')).toBeInTheDocument()
    expect(valueOf(more(), 'Pickup note')).toBe('Bag for Spanoulis')
    expect(screen.getByRole('button', { name: 'Report a product' })).toBeInTheDocument()
  })

  it('a drop off with a business is headed by the business, the person named under it', async () => {
    const order = heldOrder(field)
    await showOrderPage({ ...order, dropoff: { ...order.dropoff!, dropoffBusinessName: 'Spanoulis Books' } })

    const customer = section('Customer')
    const business = within(customer).getByText('Spanoulis Books')
    expect(business.nextElementSibling).toHaveTextContent('Vassilis Spanoulis')
  })

  it('a pickup with no note has no note line (AC-20: an empty value is left out)', async () => {
    const order = heldOrder(field)
    await showOrderPage({ ...order, pickup: { ...order.pickup!, pickupNotes: null } })

    expect(within(more()).queryByText('Pickup note')).not.toBeInTheDocument()
    expect(valueOf(more(), 'Pickup')).toContain('Ermou 120, Volos')
  })

  it('a leg that was never sent can still be priced and sent', async () => {
    const leg = legFixture('del-1', 1, { status: 'DROPPED_OFF', ...field })
    ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs: [leg], missingLegNumbers: [2] })
    await showOrderPage(leg)

    const missing = await screen.findByTestId('missing-leg-2')
    expect(within(missing).getAllByRole('radio')).toHaveLength(3)
    expect(within(missing).getByRole('button', { name: WORDS.en.retry })).toBeInTheDocument()
  })
})
