// Spec 0096 (AC-11 to AC-22, AC-31): an order's own page in the new design. The real page with the real polling,
// ready, cancel and chat code; only `fetch` (the partner proxy), Next's router, head and link, and the clock that
// stamps "Updated" are faked.
// (Not under src/pages/: Next.js would treat it as a route.)
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { dropFocusWhenDisabled } from '../../test-utils/chromeFocus'
import { shownSteps, stepNamed } from '../../test-utils/orderPageDom'
import { formatDateTime, formatTime } from '../../utils/format'
import { orderCodeOf } from '../../utils/orderCode'
import { serverNow } from '../../utils/serverClock'
import { DispatchChatProvider } from '../chat/DispatchChatProvider'
import { MessageDispatch } from '../chat/MessageDispatch'
import { legFixture } from '../legs/legFixtures'
import type { PartnerDeliveryDto } from './types'

const mockRouter = { query: { deliveryId: 'del-1' } as Record<string, string> }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))
jest.mock('next/head', () => ({ __esModule: true, default: () => null }))
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
jest.mock('../../utils/serverClock', () => ({
  ...jest.requireActual('../../utils/serverClock'),
  serverNow: jest.fn(),
}))

const clock = serverNow as jest.Mock

function order(overrides: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  return legFixture('del-1', 1, {
    status: 'ACCEPTED',
    createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    legNumber: null,
    legCount: null,
    ...overrides,
  })
}

// What the fake proxy answers. `read` is the order as it is now; a test changes it and lets the page read again.
let server: {
  read: PartnerDeliveryDto
  others: Record<string, PartnerDeliveryDto>
  failReads: boolean
  calls: { key: string; body: any }[]
}

function answer(status: number, body: unknown) {
  const text = JSON.stringify(body)
  return { ok: status < 300, status, statusText: '', text: async () => text, json: async () => body }
}

function installProxy() {
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace('/api/partner-proxy', '').split('?')[0]!
    const method = init?.method ?? 'GET'
    const key = `${method} ${path}`
    server.calls.push({ key, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined })
    if (key === 'GET /deliveries/del-1') {
      return server.failReads ? answer(500, { message: 'boom' }) : answer(200, { result: server.read })
    }
    const other = server.others[path.split('/')[2]!]
    if (method === 'GET' && other && path === `/deliveries/${other.id}`) return answer(200, { result: other })
    if (key === 'POST /deliveries/del-1/ready-delay') return answer(201, { result: server.read })
    if (key === 'POST /deliveries/del-1/food-ready') {
      server.read = { ...server.read, foodReadyAt: new Date().toISOString() }
      return answer(201, { result: server.read })
    }
    if (key === 'POST /deliveries/del-1/cancel') {
      server.read = { ...server.read, status: 'CANCELED', cancelledFromStatus: server.read.status }
      return answer(201, { result: server.read })
    }
    if (key === 'GET /deliveries/del-1/order-legs') {
      return answer(200, { result: { legs: [server.read], missingLegNumbers: [] } })
    }
    if (key === 'GET /chat/messages') return answer(200, { result: { messages: [] } })
    return answer(200, { result: [] })
  }) as unknown as typeof fetch
}

const originalFetch = global.fetch

beforeEach(() => {
  mockRouter.query = { deliveryId: 'del-1' }
  clock.mockReturnValue(Date.parse('2026-12-23T10:00:00.000Z'))
  server = { read: order(), others: {}, failReads: false, calls: [] }
  installProxy()
})

afterEach(() => {
  global.fetch = originalFetch
})

function page(lang: Language = 'en', chat = false) {
  const i18n = createI18n(lang)
  // focusPageHeading looks for the h1 inside #main, as the frame has it.
  return function Page() {
    return (
      <I18nextProvider i18n={i18n}>
        <DispatchChatProvider>
          {chat ? <MessageDispatch /> : null}
          <main id="main" tabIndex={-1}>
            <DeliveryStatusPage />
          </main>
        </DispatchChatProvider>
      </I18nextProvider>
    )
  }
}

async function open(overrides: Partial<PartnerDeliveryDto> = {}, lang: Language = 'en', chat = false) {
  server.read = order(overrides)
  const Page = page(lang, chat)
  const view = render(<Page />)
  await screen.findByTestId('order-more')
  return { ...view, again: () => view.rerender(<Page />) }
}

// The 30 second poll, without waiting: the page also reads when its tab comes back into view.
async function poll() {
  const reads = () => server.calls.filter((call) => call.key === 'GET /deliveries/del-1').length
  const before = reads()
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await waitFor(() => expect(reads()).toBe(before + 1))
}

