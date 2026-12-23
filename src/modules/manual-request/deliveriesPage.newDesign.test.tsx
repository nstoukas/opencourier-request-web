// Spec 0096, slice 1: My Orders in the new design (AC-3 to AC-10) and the status words (AC-25).
import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveriesPage from '../../pages/manual-request/deliveries/index'
import { StatusBadge, Toaster } from '../../admin-web-components'
import {
  fetchPartnerDelivery,
  useCancelManualRequestDeliveryMutation,
  useListManualRequestDeliveriesQuery,
  useUpdateManualRequestDeliveryMutation,
  useWaitRecordQuery,
} from '../../api/manualRequestApi'
import { createI18n } from '../../i18n/createI18n'
import { NO_ANSWER_CODE, TOO_MANY_REQUESTS_CODE } from '../../i18n/serverText'
import { legFixture } from '../legs/legFixtures'
import type { PartnerDeliveryDto } from './types'
import { answeringAsAsked } from '../../test-utils/listAnswer'

// My Orders reads its tab from the address (spec 0097): here the bare one, In progress.
jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, pathname: '/manual-request/deliveries' }) }))
jest.mock('next/head', () => ({ __esModule: true, default: () => null }))
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))

jest.mock('../../api/manualRequestApi', () => ({
  fetchPartnerDelivery: jest.fn(),
  cancelDelivery: jest.fn(),
  delayDeliveryReady: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
  useListManualRequestDeliveriesQuery: jest.fn(),
  useUpdateManualRequestDeliveryMutation: jest.fn(),
  useCancelManualRequestDeliveryMutation: jest.fn(),
  useWaitRecordQuery: jest.fn(),
}))

const refetch = jest.fn()
const update = jest.fn()
const cancel = jest.fn()

// A single order (not a leg) as the list answers it.
function order(id: string, overrides: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  return legFixture(id, 1, {
    status: 'ACCEPTED',
    legNumber: null,
    legCount: null,
    orderReference: `REF-${id}`,
    dropoffEta: '2026-11-21T10:45:00.000Z',
    createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    ...overrides,
  })
}

function answer(value: Record<string, unknown>) {
  ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
    data: undefined,
    isLoading: false,
    error: undefined,
    refetch,
    ...value,
  }))
}

const list = (data: PartnerDeliveryDto[], pagination: Record<string, unknown> = { currentPage: 1, totalPages: 1 }) => ({
  data,
  pagination,
  historyDays: 30,
})

function page(lang: 'en' | 'el' = 'en') {
  return (
    <I18nextProvider i18n={createI18n(lang)}>
      <DeliveriesPage />
      <Toaster />
    </I18nextProvider>
  )
}

// The card a code stands on.
const cardOf = (code: string) =>
  screen.getByText(code, { selector: '[data-testid="order-code"]' }).closest('h2')!.parentElement!.parentElement!

beforeEach(() => {
  jest.resetAllMocks()
  ;(useWaitRecordQuery as jest.Mock).mockReturnValue({ data: undefined, isLoading: false, refetch: jest.fn() })
  ;(useUpdateManualRequestDeliveryMutation as jest.Mock).mockReturnValue([update, { isLoading: false }])
  ;(useCancelManualRequestDeliveryMutation as jest.Mock).mockReturnValue([cancel, { isLoading: false }])
})

