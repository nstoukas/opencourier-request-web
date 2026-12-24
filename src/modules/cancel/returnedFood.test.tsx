// Row 386: after a cancel past pickup the restaurant is told what happened to the food, without the rider's note and
// without a time. Written from the row's test promises, in both languages.
import React from 'react'
import '@testing-library/jest-dom'
import { act, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { noteServerDate, resetServerClock } from '../../utils/serverClock'
import { legFixture } from '../legs/legFixtures'
import { OrderLegsCard } from '../legs/OrderLegsCard'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { groupHistory } from '../manual-request/utils/legs'
import { OrderCard } from '../orders/OrderCard'
import { CancelOutcome } from './CancelOutcome'

jest.mock('next/router', () => ({ useRouter: () => ({ query: { deliveryId: 'del-1' } }) }))
jest.mock('next/head', () => ({ __esModule: true, default: () => null }))

const NOW = Date.parse('2026-12-25T12:00:00.000Z')
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const ago = (ms: number) => new Date(NOW - ms).toISOString()

const WORDS = {
  en: {
    coming: 'The rider has been told to bring the food back to you.',
    returned: 'The food was returned to your restaurant.',
    notReturned: 'The food was not returned.',
    notRecorded: 'Nobody has recorded whether the food was returned. Ask dispatch.',
    who: "Cancelled at your restaurant's request",
    charge: 'Charged to your restaurant: €3.48, as a rider had already accepted it',
  },
  el: {
    coming: 'Ο διανομέας έχει ειδοποιηθεί να φέρει το φαγητό πίσω στο κατάστημά σας.',
    returned: 'Το φαγητό επιστράφηκε στο κατάστημά σας.',
    notReturned: 'Το φαγητό δεν επιστράφηκε.',
    notRecorded: 'Δεν έχει καταγραφεί αν το φαγητό επιστράφηκε. Ρωτήστε τον συντονισμό.',
    who: 'Ακυρώθηκε με αίτημα του καταστήματός σας',
    charge: 'Χρέωση στο κατάστημά σας: 3,48 €, γιατί την είχε ήδη αποδεχτεί διανομέας',
  },
} as const

const LANGUAGES = ['en', 'el'] as const
const PICKED_UP = ['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION']

// Greek money has a non-breaking space before the €.
const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')

// An order cancelled ten minutes ago, after its pickup, with no outcome yet.
function cancelled(overrides: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  return legFixture('del-1', 1, {
    status: 'CANCELED',
    legNumber: null,
    legCount: null,
    createdAt: ago(40 * MINUTE),
    cancelledBy: 'RESTAURANT',
    cancelledFromStatus: 'PICKED_UP',
    cancelledAt: ago(10 * MINUTE),
    partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
    foodOutcome: null,
    ...overrides,
  })
}

// The same order as an older server answers it: no `foodOutcome` at all.
function fromOlderServer(): PartnerDeliveryDto {
  const delivery = cancelled()
  delete delivery.foodOutcome
  return delivery
}

function renderIn(language: Language, ui: React.ReactElement) {
  return render(<I18nextProvider i18n={createI18n(language)}>{ui}</I18nextProvider>)
}

const foodLine = (root: HTMLElement = document.body) =>
  within(root).queryByTestId('returned-food')?.textContent ?? null

const originalFetch = global.fetch

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(NOW)
  resetServerClock()
})

afterEach(() => {
  jest.clearAllTimers()
  jest.useRealTimers()
  resetServerClock()
  global.fetch = originalFetch
})

