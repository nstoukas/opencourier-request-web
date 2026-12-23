// Spec 0097 (AC-8 to AC-22): tabs and search on My Orders. The real page, hook, polling, links and dialogs; only `fetch`
// and the router are faked. (Not under src/pages/: Next.js would treat it as a route.)
import React, { Profiler } from 'react'
import { createPortal } from 'react-dom'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveriesPage from '../../pages/manual-request/deliveries'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { createI18n } from '../../i18n/createI18n'
import { LIST, fakeRouter, order, ordersBackend, tick, type Asked } from '../../test-utils/myOrders'
import { legFixture } from '../legs/legFixtures'
import { PortalFrame } from '../portal/components/PortalFrame'
import { OrderSearchMemory } from './orderSearchMemory'
import { useFocusAfterAction } from './useFocusAfterAction'

jest.mock('next/head', () => ({ __esModule: true, default: () => null }))

const originalFetch = global.fetch
beforeEach(() => {
  jest.useFakeTimers()
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => {
  jest.useRealTimers()
  global.fetch = originalFetch
})

const FINISHED = `${LIST}?show=finished`
const done = (id: string, name: string) => order(id, name, { status: 'DROPPED_OFF' })

const field = () => screen.getByRole('textbox') as HTMLInputElement
const type = async (value: string, wait = 300) => {
  fireEvent.change(field(), { target: { value } })
  await tick(wait)
}
const tabs = () => within(screen.getByRole('navigation', { name: /Orders shown|Προβολή παραγγελιών/ })).getAllByRole('link')
const tabNames = () => tabs().map((link) => link.textContent!.replace(/\u00a0/g, ' '))
const currentTab = () => tabs().find((link) => link.getAttribute('aria-current') === 'page')!.textContent!
const openTab = async (index: 0 | 1) => {
  fireEvent.click(tabs()[index]!)
  await tick()
}
const codes = () => screen.queryAllByTestId('order-code').map((code) => code.textContent)
const status = () => screen.getByRole('status', { name: /Search orders|Αναζήτηση παραγγελιών/ })
const heading = () => screen.getByRole('heading', { level: 1 })
// The title of the message that stands in place of the list (not the status box, which can hold the same words).
const message = (title: string) => screen.getByText(title, { selector: 'p:not([role])' })
const press = async (target: HTMLElement) => {
  target.focus()
  fireEvent.click(target)
  await tick()
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })

// Every commit of the page, as what stood on it then: a wrong render that the next one repairs is still caught.
interface Frame {
  tab: string
  codes: (string | null)[]
  status: string
  text: string
  loading: boolean
}
function snapshot(frames: Frame[]) {
  const nav = document.querySelector('nav [aria-current="page"]')
  if (!nav) return
  frames.push({
    tab: nav.textContent!,
    codes: Array.from(document.querySelectorAll('[data-testid="order-code"]'), (e) => e.textContent),
    status: document.querySelector('p[role="status"][aria-label]')?.textContent ?? '',
    text: document.body.textContent!,
    loading: document.querySelector('[data-testid="page-loading"]') !== null,
  })
}

async function show({
  at = LIST,
  lang = 'en',
  memory = false,
}: { at?: string; lang?: 'en' | 'el'; memory?: boolean } = {}) {
  const { router, Provider } = fakeRouter(at)
  const frames: Frame[] = []
  const i18n = createI18n(lang)
  const ui = (pageShown: boolean) => {
    const page = pageShown ? (
      <Profiler id="page" onRender={() => snapshot(frames)}>
        <DeliveriesPage />
      </Profiler>
    ) : null
    return (
      <I18nextProvider i18n={i18n}>
        <Provider>
          <main id="main" tabIndex={-1}>
            {memory ? <OrderSearchMemory>{page}</OrderSearchMemory> : page}
          </main>
        </Provider>
      </I18nextProvider>
    )
  }
  const view = render(ui(true))
  await tick()
  return { router, frames, view, ui }
}

