// My Orders: the "could not refresh" box, and where the keyboard focus goes around Try again and a card's Edit. The real
// page with the real polling and dialog; only `fetch` (the partner proxy), Next's head and link, and the two boxes that
// are not under test are faked.
// (Not under src/pages/: Next.js would treat it as a route.)
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import DeliveriesPage from '../../pages/manual-request/deliveries'
import { deferred, ok, refused } from '../../test-utils/fakePartnerBackend'
import { legFixture } from '../legs/legFixtures'

// My Orders reads its tab from the address (spec 0097): here the bare one, In progress.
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

const order = legFixture('del-1', 1, {
  status: 'ACCEPTED',
  createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
  legNumber: null,
  legCount: null,
})
const list = () => ok({ data: [order], pagination: { currentPage: 1, totalPages: 1 }, historyDays: 30 })

const originalFetch = global.fetch
let failList: boolean
let oneReads: number
let oneAnswer: () => Promise<Response>

beforeEach(() => {
  failList = false
  oneReads = 0
  oneAnswer = async () => ok(order)
  global.fetch = jest.fn(async (url: string) => {
    const path = String(url).replace('/api/partner-proxy', '').split('?')[0]
    if (path === '/deliveries') return failList ? refused(500, '') : list()
    if (path === '/deliveries/del-1') {
      oneReads += 1
      return oneAnswer()
    }
    return ok([])
  }) as unknown as typeof fetch
})

afterEach(() => {
  global.fetch = originalFetch
})

const show = () =>
  render(
    <main id="main" tabIndex={-1}>
      <DeliveriesPage />
    </main>,
  )

function press(target: HTMLElement) {
  target.focus()
  fireEvent.click(target)
}

// The 30 second poll, without waiting: the page also reads when its tab comes back into view.
const poll = () =>
  act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })

const code = () => screen.findByRole('button', { name: 'Edit' })

describe('My Orders', () => {
  it('the "could not refresh" box is there, empty, before a poll fails, and the words go into that same box', async () => {
    show()
    await code()
    const empty = screen.getAllByRole('status').filter((box) => box.textContent === '')

    failList = true
    await poll()

    const words = await screen.findByText(/Could not refresh the list just now/)
    const box = words.closest('[role="status"]') as HTMLElement
    expect(empty).toContain(box)
    expect(box.parentElement).not.toHaveClass('sr-only')
    // This page reads again by itself, so the box has no button.
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()

    failList = false
    await poll()
    await waitFor(() => expect(box).toBeEmptyDOMElement())
    expect(box).toBeInTheDocument()
  })

  it('after Try again on a failed first load, the focus is on the heading once the orders are there', async () => {
    failList = true
    show()
    const tryAgain = await screen.findByRole('button', { name: 'Try again' })

    failList = false
    press(tryAgain)

    await code()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  it('Edit keeps the focus while its order loads, takes no second press, and gets the focus back after the dialog', async () => {
    const slow = deferred<Response>()
    oneAnswer = () => slow.promise
    show()
    const edit = await code()

    press(edit)

    expect(edit).toHaveAttribute('aria-disabled', 'true')
    expect(edit).not.toBeDisabled()
    expect(edit).toHaveFocus()
    fireEvent.click(edit)
    expect(oneReads).toBe(1)

    await act(async () => slow.resolve(ok(order)))
    const dialog = await screen.findByRole('dialog')
    press(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(edit).toHaveFocus())
    expect(edit).toHaveAttribute('aria-disabled', 'false')
  })
})