describe.each(LANGUAGES)('row 386: the line about the food (%s)', (language) => {
  const words = WORDS[language]
  const line = (delivery: PartnerDeliveryDto) => {
    const view = renderIn(language, <CancelOutcome delivery={delivery} />)
    const text = foodLine(view.container)
    view.unmount()
    return text
  }

  it.each(PICKED_UP)('cancelled from %s with no outcome: the rider was told to bring it back', (from) => {
    expect(line(cancelled({ cancelledFromStatus: from }))).toBe(words.coming)
  })

  it.each([
    ['RETURNED', words.returned],
    ['NOT_RETURNED', words.notReturned],
  ] as const)('%s has its own sentence, and "told to bring it back" is gone', (foodOutcome, expected) => {
    renderIn(language, <CancelOutcome delivery={cancelled({ foodOutcome })} />)

    expect(foodLine()).toBe(expected)
    expect(document.body).not.toHaveTextContent(words.coming)
  })

  it('a recorded outcome still shows after 24 hours, never "not recorded"', () => {
    const old = ago(3 * DAY)
    expect(line(cancelled({ foodOutcome: 'RETURNED', cancelledAt: old }))).toBe(words.returned)
    expect(line(cancelled({ foodOutcome: 'NOT_RETURNED', cancelledAt: old }))).toBe(words.notReturned)
  })

  it('no outcome: still coming back one minute before 24 hours, not recorded from 24 hours on', () => {
    expect(line(cancelled({ cancelledAt: ago(DAY - MINUTE) }))).toBe(words.coming)
    expect(line(cancelled({ cancelledAt: ago(DAY) }))).toBe(words.notRecorded)
    expect(line(cancelled({ cancelledAt: ago(2 * DAY) }))).toBe(words.notRecorded)
  })

  it('the 24 hours run on the server clock when the computer is two days fast', () => {
    jest.setSystemTime(NOW + 2 * DAY)
    noteServerDate(new Date(NOW).toUTCString(), NOW + 2 * DAY, NOW + 2 * DAY)

    expect(line(cancelled({ cancelledAt: ago(10 * MINUTE) }))).toBe(words.coming)
  })

  it('the 24 hours run on the server clock when the computer is two days slow', () => {
    jest.setSystemTime(NOW - 2 * DAY)
    noteServerDate(new Date(NOW).toUTCString(), NOW - 2 * DAY, NOW - 2 * DAY)

    expect(line(cancelled({ cancelledAt: ago(DAY + MINUTE) }))).toBe(words.notRecorded)
  })

  it.each(['CREATED', 'ASSIGNING_COURIER', 'ACCEPTED', 'DISPATCHED', 'COURIER_ARRIVED_AT_PICKUP_LOCATION'])(
    'cancelled before pickup (%s): no food line, whatever the outcome field holds',
    (from) => {
      for (const foodOutcome of [null, 'RETURNED', 'NOT_RETURNED'] as const) {
        expect(line(cancelled({ cancelledFromStatus: from, foodOutcome }))).toBeNull()
      }
    },
  )

  it('a delivered order and an older server without the field: no food line', () => {
    expect(
      line(cancelled({ status: 'DROPPED_OFF', cancelledBy: null, cancelledFromStatus: null, cancelledAt: null })),
    ).toBeNull()
    expect(line(fromOlderServer())).toBeNull()
  })

  it('no cancel time, or one that cannot be read: no food line', () => {
    expect(line(cancelled({ cancelledAt: null }))).toBeNull()
    expect(line(cancelled({ cancelledAt: 'not a time' }))).toBeNull()
  })

  it('a cancelled order later moved to Failed keeps its food line', () => {
    expect(line(cancelled({ status: 'FAILED' }))).toBe(words.coming)
    expect(line(cancelled({ status: 'FAILED', foodOutcome: 'RETURNED' }))).toBe(words.returned)
  })

  it('who asked, then the food line, then the charge', () => {
    renderIn(language, <CancelOutcome delivery={cancelled()} />)

    const lines = Array.from(screen.getByTestId('cancel-outcome').children).map((child) => plain(child.textContent))
    expect(lines).toEqual([words.who, words.coming, words.charge])
  })

  it('the food line shows alone when nobody is named and nothing is charged', () => {
    renderIn(language, <CancelOutcome delivery={cancelled({ cancelledBy: null, partnerCharge: null })} />)

    expect(screen.getByTestId('cancel-outcome')).toHaveTextContent(words.coming)
    expect(foodLine()).toBe(words.coming)
  })

  it('shows on the order card', () => {
    renderIn(
      language,
      <OrderCard
        delivery={cancelled()}
        editLoading={false}
        editError={null}
        onEdit={jest.fn()}
        onCancel={jest.fn()}
        onChanged={jest.fn()}
      />,
    )

    expect(foodLine()).toBe(words.coming)
  })

  it('shows on the leg it belongs to, and on no other', () => {
    const item = groupHistory([
      cancelled({ id: 'del-1', legNumber: 1, legCount: 2, foodOutcome: 'NOT_RETURNED' }),
      cancelled({ id: 'del-2', legNumber: 2, legCount: 2, cancelledFromStatus: 'ACCEPTED' }),
    ])[0]
    if (item.kind !== 'order') throw new Error('the fixture is not a multi leg order')
    renderIn(language, <OrderLegsCard order={item} onChanged={jest.fn()} onCancelAll={jest.fn()} />)

    const lines = screen.getAllByTestId('returned-food')
    expect(lines).toHaveLength(1)
    expect(lines[0]).toHaveTextContent(words.notReturned)
  })
})