describe('AC-3: a list that failed or could not refresh', () => {
  const TITLE = 'Your orders did not load'
  const CONNECTION = 'Check your connection and try again.'

  it('shows the title, the connection line when the server said nothing, and Try again, which reads again', () => {
    answer({ error: Object.assign(new Error('Backend unreachable.'), { code: NO_ANSWER_CODE }) })
    render(page())

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(TITLE)
    expect(alert).toHaveTextContent(CONNECTION)
    expect(screen.queryByText('Backend unreachable.')).not.toBeInTheDocument()
    expect(screen.queryByText('Nothing in progress')).not.toBeInTheDocument()
    expect(refetch).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it("shows the server's sentence in place of the connection line when there is one", () => {
    answer({ error: Object.assign(new Error('Throttled'), { code: TOO_MANY_REQUESTS_CODE, statusCode: 429 }) })
    render(page())

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(TITLE)
    expect(alert).toHaveTextContent('Too many requests. Wait a minute and try again.')
    expect(alert).not.toHaveTextContent(CONNECTION)
  })

  it('a failed refresh keeps the cards and says so in a status box, not as a failed page', () => {
    answer({ data: list([order('del-keep-000001')]), error: new Error('poll failed') })
    render(page())

    expect(cardOf('#000001')).toBeInTheDocument()
    expect(screen.getByText(/Could not refresh/).closest('[role="status"]')).toHaveTextContent(
      'Could not refresh the list just now. It tries again in 30 seconds.',
    )
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })
})

describe('AC-4: twenty a page', () => {
  it('has Previous, "Page 1 of 6" and Next, and Next asks for the next page of 20', () => {
    answer({ data: list([order('del-a-000001')], { currentPage: 1, totalPages: 6, nextPage: 2, prevPage: null }) })
    render(page())

    const nav = screen.getByRole('navigation', { name: 'Pages of the list' })
    expect(within(nav).getByText('Page 1 of 6')).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: 'Previous' })).toBeDisabled()
    fireEvent.click(within(nav).getByRole('button', { name: 'Next' }))
    expect(useListManualRequestDeliveriesQuery).toHaveBeenLastCalledWith({ state: 'open', search: '', page: 2, perPage: 20 })
  })

  it('Previous asks for the page before, and one page only has no buttons', () => {
    answer({ data: list([order('del-a-000001')], { currentPage: 3, totalPages: 6, nextPage: 4, prevPage: 2 }) })
    const view = render(page())
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(useListManualRequestDeliveriesQuery).toHaveBeenLastCalledWith({ state: 'open', search: '', page: 2, perPage: 20 })
    view.unmount()

    answer({ data: list([order('del-a-000001')]) })
    render(page())
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    expect(screen.queryByText(/^Page /)).not.toBeInTheDocument()
  })

  it("keeps the server's order, in one column, two from 768 px and three from 1280 px", () => {
    answer({ data: list([order('del-z-000002'), order('del-a-000001')]) })
    render(page())

    expect(screen.getAllByTestId('order-code').map((code) => code.textContent)).toEqual(['#000002', '#000001'])
    expect(cardOf('#000002').parentElement).toHaveClass('grid', 'md:grid-cols-2', 'xl:grid-cols-3')
  })
})

describe('AC-5: what a card says', () => {
  it.each(['DROPPED_OFF', 'CANCELED', 'FAILED'])('shows no estimated delivery on a %s order', (status) => {
    answer({ data: list([order('del-a-000001', { status })]) })
    render(page())
    expect(cardOf('#000001')).not.toHaveTextContent('Estimated delivery')
    expect(cardOf('#000001')).toHaveTextContent('Placed:')
  })

  it('shows the estimate, cost, time placed, customer and own reference on an open order, and no pickup', () => {
    answer({ data: list([order('del-a-000001')]) })
    render(page())

    const card = cardOf('#000001')
    expect(card).toHaveTextContent('Estimated delivery:')
    expect(card).toHaveTextContent('Cost: €3.56')
    expect(card).toHaveTextContent('Placed:')
    expect(card).toHaveTextContent('Vassilis Spanoulis')
    expect(card).toHaveTextContent('Iasonos 80, Volos')
    expect(card).toHaveTextContent('Your reference: REF-del-a-000001')
    // The pickup is the restaurant itself.
    expect(card).not.toHaveTextContent('Nosh')
    expect(card).not.toHaveTextContent('Ermou 120')
    expect(card).not.toHaveTextContent('Pickup')
  })

  it('shows no reference line without one, and says when the customer is erased', () => {
    answer({
      data: list([
        order('del-a-000001', {
          orderReference: null as unknown as string,
          status: 'DROPPED_OFF',
          customerErasedAt: '2026-12-01T02:00:00.000Z',
          dropoff: undefined,
        }),
      ]),
    })
    render(page())

    const card = cardOf('#000001')
    expect(card).toHaveTextContent('Customer details erased')
    expect(card).not.toHaveTextContent('Your reference')
    expect(card).not.toHaveTextContent('Spanoulis')
  })
})