describe('what is asked (AC-1, AC-9, AC-10)', () => {
  it('starts In progress, page 1 of 20, with no search, the tabs as links with aria-current', async () => {
    const server = ordersBackend([order('a-000001', 'Eleni'), done('a-000002', 'Nikos')])
    await show()

    expect(server.asked).toEqual([{ state: 'open', page: '1', perPage: '20' }])
    expect(codes()).toEqual(['#000001'])
    expect(tabNames()).toEqual(['In progress', 'Finished'])
    expect(tabs().map((t) => t.getAttribute('href'))).toEqual([LIST, FINISHED])
    expect(tabs().map((t) => t.getAttribute('aria-current'))).toEqual(['page', null])
  })

  it.each([
    [FINISHED, 'ended', 'Finished'],
    [`${LIST}?show=zzz`, 'open', 'In progress'],
    [`${LIST}?show=ended`, 'open', 'In progress'],
  ])('at %s asks for %s', async (at, state, current) => {
    const server = ordersBackend()
    await show({ at })

    expect(server.asked).toEqual([{ state, page: '1', perPage: '20' }])
    expect(currentTab()).toBe(current)
  })

  it('a tab goes into the address; the typed text goes into neither the address nor storage', async () => {
    const server = ordersBackend([order('a-000001', 'Papadopoulou'), done('a-000002', 'Papadopoulos')])
    const { router } = await show({ memory: true })

    await type('Papadop')
    await openTab(1)
    expect(server.asked.at(-1)).toEqual({ state: 'ended', search: 'Papadop', page: '1', perPage: '20' })
    expect(field()).toHaveValue('Papadop')
    expect(codes()).toEqual(['#000002'])
    await openTab(0)
    expect(server.asked.at(-1)).toEqual({ state: 'open', search: 'Papadop', page: '1', perPage: '20' })

    expect(router.visited).toEqual([FINISHED, LIST])
    expect(window.location.href).not.toContain('Papadop')
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie])).not.toContain('Papadop')
  })
})

describe('the search (AC-11)', () => {
  const sent = (asked: Asked[]) => asked.slice(1).map((one) => one.search ?? null)

  it('waits 300 ms after the last key', async () => {
    const server = ordersBackend()
    await show()

    await type('Sp', 200)
    await type('Spa', 299)
    expect(server.asked).toHaveLength(1)
    await tick(1)
    expect(sent(server.asked)).toEqual(['Spa'])
  })

  it.each([
    ['S', []],
    ['#a', []],
    [' a ', []],
    ['  # ', []],
    ['ab', ['ab']],
    ['#a1', ['#a1']],
    ['  ab  ', ['ab']],
  ])('%j asks %j', async (typed, searches) => {
    const server = ordersBackend()
    await show()

    await type(typed, 1000)

    expect(sent(server.asked)).toEqual(searches)
  })

  it('below two characters again, the whole tab shows', async () => {
    const server = ordersBackend([order('a-000001', 'Spanou'), order('a-000002', 'Nikos')])
    await show()
    await type('Spa')
    expect(codes()).toEqual(['#000001'])

    await type('S')

    expect(server.asked.at(-1)).toEqual({ state: 'open', page: '1', perPage: '20' })
    expect(codes()).toEqual(['#000001', '#000002'])
  })

  it('one button clears it at once, puts the focus in the field and goes', async () => {
    const server = ordersBackend()
    await show()
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
    await type('Spa')

    await press(screen.getAllByRole('button', { name: 'Clear search' })[0]!)

    expect(field()).toHaveValue('')
    expect(field()).toHaveFocus()
    // No 300 ms wait.
    expect(server.asked).toHaveLength(3)
    expect(server.asked[2]).toEqual({ state: 'open', page: '1', perPage: '20' })
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
  })

  it('emptying the field by hand does not wait either', async () => {
    const server = ordersBackend()
    await show()
    await type('Spa')

    await type('', 0)

    expect(server.asked).toHaveLength(3)
  })

  it('takes 100 characters and is named in both languages', async () => {
    ordersBackend()
    const en = await show()
    expect(field()).toHaveAttribute('maxlength', '100')
    expect(field()).toHaveAccessibleName('Search orders')
    expect(field()).toHaveAttribute('placeholder', 'Code or customer')
    en.view.unmount()

    await show({ lang: 'el' })
    expect(field()).toHaveAccessibleName('Αναζήτηση παραγγελιών')
    expect(field()).toHaveAttribute('placeholder', 'Κωδικός ή πελάτης')
    expect(tabNames()).toEqual(['Σε εξέλιξη', 'Ολοκληρωμένες'])
  })
})