const sentenceShown = () => screen.queryByTestId('next-sentence')?.textContent ?? null
const button = (name: string | RegExp) => screen.queryByRole('button', { name })
const heading = () => screen.getByRole('heading', { level: 1 })

// A click the way a keyboard or a mouse makes it: the button holds the focus, then is pressed.
function press(target: HTMLElement) {
  target.focus()
  fireEvent.click(target)
}

const CODE = orderCodeOf('del-1')

describe('AC-12: what happens next, one sentence from the status', () => {
  it.each([
    ['CREATED', 'We are looking for a rider.', 'Looking for a rider'],
    ['ASSIGNING_COURIER', 'We are looking for a rider.', 'Looking for a rider'],
    ['ACCEPTED', 'The rider is on the way to you. Have the order ready.', 'Rider coming'],
    ['DISPATCHED', 'The rider is on the way to you. Have the order ready.', 'Rider coming'],
    [
      'COURIER_ARRIVED_AT_PICKUP_LOCATION',
      `The rider is at your shop. Hand over the bag with code #${CODE}.`,
      'At your shop',
    ],
    ['PICKED_UP', 'The order is on its way to the customer.', 'Picked up'],
    ['ON_THE_WAY', 'The order is on its way to the customer.', 'Picked up'],
    ['COURIER_ARRIVED_AT_DROPOFF_LOCATION', "The rider is at the customer's door.", "At the customer's door"],
  ])('%s: its sentence, and its step marked as the current one', async (status, words, step) => {
    await open({ status })

    expect(sentenceShown()).toBe(words)
    expect(screen.getByTestId('next-sentence').closest('[role="status"]')).not.toBeNull()
    const current = screen.getByTestId('order-steps').querySelectorAll('[aria-current="step"]')
    expect(current).toHaveLength(1)
    expect(current[0]).toHaveTextContent(`${step}, now`)
  })

  it.each([
    ['DROPPED_OFF', 'Delivered. There is nothing you need to do.'],
    ['CANCELED', 'This order was cancelled.'],
    ['FAILED', 'This order was not delivered.'],
  ])('%s: its sentence, and no current step', async (status, words) => {
    await open({ status })

    expect(sentenceShown()).toBe(words)
    expect(screen.getByTestId('order-steps').querySelector('[aria-current]')).toBeNull()
  })

  it('a status the page does not know: no sentence and no steps, the status box still there', async () => {
    const { container } = await open({ status: 'SOMETHING_NEW' })

    expect(sentenceShown()).toBeNull()
    expect(screen.queryByTestId('order-steps')).not.toBeInTheDocument()
    expect(container.querySelector('[role="status"]')).not.toBeNull()
  })

  it('in Greek', async () => {
    await open({ status: 'ON_THE_WAY' }, 'el')

    expect(sentenceShown()).toBe('Η παραγγελία είναι καθ’ οδόν προς τον πελάτη.')
  })

  it('tells the restaurant to write the code on the bag before the pickup only', async () => {
    const first = await open({ status: 'COURIER_ARRIVED_AT_PICKUP_LOCATION' })
    expect(screen.getByText('Write the code on the bag.')).toBeInTheDocument()
    first.unmount()

    await open({ status: 'PICKED_UP' })
    expect(screen.queryByText('Write the code on the bag.')).not.toBeInTheDocument()
  })

  it('a cancelled order an admin moved to Failed still shows who asked and the charge', async () => {
    await open({
      status: 'FAILED',
      cancelledBy: 'RESTAURANT',
      cancelledFromStatus: 'ACCEPTED',
      cancelledAt: '2026-12-23T09:00:00.000Z',
      partnerCharge: { amount: 356, currencyCode: 'EUR', reason: 'CANCELLATION' },
    })

    expect(sentenceShown()).toBe('This order was not delivered.')
    expect(screen.getByTestId('cancelled-by')).toBeInTheDocument()
    expect(screen.getByTestId('cancel-charge')).toHaveTextContent('€3.56')
  })

  it("shows the rider's report at any status", async () => {
    await open({ status: 'ON_THE_WAY', undeliverableReason: 'Nobody answers' })

    expect(screen.getByTestId('rider-report')).toHaveTextContent('The rider reported: Nobody answers')
  })
})