describe("AC-6: a card's buttons", () => {
  it('offers View, Edit and Cancel while the order is on the way', () => {
    answer({ data: list([order('del-a-000001', { status: 'ON_THE_WAY' })]) })
    render(page())

    const card = within(cardOf('#000001'))
    expect(card.getByRole('link', { name: 'View #000001' })).toHaveAttribute('href', '/manual-request/del-a-000001/status')
    expect(card.getByRole('button', { name: 'Edit' })).toBeEnabled()
    expect(card.getByRole('button', { name: 'Cancel' })).toBeEnabled()
    // Outline buttons, not the red one.
    expect(card.getByRole('button', { name: 'Cancel' })).not.toHaveClass('bg-destructive')
  })

  it.each(['DROPPED_OFF', 'CANCELED', 'FAILED'])('offers only View once the order is %s', (status) => {
    answer({ data: list([order('del-a-000001', { status })]) })
    render(page())

    const card = within(cardOf('#000001'))
    expect(card.getByRole('link', { name: 'View #000001' })).toBeInTheDocument()
    expect(card.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(card.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
  })
})

describe('AC-7: one order in several boxes', () => {
  it('is one card with a row per leg: code, label, badge and a link to that leg', () => {
    answer({
      data: list([
        legFixture('del-leg-000001', 1, { status: 'ACCEPTED' }),
        legFixture('del-leg-000002', 2, { status: 'ON_THE_WAY' }),
      ]),
    })
    render(page())

    expect(screen.getAllByTestId('order-legs-card')).toHaveLength(1)
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    const expected = [
      ['#000001', 'Leg 1 of 2', 'Rider coming', 'del-leg-000001'],
      ['#000002', 'Leg 2 of 2', 'On its way', 'del-leg-000002'],
    ]
    expected.forEach(([code, label, badge, id], index) => {
      const row = within(rows[index]!)
      expect(row.getByTestId('leg-order-code')).toHaveTextContent(code!)
      expect(row.getByText(label!)).toBeInTheDocument()
      expect(row.getByText(badge!)).toHaveAttribute('data-status')
      expect(row.getByRole('link', { name: `View ${code}` })).toHaveAttribute('href', `/manual-request/${id}/status`)
    })
  })
})

describe('AC-8: an empty list', () => {
  it('says "Nothing in progress" and offers New order, which opens the order form', () => {
    answer({ data: list([]) })
    render(page())

    expect(screen.getByText('Nothing in progress')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New order' })).toHaveAttribute('href', '/manual-request')
  })

  it('says it in Greek too', () => {
    answer({ data: list([]) })
    render(page('el'))
    expect(screen.getByText('Καμία παραγγελία σε εξέλιξη')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Νέα παραγγελία' })).toHaveAttribute('href', '/manual-request')
  })
})

describe('AC-9: the wait record', () => {
  it('stands after the list and the page buttons', () => {
    answer({ data: list([order('del-a-000001')], { currentPage: 1, totalPages: 2, nextPage: 2 }) })
    render(page())

    const record = screen.getByTestId('wait-record')
    for (const before of [cardOf('#000001'), screen.getByRole('navigation', { name: 'Pages of the list' })]) {
      // DOCUMENT_POSITION_FOLLOWING: the record comes later in the page than `before`.
      expect(before.compareDocumentPosition(record) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })

  it('says which period pill is on with aria-pressed, and moves it on a tap', () => {
    answer({ data: list([]) })
    render(page())

    const pressed = () =>
      within(screen.getByTestId('wait-record'))
        .getAllByRole('button')
        .map((pill) => `${pill.textContent} ${pill.getAttribute('aria-pressed')}`)

    expect(pressed()).toEqual(['7 days false', '30 days true', '90 days false'])
    fireEvent.click(screen.getByRole('button', { name: '90 days' }))
    expect(pressed()).toEqual(['7 days false', '30 days false', '90 days true'])
    expect(useWaitRecordQuery).toHaveBeenLastCalledWith(90)
  })
})

describe('AC-10: what came of an edit or a cancel', () => {
  const full = order('del-a-000001')

  it('says so in a toast after a saved edit', async () => {
    answer({ data: list([full]) })
    ;(fetchPartnerDelivery as jest.Mock).mockResolvedValue(full)
    update.mockResolvedValue({})
    render(page())

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog')
    expect(screen.queryByText('Delivery updated.')).not.toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    // The toast's title is in the Toaster's own list, not a line of the page.
    await waitFor(() => expect(screen.getAllByText('Delivery updated.').length).toBeGreaterThan(0))
    expect(screen.getAllByText('Delivery updated.')[0]!.closest('ol')).not.toBeNull()
  })

  it('says so in a toast after a cancel', async () => {
    answer({ data: list([full]) })
    cancel.mockResolvedValue({})
    render(page())

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /Cancel delivery/i }))

    await waitFor(() => expect(screen.getAllByText('Delivery cancelled.').length).toBeGreaterThan(0))
    expect(screen.getAllByText('Delivery cancelled.')[0]!.closest('ol')).not.toBeNull()
  })

  it('an Edit that cannot load says why in an alert on its own card only, and it goes at the next try', async () => {
    answer({ data: list([order('del-a-000001'), order('del-b-000002')]) })
    ;(fetchPartnerDelivery as jest.Mock).mockRejectedValueOnce(
      Object.assign(new Error('gone'), { code: NO_ANSWER_CODE }),
    )
    render(page())

    fireEvent.click(within(cardOf('#000002')).getByRole('button', { name: 'Edit' }))

    const alert = await within(cardOf('#000002')).findByRole('alert')
    expect(alert).toHaveTextContent('Failed to load delivery details.')
    expect(within(cardOf('#000001')).queryByRole('alert')).not.toBeInTheDocument()

    // The next try, here on the other card, takes it away at once, before any answer.
    ;(fetchPartnerDelivery as jest.Mock).mockReturnValueOnce(new Promise(() => undefined))
    fireEvent.click(within(cardOf('#000001')).getByRole('button', { name: 'Edit' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('AC-25: the status words, in both languages', () => {
  it.each([
    ['CREATED', 'Looking for a rider', 'Αναζήτηση διανομέα'],
    ['ASSIGNING_COURIER', 'Looking for a rider', 'Αναζήτηση διανομέα'],
    ['ACCEPTED', 'Rider coming', 'Ο διανομέας έρχεται'],
    ['DISPATCHED', 'Rider coming', 'Ο διανομέας έρχεται'],
    ['COURIER_ARRIVED_AT_PICKUP_LOCATION', 'Rider at your shop', 'Ο διανομέας είναι στο κατάστημα'],
    ['PICKED_UP', 'On its way', 'Καθ’ οδόν'],
    ['ON_THE_WAY', 'On its way', 'Καθ’ οδόν'],
    ['COURIER_ARRIVED_AT_DROPOFF_LOCATION', "At the customer's door", 'Στην πόρτα του πελάτη'],
    ['DROPPED_OFF', 'Delivered', 'Παραδόθηκε'],
    ['CANCELED', 'Cancelled', 'Ακυρώθηκε'],
    ['FAILED', 'Not delivered', 'Δεν παραδόθηκε'],
  ])('%s reads "%s" and "%s"', (status, en, el) => {
    for (const [lang, words] of [['en', en], ['el', el]] as const) {
      const view = render(
        <I18nextProvider i18n={createI18n(lang)}>
          <StatusBadge status={status} />
        </I18nextProvider>,
      )
      expect(view.container.textContent).toBe(words)
      view.unmount()
    }
  })
})