describe('page 1 after a new tab or text (AC-10)', () => {
  const many = () =>
    Array.from({ length: 5 }, (_u, i) => order(`a-00000${i}`, `Spanou ${i}`)).concat(
      Array.from({ length: 5 }, (_u, i) => done(`b-00000${i}`, `Spanou ${i}`)),
    )
  const onPage2 = async () => {
    const server = ordersBackend(many())
    server.perPage = 2
    await show()
    await press(button('Next'))
    expect(server.asked.at(-1)).toEqual({ state: 'open', page: '2', perPage: '20' })
    return server
  }

  it('another tab is asked from page 1, never with the old page', async () => {
    const server = await onPage2()
    const before = server.asked.length

    await openTab(1)

    expect(server.asked.slice(before)).toEqual([{ state: 'ended', page: '1', perPage: '20' }])
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
  })

  it('a new text is asked from page 1, never with the old page', async () => {
    const server = await onPage2()
    const before = server.asked.length

    await type('Spanou')

    expect(server.asked.slice(before)).toEqual([{ state: 'open', search: 'Spanou', page: '1', perPage: '20' }])
  })

  it('going to the other tab and back is page 1 again', async () => {
    const server = await onPage2()
    await openTab(1)

    await openTab(0)

    expect(server.asked.at(-1)).toEqual({ state: 'open', page: '1', perPage: '20' })
  })

  it('clearing a search is page 1, also when a page was chosen before the search', async () => {
    const server = await onPage2()
    await type('Spanou')

    await type('')

    expect(server.asked.at(-1)).toEqual({ state: 'open', page: '1', perPage: '20' })
  })
})

describe('an answer for another tab, text or page (AC-19)', () => {
  const orders = () => [order('a-000001', 'Spanou'), order('a-000002', 'Spanos'), done('a-000009', 'Spanidis')]

  it('arriving late for the older tab, it is not shown, counted or said', async () => {
    const server = ordersBackend(orders())
    await show()
    server.holdIf = (asked) => asked.state === 'open'
    await type('Spa')
    server.holdIf = (asked) => asked.state === 'ended'
    await openTab(1)
    const open = server.held.shift()!

    await act(async () => open.release())

    expect(codes()).toEqual([])
    expect(screen.getByTestId('page-loading')).toBeInTheDocument()
    expect(tabNames()).toEqual(['In progress', 'Finished'])
    expect(status()).toBeEmptyDOMElement()
  })

  it('arriving late for the older text, after the newer one, changes nothing', async () => {
    const server = ordersBackend(orders())
    await show()
    server.holdIf = (asked) => asked.search === 'Spa'
    await type('Spa')
    await type('Spanou')
    expect(codes()).toEqual(['#000001'])

    await server.release()

    expect(codes()).toEqual(['#000001'])
    expect(tabNames()).toEqual(['In progress (1)', 'Finished (0)'])
    expect(status()).toHaveTextContent('1 found')
  })

  it('not even on the first render after a tab change', async () => {
    const server = ordersBackend(orders())
    const { frames } = await show()
    await type('Spa')
    server.holdIf = () => true
    const before = frames.length

    await openTab(1)

    const after = frames.slice(before).filter((frame) => frame.tab.startsWith('Finished'))
    expect(after.length).toBeGreaterThan(0)
    expect(after.flatMap((frame) => frame.codes)).toEqual([])
    expect(after.map((frame) => frame.status)).toEqual(after.map(() => ''))
  })

  it('nor after a new text: the old result is never said or shown as the new one', async () => {
    const server = ordersBackend(orders())
    const { frames } = await show()
    await type('Spa')
    expect(status()).toHaveTextContent('2 found')
    server.holdIf = () => true
    const before = frames.length

    await type('Spanou')

    const after = frames.slice(before).filter((frame) => frame.text.includes('Finished') && frame.codes.length === 0)
    expect(after.length).toBeGreaterThan(0)
    expect(status()).toBeEmptyDOMElement()
    server.holdIf = null
    await server.release()
    expect(status()).toHaveTextContent('1 found')
  })

  it('nor after Next: the old page goes at once', async () => {
    const server = ordersBackend(orders())
    server.perPage = 1
    const { frames } = await show()
    server.holdIf = () => true

    await press(button('Next'))

    expect(codes()).toEqual([])
    expect(frames.at(-1)!.codes).toEqual([])
    server.holdIf = null
    await server.release()
    expect(codes()).toEqual(['#000002'])
  })
})