describe('AC-13: the steps', () => {
  const names = () => shownSteps().map((step) => step.words)

  it('cancelled from At your shop: three done steps and a red one with its time', async () => {
    const cancelledAt = new Date().toISOString()
    await open({ status: 'CANCELED', cancelledFromStatus: 'COURIER_ARRIVED_AT_PICKUP_LOCATION', cancelledAt })

    expect(names()).toEqual(['Looking for a rider, done', 'Rider coming, done', 'At your shop, done', 'Cancelled, failed'])
    expect(stepNamed('Cancelled')).toMatchObject({ state: 'failed', time: formatTime(cancelledAt, 'en') })
    // Never by colour alone: the words above say it, and the name is red.
    expect(screen.getByText('Cancelled', { selector: 'li span' })).toHaveClass('text-destructive')
  })

  it('cancelled with no from status: one done step, then Cancelled', async () => {
    await open({ status: 'CANCELED', cancelledFromStatus: null })

    expect(names()).toEqual(['Looking for a rider, done', 'Cancelled, failed'])
  })

  it('a step still to come says nothing after its name', async () => {
    await open({ status: 'ACCEPTED' })

    expect(names()).toEqual([
      'Looking for a rider, done',
      'Rider coming, now',
      'At your shop',
      'Picked up',
      "At the customer's door",
      'Delivered',
    ])
  })

  it.each(['en', 'el'] as const)("a step of today shows the time alone, one of another day the day too (%s)", async (lang) => {
    const today = new Date().toISOString()
    const before = new Date(Date.now() - 3 * 24 * 60 * 60_000).toISOString()
    await open({ status: 'DROPPED_OFF', createdAt: before, pickupReadyAt: today, dropoffReadyAt: before }, lang)

    const times = shownSteps().map((step) => step.time)
    expect(times).toEqual([formatDateTime(before, lang), null, null, formatTime(today, lang), null, formatDateTime(before, lang)])
    expect(formatDateTime(before, lang)).not.toBe(formatTime(before, lang))
  })

  it('shows no pickup time before the pickup, though pickupReadyAt is set', async () => {
    await open({ status: 'ACCEPTED', pickupReadyAt: '2026-12-23T09:40:00.000Z' })

    expect(stepNamed('Picked up')?.time).toBeNull()
  })
})

describe('AC-14: the buttons that fit the moment', () => {
  it.each(['CREATED', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION'])(
    '%s: Edit, Cancel and Message dispatch',
    async (status) => {
      await open({ status })

      expect(button('Edit')).toBeInTheDocument()
      expect(button('Cancel delivery')).toBeInTheDocument()
      expect(button('Message dispatch')).toBeInTheDocument()
    },
  )

  it.each(['DROPPED_OFF', 'CANCELED', 'FAILED'])('%s: no Edit and no Cancel, Message dispatch stays', async (status) => {
    await open({ status })

    expect(button('Edit')).not.toBeInTheDocument()
    expect(button('Cancel delivery')).not.toBeInTheDocument()
    expect(button('Message dispatch')).toBeInTheDocument()
  })

  it('a leg has no Edit, and keeps Cancel', async () => {
    await open({ legNumber: 1, legCount: 2 })

    expect(button('Edit')).not.toBeInTheDocument()
    expect(button('Cancel delivery')).toBeInTheDocument()
  })

  it('after Food ready takes its own button away, the focus is on the page heading', async () => {
    await open()

    press(screen.getByRole('button', { name: 'Food ready' }))

    await waitFor(() => expect(button('Food ready')).not.toBeInTheDocument())
    await waitFor(() => expect(heading()).toHaveFocus())
  })

  // Row 392: the button stays, so the keyboard stays on it. jsdom is made to drop a disabled button's focus, as Chrome does.
  it('+5 keeps the focus while it is sent and after the answer', async () => {
    const stopChromeFocus = dropFocusWhenDisabled()
    await open()
    const five = screen.getByRole('button', { name: '+5' })
    const reads = () => server.calls.filter((call) => call.key === 'POST /deliveries/del-1/ready-delay').length

    await act(async () => press(five))

    await waitFor(() => expect(five).toHaveAttribute('aria-disabled', 'false'))
    expect(reads()).toBe(1)
    expect(five).not.toBeDisabled()
    expect(five).toHaveFocus()
    stopChromeFocus()
  })

  it('after a cancel takes the Cancel button away, the focus is on the page heading', async () => {
    await open({ status: 'ASSIGNING_COURIER' })

    press(screen.getByRole('button', { name: 'Cancel delivery' }))
    press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel delivery' }))

    await waitFor(() => expect(button('Cancel delivery')).not.toBeInTheDocument())
    await waitFor(() => expect(heading()).toHaveFocus())
  })

  it('"Keep it" gives the focus back to Cancel; a poll that then ends the order moves nothing', async () => {
    await open()
    const cancel = screen.getByRole('button', { name: 'Cancel delivery' })

    press(cancel)
    press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keep it' }))
    await waitFor(() => expect(cancel).toHaveFocus())

    server.read = order({ status: 'DROPPED_OFF' })
    await poll()
    await waitFor(() => expect(button('Cancel delivery')).not.toBeInTheDocument())

    // The button went on its own, so the page does not jump to its top while somebody reads it.
    expect(heading()).not.toHaveFocus()
    expect(document.body).toHaveFocus()
  })

  it('the cancel dialog puts the action first and Keep it under it (AC-32)', async () => {
    await open()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))

    const names = within(screen.getByRole('alertdialog'))
      .getAllByRole('button')
      .map((el) => el.textContent)
    expect(names).toEqual(['Cancel delivery', 'Keep it'])
  })

  it('an open cancel dialog is gone when the page moves to another order', async () => {
    server.others = { 'del-2': { ...order(), id: 'del-2' } }
    const view = await open()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel delivery' }))
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()

    mockRouter.query = { deliveryId: 'del-2' }
    await act(async () => view.again())

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('order-code')).toHaveTextContent(`#${orderCodeOf('del-2')}`)
  })

  it('Message dispatch opens the chat about this order', async () => {
    await open({}, 'en', true)

    press(screen.getByRole('button', { name: 'Message dispatch' }))

    expect(await screen.findByTestId('chat-about-order')).toHaveTextContent(`About order #${CODE}`)
    expect(screen.getByPlaceholderText('Write to Dispatch')).toHaveFocus()
  })
})