// The order page through the path the app uses: the real page, hook and polling. Only `fetch` is faked.
describe('row 386: the open order page waits for the answer', () => {
  // Each read of the order gets the next entry (the last one again after that).
  function fakeProxy(reads: PartnerDeliveryDto[], legs?: PartnerDeliveryDto[], serverMs?: number) {
    const count = { order: 0 }
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = String(input).split('?')[0]
      let result: unknown = []
      if (path === '/api/partner-proxy/deliveries/del-1') {
        result = reads[Math.min(count.order, reads.length - 1)]
        count.order += 1
      } else if (path === '/api/partner-proxy/deliveries/del-1/order-legs') {
        result = { legs: legs ?? [], missingLegNumbers: [] }
      }
      const body = { result }
      return {
        ok: true,
        status: 200,
        statusText: '',
        headers: {
          get: (name: string) =>
            serverMs !== undefined && name === 'X-Server-Date' ? new Date(serverMs).toUTCString() : null,
        },
        text: async () => JSON.stringify(body),
        json: async () => body,
      }
    }) as unknown as typeof fetch
    return count
  }

  const wait = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })

  async function open(language: Language = 'en') {
    renderIn(language, <DeliveryStatusPage />)
    await wait(0)
  }

  // Two more periods: nothing may be read any more.
  async function expectStopped(count: { order: number }, reads: number) {
    await wait(30_000)
    await wait(30_000)
    expect(count.order).toBe(reads)
  }

  it.each(
    LANGUAGES.flatMap((language) => [
      [language, 'RETURNED', WORDS[language].returned] as const,
      [language, 'NOT_RETURNED', WORDS[language].notReturned] as const,
    ]),
  )('%s: reads every 30 s, shows %s without a reload, then stops', async (language, foodOutcome, expected) => {
    const count = fakeProxy([cancelled(), cancelled(), cancelled({ foodOutcome })])
    await open(language)
    expect(foodLine()).toBe(WORDS[language].coming)
    expect(count.order).toBe(1)

    await wait(29_000)
    expect(count.order).toBe(1)
    await wait(1_000)
    expect(count.order).toBe(2)
    expect(foodLine()).toBe(WORDS[language].coming)

    await wait(30_000)
    expect(count.order).toBe(3)
    expect(foodLine()).toBe(expected)

    await expectStopped(count, 3)
  })

  it('an order moved to Failed with no outcome yet is still read', async () => {
    const count = fakeProxy([cancelled({ status: 'FAILED' }), cancelled({ status: 'FAILED', foodOutcome: 'RETURNED' })])
    await open()
    expect(foodLine()).toBe(WORDS.en.coming)

    await wait(30_000)
    expect(foodLine()).toBe(WORDS.en.returned)
    await expectStopped(count, 2)
  })

  it('at 24 hours with no answer it says nobody recorded it, and stops', async () => {
    const count = fakeProxy([cancelled({ cancelledAt: ago(DAY - 45_000) })])
    await open()
    expect(foodLine()).toBe(WORDS.en.coming)

    await wait(30_000)
    expect(foodLine()).toBe(WORDS.en.coming)
    await wait(30_000)
    expect(foodLine()).toBe(WORDS.en.notRecorded)
    await expectStopped(count, 3)
  })

  it('keeps reading on the server clock when the computer is two days fast', async () => {
    jest.setSystemTime(NOW + 2 * DAY)
    const count = fakeProxy([cancelled()], undefined, NOW)
    await open()
    expect(foodLine()).toBe(WORDS.en.coming)

    await wait(30_000)
    expect(count.order).toBe(2)
  })

  it.each([
    ['cancelled before pickup', () => cancelled({ cancelledFromStatus: 'ACCEPTED' })],
    ['delivered', () => cancelled({ status: 'DROPPED_OFF', cancelledFromStatus: null, cancelledAt: null })],
    ['an older server', fromOlderServer],
    ['already answered', () => cancelled({ foodOutcome: 'NOT_RETURNED' })],
    ['older than 24 hours', () => cancelled({ cancelledAt: ago(2 * DAY) })],
  ])('%s: stops at once', async (_name, delivery) => {
    const count = fakeProxy([delivery()])
    await open()
    expect(screen.getByTestId('order-code')).toBeInTheDocument()
    expect(count.order).toBe(1)

    await expectStopped(count, 1)
  })

  it('shows another leg’s food line in the list of legs, and this page’s once above it', async () => {
    const mine = cancelled({ id: 'del-1', legNumber: 1, legCount: 2, foodOutcome: 'RETURNED' })
    const other = cancelled({ id: 'del-2', legNumber: 2, legCount: 2, foodOutcome: 'NOT_RETURNED' })
    fakeProxy([mine], [mine, other])
    await open()

    const rows = within(screen.getByTestId('order-legs')).getAllByRole('listitem')
    expect(foodLine(rows[0])).toBeNull()
    expect(foodLine(rows[1])).toBe(WORDS.en.notReturned)
    expect(screen.getAllByText(WORDS.en.returned)).toHaveLength(1)
  })
})