describe("a failure belongs to what was asked (AC-19)", () => {
  const NOT_REFRESHED = /Could not refresh the list just now/
  const NOT_LOADED = 'Your orders did not load'

  // A list on screen, then a 30 s refresh that fails.
  async function afterAFailedRefresh() {
    const server = ordersBackend([order('a-000001', 'Spanou'), order('a-000002', 'Spanos'), done('a-000009', 'Spanidis')])
    server.perPage = 1
    const shown = await show()
    server.failIf = () => true
    await tick(30_000)
    expect(screen.getByText(NOT_REFRESHED)).toBeInTheDocument()
    server.failIf = null
    // The new read stays on its way, so what the page commits meanwhile is what is seen.
    server.holdIf = () => true
    return { server, ...shown }
  }

  it.each([
    ['another tab', () => openTab(1)],
    ['a new search text', () => type('Spa')],
    ['another page', () => press(button('Next'))],
  ])('%s never commits the "did not load" alert of the earlier read', async (_what, change) => {
    const { server, frames } = await afterAFailedRefresh()
    const before = frames.length
    const asked = server.asked.length

    await change()

    expect(server.asked).toHaveLength(asked + 1)
    const after = frames.slice(before)
    expect(after.some((frame) => frame.loading)).toBe(true)
    expect(after.filter((frame) => frame.text.includes(NOT_LOADED))).toEqual([])
    expect(screen.queryByText(NOT_REFRESHED)).not.toBeInTheDocument()
  })

  it('a failure of the new read still shows, and Try again reads it again', async () => {
    const { server } = await afterAFailedRefresh()
    await openTab(1)

    server.failIf = () => true
    await server.release()
    expect(screen.getByRole('alert')).toHaveTextContent(NOT_LOADED)

    server.failIf = null
    server.holdIf = null
    await press(button('Try again'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(codes()).toEqual(['#000009'])
  })
})

describe('the numbers on the tabs (AC-12)', () => {
  const orders = () => [order('a-000001', 'Spanou'), order('a-000002', 'Spanos'), done('a-000009', 'Spanidis')]

  it('show only during a search, stay over a tab and page change, and go when cleared', async () => {
    const server = ordersBackend(orders())
    server.perPage = 1
    await show()
    expect(tabNames()).toEqual(['In progress', 'Finished'])
    await type('Spa')
    expect(tabNames()).toEqual(['In progress (2)', 'Finished (1)'])

    server.holdIf = () => true
    await press(button('Next'))
    expect(tabNames()).toEqual(['In progress (2)', 'Finished (1)'])
    await openTab(1)
    expect(tabNames()).toEqual(['In progress (2)', 'Finished (1)'])
    server.holdIf = null
    await server.release()

    await type('')
    expect(tabNames()).toEqual(['In progress', 'Finished'])
  })

  it('hide for a new text from the first key until its own answer', async () => {
    const server = ordersBackend(orders())
    await show()
    await type('Spa')
    server.holdIf = () => true

    await type('Spano', 0)
    expect(tabNames()).toEqual(['In progress', 'Finished'])
    await tick(300)
    expect(tabNames()).toEqual(['In progress', 'Finished'])

    await server.release()
    expect(tabNames()).toEqual(['In progress (2)', 'Finished (0)'])
  })

  it('a refresh brings the new numbers', async () => {
    const server = ordersBackend(orders())
    await show()
    await type('Spa')

    server.orders.push(done('a-000010', 'Sparta'))
    await tick(30_000)

    expect(tabNames()).toEqual(['In progress (2)', 'Finished (2)'])
  })
})

describe('nothing here (AC-13, AC-14, AC-17)', () => {
  it.each([
    ['en', 'Nothing found here', '1 found in Finished', 'Nothing found here. 1 found in Finished'],
    ['el', 'Εδώ δεν βρέθηκε κάτι', '1 στις Ολοκληρωμένες', 'Εδώ δεν βρέθηκε κάτι. 1 στις Ολοκληρωμένες'],
  ] as const)('but some in Finished (%s): says so, links there, and the focus goes to the title', async (lang, title, link, said) => {
    ordersBackend([done('a-000009', 'Spanidis')])
    const { router } = await show({ lang })
    await type('Spa')

    expect(message(title)).toBeInTheDocument()
    expect(status().textContent).toBe(said)
    const there = screen.getByRole('link', { name: link })
    expect(there).toHaveAttribute('href', FINISHED)

    await press(there)

    expect(router.at).toBe(FINISHED)
    expect(heading()).toHaveFocus()
    expect(codes()).toEqual(['#000009'])
  })

  it('but some in In progress, from Finished', async () => {
    ordersBackend([order('a-000001', 'Spanou'), order('a-000002', 'Spanos'), order('a-000003', 'Spanakis')])
    const { router } = await show({ at: FINISHED })
    await type('Spa')

    await press(screen.getByRole('link', { name: '3 found in In progress' }))

    expect(router.at).toBe(LIST)
  })

  it('nothing in either: the words and a button that clears and focuses the field', async () => {
    const server = ordersBackend([order('a-000001', 'Eleni')])
    await show()
    await type('zzz')

    expect(message('No order matches')).toBeInTheDocument()
    expect(screen.getByText("Try the code or the customer's name.")).toBeInTheDocument()
    expect(status().textContent).toBe('No order matches')
    // The field's own cross and the message's button.
    const clear = screen.getAllByRole('button', { name: 'Clear search' })
    expect(clear).toHaveLength(2)

    await press(clear[1]!)

    expect(field()).toHaveValue('')
    expect(field()).toHaveFocus()
    expect(server.asked.at(-1)).toEqual({ state: 'open', page: '1', perPage: '20' })
    expect(codes()).toEqual(['#000001'])
  })

  it('an empty In progress offers New order, and is asked once', async () => {
    const server = ordersBackend([done('a-000009', 'Spanidis')])
    await show()

    expect(message('Nothing in progress')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New order' })).toHaveAttribute('href', '/manual-request')
    expect(screen.queryByText(/found/)).not.toBeInTheDocument()
    await tick(5_000)
    expect(server.asked).toHaveLength(1)
  })

  it('an empty Finished has nothing to press, and is asked once', async () => {
    const server = ordersBackend([order('a-000001', 'Eleni')])
    await show({ at: FINISHED })

    const block = message('No finished orders yet').parentElement!.parentElement!
    expect(within(block).queryByRole('button')).not.toBeInTheDocument()
    expect(within(block).queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'New order' })).not.toBeInTheDocument()
    await tick(5_000)
    expect(server.asked).toHaveLength(1)
  })

  it('a page past the end asks for the last one, with no empty message meanwhile', async () => {
    const server = ordersBackend([1, 2, 3].map((i) => order(`a-00000${i}`, `Spanou ${i}`)))
    server.perPage = 1
    const { frames } = await show()
    await press(button('Next'))
    await press(button('Next'))
    expect(codes()).toEqual(['#000003'])

    // Two orders end while page 3 is open.
    server.orders.splice(1, 2)
    server.holdIf = (asked) => asked.page === '1'
    const before = frames.length
    const calls = server.asked.length
    await tick(30_000)

    expect(server.asked.slice(calls).map((asked) => asked.page)).toEqual(['3', '1'])
    expect(screen.getByTestId('page-loading')).toBeInTheDocument()
    await server.release()
    expect(codes()).toEqual(['#000001'])
    expect(frames.slice(before).filter((frame) => frame.text.includes('Nothing in progress'))).toEqual([])
    // Not a blank list either: every commit had a card or the loading blocks.
    expect(frames.slice(before).filter((frame) => frame.codes.length === 0 && !frame.loading)).toEqual([])
  })
})

describe('the status box (AC-15)', () => {
  const orders = () => [order('a-000001', 'Spanou'), order('a-000002', 'Spanos'), done('a-000009', 'Spanidis')]

  // Everything the box was given to say, as a screen reader would hear it.
  function listen() {
    const box = status()
    const said: string[] = []
    new MutationObserver(() => {
      if (box.textContent) said.push(box.textContent)
    }).observe(box, { childList: true, characterData: true, subtree: true })
    return { box, said }
  }

  it('says a result once for a text and for a tab change, not for a page, a refresh or a read after a cancel', async () => {
    const server = ordersBackend(orders())
    server.perPage = 1
    await show()
    const { box, said } = listen()
    expect(box).toBeEmptyDOMElement()

    await type('Spa')
    expect(said).toEqual(['2 found'])

    await press(button('Next'))
    server.orders.push(order('a-000003', 'Spanakis'))
    await tick(30_000)
    await press(button('Cancel'))
    await press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel delivery' }))
    await tick()
    expect(tabNames()).toEqual(['In progress (2)', 'Finished (2)'])
    expect(said).toEqual(['2 found'])
    expect(box.textContent).toBe('2 found')

    await openTab(1)
    expect(said).toEqual(['2 found', '2 found'])

    await type('')
    expect(box).toBeEmptyDOMElement()
    expect(status()).toBe(box)
  })

  it('a later text is said again with its own number', async () => {
    ordersBackend(orders())
    await show()
    const { box, said } = listen()

    await type('Spa')
    await type('Spanou')

    expect(said).toEqual(['2 found', '1 found'])
    expect(status()).toBe(box)
  })

  it('says it in Greek', async () => {
    ordersBackend(orders())
    await show({ lang: 'el' })
    await type('Spa')
    expect(status().textContent).toBe('Βρέθηκαν 2')
    await type('Spanou')
    expect(status().textContent).toBe('Βρέθηκε 1')
  })

  it('loading says "Loading" without a search and nothing of its own during one', async () => {
    const server = ordersBackend(orders())
    server.holdIf = () => true
    await show()
    expect(screen.getByText('Loading')).toBeInTheDocument()
    server.holdIf = null
    await server.release()
    server.holdIf = () => true

    await type('Spa')

    expect(screen.getByTestId('page-loading')).toBeInTheDocument()
    expect(screen.queryByText('Loading')).not.toBeInTheDocument()
  })
})

describe('the period sentence (AC-16)', () => {
  it.each([
    ['en', 30, 'Your orders from the last 30 days'],
    ['en', 1, 'Your orders from the last 1 day'],
    ['el', 30, 'Οι παραγγελίες σας των τελευταίων 30 ημερών'],
    ['el', 1, 'Οι παραγγελίες σας της τελευταίας 1 ημέρας'],
  ] as const)('%s, %d: on Finished only', async (lang, days, sentence) => {
    const server = ordersBackend()
    server.historyDays = days
    await show({ lang })
    expect(screen.queryByText(sentence)).not.toBeInTheDocument()

    await openTab(1)
    expect(screen.getByText(sentence)).toBeInTheDocument()

    await openTab(0)
    expect(screen.queryByText(sentence)).not.toBeInTheDocument()
  })
})

describe('the focus when a card goes (AC-18)', () => {
  it("after the restaurant's own cancel took the card, it is on the title", async () => {
    const server = ordersBackend([order('a-000001', 'Eleni'), order('a-000002', 'Nikos')])
    await show()

    await press(screen.getAllByRole('button', { name: 'Cancel' })[0]!)
    await press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel delivery' }))
    await tick()

    expect(server.calls.filter((c) => c.key === 'POST /deliveries/a-000001/cancel').map((c) => c.body)).toEqual([
      { cancelledBy: 'RESTAURANT' },
    ])
    expect(codes()).toEqual(['#000002'])
    expect(heading()).toHaveFocus()
  })

  it('also when the list is read again only after the dialog has closed', async () => {
    const server = ordersBackend([order('a-000001', 'Eleni'), order('a-000002', 'Nikos')])
    await show()
    await press(screen.getAllByRole('button', { name: 'Cancel' })[0]!)
    server.holdIf = () => true

    await press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel delivery' }))
    await tick()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(codes()).toHaveLength(2)
    await server.release()

    expect(codes()).toEqual(['#000002'])
    expect(heading()).toHaveFocus()
  })

  it('a refresh that removes a card moves nothing', async () => {
    const server = ordersBackend([order('a-000001', 'Eleni'), order('a-000002', 'Nikos')])
    await show()
    await press(screen.getAllByRole('button', { name: 'Cancel' })[0]!)
    await press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Keep it' }))
    expect(screen.getAllByRole('button', { name: 'Cancel' })[0]).toHaveFocus()

    server.orders[0]!.status = 'DROPPED_OFF'
    await tick(30_000)

    expect(codes()).toEqual(['#000002'])
    expect(document.body).toHaveFocus()
  })

  it('a click in a dialog that a part of the box opened is not taken for one of its buttons', async () => {
    // The real hook around a card button and a dialog opened from inside the box (React passes its clicks up).
    function Box({ data, card, dialog }: { data: number; card: boolean; dialog: boolean }) {
      const focus = useFocusAfterAction(data)
      return (
        <main id="main" tabIndex={-1}>
          <h1 tabIndex={-1}>Title</h1>
          <div onClickCapture={focus.onClickCapture}>
            {card ? <button type="button">Card</button> : null}
            {dialog
              ? createPortal(
                  <button type="button" onClick={() => focus.onActed()}>
                    In dialog
                  </button>,
                  document.body,
                )
              : null}
          </div>
        </main>
      )
    }
    const view = render(<Box data={1} card dialog />)
    fireEvent.click(button('Card'))
    fireEvent.click(button('In dialog'))

    view.rerender(<Box data={1} card={false} dialog />)

    expect(heading()).toHaveFocus()
  })

  const legs = () =>
    [1, 2].map((n) => legFixture(`leg-00000${n}`, n, { status: 'ACCEPTED', createdAt: new Date(Date.now() - 600_000).toISOString() }))

  it("Cancel all's answers stay after the card has gone, and closing puts the focus on the title", async () => {
    const server = ordersBackend(legs())
    await show()

    await press(button('Cancel all legs'))
    const dialog = screen.getByRole('alertdialog')
    await press(within(dialog).getByRole('button', { name: 'Cancel all legs' }))
    await tick()

    expect(server.calls.filter((c) => c.key.endsWith('/cancel'))).toEqual(
      [1, 2].map((n) => ({ key: `POST /deliveries/leg-00000${n}/cancel`, body: { cancelledBy: 'RESTAURANT' } })),
    )
    expect(screen.queryByTestId('order-legs-card')).not.toBeInTheDocument()
    const results = within(screen.getByRole('alertdialog')).getAllByRole('listitem')
    expect(results.map((r) => r.textContent)).toEqual(['Leg 1 of 2: Cancelled', 'Leg 2 of 2: Cancelled'])

    await press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Close' }))
    await tick()

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(heading()).toHaveFocus()
  })
})

describe('Cancel all on a slow connection (AC-18)', () => {
  it('closing before the list is read again still ends with the focus on the title, not on nothing', async () => {
    const server = ordersBackend(
      [1, 2].map((n) =>
        legFixture(`leg-00000${n}`, n, { status: 'ACCEPTED', createdAt: new Date(Date.now() - 600_000).toISOString() }),
      ),
    )
    await show()
    await press(button('Cancel all legs'))
    server.holdIf = () => true
    await press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel all legs' }))
    await tick()

    await press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Close' }))
    await tick()
    await server.release()

    expect(screen.queryByTestId('order-legs-card')).not.toBeInTheDocument()
    expect(heading()).toHaveFocus()
  })
})

describe('Back from an order (AC-22)', () => {
  it('shows the same search, asked with it from the first read', async () => {
    const server = ordersBackend([done('a-000009', 'Spanidis'), done('a-000008', 'Eleni')])
    const { view, ui, router } = await show({ memory: true })
    await type('Spa')
    await openTab(1)

    view.rerender(ui(false))
    const before = server.asked.length
    view.rerender(ui(true))
    await tick()

    expect(router.at).toBe(FINISHED)
    expect(field()).toHaveValue('Spa')
    expect(server.asked.slice(before)).toEqual([{ state: 'ended', search: 'Spa', page: '1', perPage: '20' }])
    expect(codes()).toEqual(['#000009'])
  })

  it('a text typed just before leaving is kept too', async () => {
    ordersBackend()
    const { view, ui } = await show({ memory: true })
    fireEvent.change(field(), { target: { value: 'Spa' } })

    view.rerender(ui(false))
    view.rerender(ui(true))
    await tick()

    expect(field()).toHaveValue('Spa')
  })

  it('signing out clears it (the real frame)', async () => {
    const server = ordersBackend([order('a-000001', 'Spanou')])
    const { Provider } = fakeRouter()
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <Provider>
          <PortalFrame>
            <DeliveriesPage />
          </PortalFrame>
        </Provider>
      </I18nextProvider>,
    )
    await tick()
    await type('Spanou')

    await press(button('Sign Out'))
    await tick()
    expect(screen.queryByRole('textbox', { name: 'Search orders' })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'kitchen@example.test' } })
    fireEvent.change(screen.getByLabelText(/^password/i, { selector: 'input' }), { target: { value: 'x'.repeat(12) } })
    const before = server.asked.length
    fireEvent.click(button(/^sign in$/i))
    await tick()

    expect(screen.getByRole('textbox', { name: 'Search orders' })).toHaveValue('')
    expect(server.asked.slice(before)).toEqual([{ state: 'open', page: '1', perPage: '20' }])
  })
})

