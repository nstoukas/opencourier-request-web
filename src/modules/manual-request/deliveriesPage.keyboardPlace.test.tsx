// Row 392 (from R2-1): on My Orders the keyboard keeps its place after a ready tap and after Previous and Next. The real
// page with the real polling, ready and paging code; only `fetch` (the partner proxy), Next's router, head and link, and
// the two boxes that are not under test are faked. jsdom is made to drop the focus of a disabled button, as Chrome does.
// (Not under src/pages/: Next.js would treat it as a route.)
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import DeliveriesPage from '../../pages/manual-request/deliveries'
import { dropFocusWhenDisabled } from '../../test-utils/chromeFocus'
import { deferred, ok, refused } from '../../test-utils/fakePartnerBackend'
import { legFixture } from '../legs/legFixtures'
import type { PartnerDeliveryDto } from './types'

jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, pathname: '/manual-request/deliveries' }) }))
jest.mock('next/head', () => ({ __esModule: true, default: () => null }))
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
jest.mock('../availability/PauseAndBusy', () => ({ PauseAndBusy: () => null }))
jest.mock('../availability/WaitRecordCard', () => ({ WaitRecordCard: () => null }))

const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()

function single(overrides: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  return legFixture('del-1', 1, {
    status: 'ACCEPTED',
    createdAt: minutesFromNow(-10),
    readyAt: minutesFromNow(10),
    legNumber: null,
    legCount: null,
    ...overrides,
  })
}
const twoBoxes = () =>
  [1, 2].map((n) =>
    legFixture(`del-${n}`, n, { status: 'ACCEPTED', createdAt: minutesFromNow(-10), readyAt: minutesFromNow(10) }),
  )

let orders: PartnerDeliveryDto[]
let totalPages: number
// When set, the ready calls wait for it.
let hold: Promise<void> | null
let refusal: string | null
let calls: string[]
const originalFetch = global.fetch
let stopChromeFocus: () => void

beforeEach(() => {
  stopChromeFocus = dropFocusWhenDisabled()
  orders = [single()]
  totalPages = 1
  hold = null
  refusal = null
  calls = []
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const [path, query] = String(url).replace('/api/partner-proxy', '').split('?') as [string, string?]
    if (init?.method === 'POST') {
      calls.push(path)
      await hold
      const [, , id, action] = path.split('/')
      if (refusal) return refused(409, refusal)
      orders = orders.map((order) => {
        if (order.id !== id) return order
        return action === 'food-ready'
          ? { ...order, foodReadyAt: new Date().toISOString() }
          : { ...order, readyAt: new Date(Date.parse(order.readyAt!) + JSON.parse(init.body as string).minutes * 60_000).toISOString() }
      })
      return ok(orders.find((order) => order.id === id))
    }
    if (path === '/deliveries') {
      const page = Number(new URLSearchParams(query).get('page') ?? 1)
      return ok({
        data: orders,
        pagination: {
          currentPage: page,
          totalPages,
          prevPage: page > 1 ? page - 1 : null,
          nextPage: page < totalPages ? page + 1 : null,
        },
        historyDays: 30,
      })
    }
    return ok([])
  }) as unknown as typeof fetch
})

afterEach(() => {
  stopChromeFocus()
  global.fetch = originalFetch
  jest.restoreAllMocks()
})

async function show() {
  render(
    <main id="main" tabIndex={-1}>
      <DeliveriesPage />
    </main>,
  )
  await screen.findByTestId('ready-controls')
}

const button = (name: string) => screen.getByRole('button', { name })
const heading = () => screen.getByRole('heading', { level: 1 })
const readyLine = () => screen.getByTestId('ready-controls').querySelector('p') as HTMLElement

function press(target: HTMLElement) {
  target.focus()
  fireEvent.click(target)
}

describe("the helper: jsdom drops a disabled button's focus, as Chrome does", () => {
  it('a focused button that becomes disabled loses the focus to body', async () => {
    const held = document.body.appendChild(document.createElement('button'))
    held.focus()

    await act(async () => {
      held.disabled = true
    })

    expect(document.body).toHaveFocus()
    held.remove()
  })
})