describe('AC-22: Refresh and "Updated"', () => {
  it('the "could not refresh" box is there, empty, before a poll fails, and the words go into that same box', async () => {
    await open()
    const boxes = screen.getAllByRole('status')
    const empty = boxes.filter((box) => box.textContent === '')

    server.failReads = true
    await poll()

    const words = await screen.findByText(/Could not refresh just now/)
    const box = words.closest('[role="status"]') as HTMLElement
    expect(empty).toContain(box)
    expect(box.parentElement).not.toHaveClass('sr-only')
    // This page reads again by itself, so the box has no button.
    expect(button('Try again')).not.toBeInTheDocument()

    server.failReads = false
    await poll()
    await waitFor(() => expect(box).toBeEmptyDOMElement())
    expect(box).toBeInTheDocument()
  })

  it('"Updated" is when an answer arrived, and a failed refresh does not move it', async () => {
    await open()
    const stamp = () => screen.getByTestId('updated-at').textContent
    const at = (iso: string) => `Updated ${formatTime(iso, 'en')}`
    expect(stamp()).toBe(at('2026-12-23T10:00:00.000Z'))

    clock.mockReturnValue(Date.parse('2026-12-23T10:05:00.000Z'))
    server.failReads = true
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText(/Could not refresh just now/)).toBeInTheDocument()
    expect(stamp()).toBe(at('2026-12-23T10:00:00.000Z'))

    server.failReads = false
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => expect(stamp()).toBe(at('2026-12-23T10:05:00.000Z')))
    expect(screen.queryByText(/Could not refresh just now/)).not.toBeInTheDocument()
  })

  it('a failed first load offers Try again, which reads again and leaves the focus on the heading', async () => {
    server.failReads = true
    const Page = page()
    render(<Page />)

    const tryAgain = await screen.findByRole('button', { name: 'Try again' })
    expect(screen.getByRole('alert')).toHaveTextContent('The order did not load')
    server.failReads = false
    press(tryAgain)

    expect(await screen.findByTestId('order-more')).toBeInTheDocument()
    await waitFor(() => expect(heading()).toHaveFocus())
  })
})