describe("the order page's link back (AC-22)", () => {
  it.each([
    ['ACCEPTED', LIST],
    ['ASSIGNING_COURIER', LIST],
    ['DROPPED_OFF', FINISHED],
    ['CANCELED', FINISHED],
    ['FAILED', FINISHED],
  ])('for a %s order goes to %s', async (state, href) => {
    ordersBackend([order('a-000001', 'Eleni', { status: state })])
    const { Provider } = fakeRouter('/manual-request/a-000001/status')
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <Provider>
          <DeliveryStatusPage />
        </Provider>
      </I18nextProvider>,
    )
    await tick()

    expect(screen.getByRole('link', { name: 'My Orders' })).toHaveAttribute('href', href)
  })
})

describe("the back link of one box of an order (AC-22)", () => {
  const box = (n: number, state: string) =>
    legFixture(`leg-00000${n}`, n, { status: state, createdAt: new Date(Date.now() - 600_000).toISOString() })
  async function boxPage(mine: string, other: string, legsRead: 'answers' | 'fails' | 'held' = 'answers') {
    const server = ordersBackend([box(1, mine), box(2, other)])
    server.legsRead = legsRead
    const { Provider } = fakeRouter('/manual-request/leg-000001/status')
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <Provider>
          <DeliveryStatusPage />
        </Provider>
      </I18nextProvider>,
    )
    await tick()
    return server
  }
  const back = () => screen.getByRole('link', { name: 'My Orders' }).getAttribute('href')

  it.each([
    ['DROPPED_OFF', 'ACCEPTED', LIST],
    ['CANCELED', 'ASSIGNING_COURIER', LIST],
    ['ACCEPTED', 'DROPPED_OFF', LIST],
    ['DROPPED_OFF', 'DROPPED_OFF', FINISHED],
    ['CANCELED', 'FAILED', FINISHED],
  ])('this box %s, the other %s: %s', async (mine, other, href) => {
    await boxPage(mine, other)

    expect(screen.getByTestId('order-legs')).toBeInTheDocument()
    expect(back()).toBe(href)
  })

  it('goes to In progress while the boxes are not read yet, to Finished once they show all ended', async () => {
    const server = await boxPage('DROPPED_OFF', 'DROPPED_OFF', 'held')
    expect(back()).toBe(LIST)

    await server.releaseLegs()

    expect(back()).toBe(FINISHED)
  })

  it('stays on In progress when the boxes could not be read', async () => {
    await boxPage('DROPPED_OFF', 'DROPPED_OFF', 'fails')

    expect(back()).toBe(LIST)
  })

  it('follows the other box when it ends while the page is open', async () => {
    const server = await boxPage('DROPPED_OFF', 'ACCEPTED')
    expect(back()).toBe(LIST)

    server.orders[1]!.status = 'DROPPED_OFF'
    await tick(30_000)

    expect(back()).toBe(FINISHED)
  })
})