describe.each([
  ['a single order', () => [single()], 1],
  ['an order in two boxes', twoBoxes, 2],
])('My Orders, a ready tap on %s (row 392)', (_name, make, boxes) => {
  beforeEach(() => {
    orders = make()
  })

  it('+5 keeps the focus while it is sent and after the answer, and a second press sends nothing', async () => {
    const answer = deferred<void>()
    hold = answer.promise
    await show()
    const five = button('+5')

    await act(async () => press(five))

    for (const name of ['+5', '+10', '+15', 'Food ready']) {
      expect(button(name)).toHaveAttribute('aria-disabled', 'true')
      expect(button(name)).not.toBeDisabled()
    }
    expect(five).toHaveFocus()
    const sent = calls.length
    fireEvent.click(five)
    fireEvent.click(button('Food ready'))
    expect(calls).toHaveLength(sent)

    await act(async () => answer.resolve())
    await waitFor(() => expect(five).toHaveAttribute('aria-disabled', 'false'))
    expect(calls).toHaveLength(boxes)
    expect(five).toHaveFocus()
  })

  it("Food ready puts the focus on the card's ready line, without scrolling, not on the page's title", async () => {
    await show()
    const focus = jest.spyOn(HTMLElement.prototype, 'focus')

    await act(async () => press(button('Food ready')))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Food ready' })).not.toBeInTheDocument())
    expect(readyLine()).toHaveTextContent(/^Food ready at/)
    await waitFor(() => expect(readyLine()).toHaveFocus())
    expect(heading()).not.toHaveFocus()
    const onLine = focus.mock.calls.filter((_args, index) => focus.mock.contexts[index] === readyLine())
    expect(onLine).toEqual([[{ preventScroll: true }]])
  })
})

describe('My Orders, where else the focus goes (row 392)', () => {
  it("a delay that takes its own button away moves the focus to the card's ready line", async () => {
    // Placed 169 minutes ago and ready now: eleven minutes of delay are left, so +10 once and then none.
    orders = [single({ createdAt: minutesFromNow(-169), readyAt: minutesFromNow(0) })]
    await show()
    const ten = button('+10')

    await act(async () => press(ten))

    await waitFor(() => expect(ten).not.toBeInTheDocument())
    await waitFor(() => expect(readyLine()).toHaveFocus())
    expect(readyLine()).toHaveTextContent(/^Ready at/)
  })

  it('takes nothing from a user who moved the focus elsewhere before the answer', async () => {
    const answer = deferred<void>()
    hold = answer.promise
    await show()
    await act(async () => press(button('Food ready')))
    const search = screen.getByRole('textbox')
    search.focus()

    await act(async () => answer.resolve())

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Food ready' })).not.toBeInTheDocument())
    expect(search).toHaveFocus()
  })

  it("a refused tap whose card then leaves In progress moves the focus to the page's title", async () => {
    refusal = 'This order was cancelled.'
    await show()
    const answer = deferred<void>()
    hold = answer.promise
    await act(async () => press(button('+5')))
    // By the time the list is read again the order has ended.
    orders = []

    await act(async () => answer.resolve())

    await waitFor(() => expect(screen.queryByTestId('ready-controls')).not.toBeInTheDocument())
    await waitFor(() => expect(heading()).toHaveFocus())
  })

  it("a refused tap whose reread takes the buttons away moves the focus to the card's ready line", async () => {
    refusal = 'The food is already marked ready.'
    await show()
    const answer = deferred<void>()
    hold = answer.promise
    await act(async () => press(button('+5')))
    // Another screen marked the food ready meanwhile, so the list read after the refusal has no buttons.
    orders = [single({ foodReadyAt: new Date().toISOString() })]

    await act(async () => answer.resolve())

    await waitFor(() => expect(screen.queryByRole('button', { name: '+5' })).not.toBeInTheDocument())
    await waitFor(() => expect(readyLine()).toHaveFocus())
  })
})

describe('My Orders, Previous and Next (row 392)', () => {
  const pages = () => screen.getByRole('navigation', { name: 'Pages of the list' })

  it.each([
    ['a middle page', 3],
    ['the last page', 2],
  ])("after Next to %s the focus is on the page's title, at once and once it is drawn", async (_name, total) => {
    totalPages = total
    await show()

    press(within(pages()).getByRole('button', { name: 'Next' }))

    expect(heading()).toHaveFocus()
    await waitFor(() => expect(within(pages()).getByText(`Page 2 of ${total}`)).toBeInTheDocument())
    expect(heading()).toHaveFocus()
  })

  it("after Previous the focus is on the page's title too", async () => {
    totalPages = 3
    await show()
    press(within(pages()).getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(within(pages()).getByText('Page 2 of 3')).toBeInTheDocument())
    ;(document.activeElement as HTMLElement).blur()

    press(within(pages()).getByRole('button', { name: 'Previous' }))

    expect(heading()).toHaveFocus()
    await waitFor(() => expect(within(pages()).getByText('Page 1 of 3')).toBeInTheDocument())
    expect(heading()).toHaveFocus()
  })
})