describe('AC-17 to AC-20: rider, customer, order and More', () => {
  it('says "No rider yet" while the order is open and "No rider" once it ended', async () => {
    const first = await open({ courier: null })
    expect(screen.getByText('No rider yet')).toBeInTheDocument()
    first.unmount()

    await open({ status: 'CANCELED', courier: null })
    expect(screen.getByText('No rider')).toBeInTheDocument()
    expect(screen.queryByText('No rider yet')).not.toBeInTheDocument()
  })

  it('makes both phones links that dial', async () => {
    await open({ courier: { id: 'c-1', firstName: 'Maria', lastName: null, phoneNumber: '+30 690 000 0000' } })

    expect(screen.getByRole('link', { name: '+30 690 000 0000' })).toHaveAttribute('href', 'tel:+306900000000')
    expect(screen.getByRole('link', { name: '+306911223344' })).toHaveAttribute('href', 'tel:+306911223344')
  })

  it('keeps the rarely read fields under a closed More', async () => {
    await open({
      fee: 356,
      totalCompensation: 300,
      tips: 100,
      pickupDeadlineAt: '2026-12-23T11:00:00.000Z',
      undeliverableAction: 'RETURN',
      courier: { id: 'c-1', firstName: 'Maria', lastName: null, vehicleType: 'MOTORCYCLE' } as any,
    })

    const more = screen.getByTestId('order-more')
    expect(more).not.toHaveAttribute('open')
    const labels = Array.from(more.querySelectorAll('dt')).map((dt) => dt.textContent)
    expect(labels).toEqual([
      'Placed',
      'Fee',
      'Rider’s pay',
      'Pickup',
      'Pickup contact',
      'Pickup deadline',
      'If the customer is not there',
    ])
    for (const gone of ['Tips', 'Vehicle', 'Requires ID', 'Handover']) {
      expect(screen.queryByText(gone)).not.toBeInTheDocument()
    }
  })

  it.each([false, null, undefined])('shows no Requires ID line when requiresId is %p', async (requiresId) => {
    await open({ requiresId } as any)

    expect(screen.queryByText('Requires ID')).not.toBeInTheDocument()
  })

  it('shows Requires ID when an order from the API carries it', async () => {
    await open({ requiresId: true } as any)

    expect(within(screen.getByTestId('order-more')).getByText('Requires ID').nextElementSibling).toHaveTextContent('Yes')
  })

  it('shows the order total and the delivery cost with the order', async () => {
    await open({ orderTotalValue: 1850, totalCost: 356 })

    const section = screen.getByRole('heading', { name: 'Order' }).closest('section')!
    expect(within(section).getByText('Order total').nextElementSibling).toHaveTextContent('€18.50')
    expect(within(section).getByText('Delivery cost').nextElementSibling).toHaveTextContent('€3.56')
  })
})

describe('the rider, said the same way in the Rider section and the legs list', () => {
  const rider = (firstName: string | null, lastName: string | null) => ({ id: 'c-9', firstName, lastName }) as any

  it.each([
    ['a name', 'ACCEPTED', rider('Maria', 'P'), 'Maria P'],
    ['a rider with no name', 'ACCEPTED', rider(null, null), 'Assigned'],
    ['no rider, open', 'CREATED', null, 'No rider yet'],
    ['no rider, ended', 'CANCELED', null, 'No rider'],
  ])('%s', async (_what, status, courier, words) => {
    await open({ status, courier, legNumber: 1, legCount: 2 })

    const section = screen.getByRole('heading', { name: 'Rider' }).closest('section')!
    expect(within(section).getByText(words)).toBeInTheDocument()
    const legs = await screen.findByTestId('order-legs')
    expect(within(legs).getByText(words)).toBeInTheDocument()
    expect(screen.queryByText('c-9')).not.toBeInTheDocument()
  })
})

describe('the words the restaurant reads', () => {
  it('says "No drop off details" when an order has none', async () => {
    await open({ dropoff: undefined })

    expect(screen.getByText('No drop off details')).toBeInTheDocument()
  })

  it('asks for instructions for the rider in the Edit dialog', async () => {
    await open()

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))

    expect(screen.getByPlaceholderText('Instructions for the rider at pickup')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Instructions for the rider at drop off')).toBeInTheDocument()
  })
})

describe('AC-21: the report and complaint forms', () => {
  it.each([
    ['Report a product', 'What went wrong'],
    ['Complain about the rider', 'What happened?'],
  ])('%s: Cancel closes the form and gives the focus back to its button', async (name, group) => {
    await open({ status: 'DROPPED_OFF' })

    press(await screen.findByRole('button', { name }))
    const radios = screen.getByRole('radiogroup', { name: group })
    await waitFor(() => expect(radios.contains(document.activeElement)).toBe(true))

    press(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('radiogroup', { name: group })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name })).toHaveFocus())
  })
})

// Row 401 (J-6): the page's "what happens next" sentence looks at Food ready too.
describe('row 401: the next sentence after Food ready', () => {
  it.each([
    ['2026-12-23T09:58:00.000Z', 'The rider is on the way to you. The food is ready.'],
    [null, 'The rider is on the way to you. Have the order ready.'],
  ])('foodReadyAt %s reads "%s"', async (foodReadyAt, words) => {
    await open({ status: 'DISPATCHED', foodReadyAt })

    expect(screen.getByText(words)).toBeInTheDocument()
  })
})

