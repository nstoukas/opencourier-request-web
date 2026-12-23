// Row 242 (test round F7): each time on the order page is named for what it holds and moves with the order.
// Written from the row's Done when, the review's request-web cases and decisions run9.50/run9.51, not from the code.
// Through the path the app uses: the real order page, the real useGetManualRequestDeliveryQuery (usePolledFetch),
// delayDeliveryReady and manualRequestFetch. Only `fetch` (the partner proxy) and Next's router, head and link are
// faked.
// (Not under src/pages/: Next.js would treat it as a route.)
import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { stepNamed } from '../../test-utils/orderPageDom'
import { formatDateTime, formatTime } from '../../utils/format'
import { legFixture } from '../legs/legFixtures'
import type { PartnerDeliveryDto } from './types'

const mockRouter = { query: { deliveryId: 'del-1' } as Record<string, any> }
jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}))

// Distinct times, so each line can only be showing the field it names.
const PICKUP_READY_AT = '2026-12-13T10:05:00Z' // asked ready time before pickup, the pickup moment after it
const READY_AT = '2026-12-13T10:20:00Z'
const ETA = '2026-12-13T10:33:00Z'
const LATER_ETA = '2026-12-13T10:43:00Z' // as the backend answers after a +10
const PICKUP_ETA = '2026-12-13T10:52:00Z' // as the backend answers after the pickup
const DROPOFF_READY_AT = '2026-12-13T10:47:00Z' // asked drop off time before delivery, the delivered moment after it
const PICKUP_DEADLINE = '2026-12-13T10:15:00Z'
const DROPOFF_DEADLINE = '2026-12-13T11:30:00Z'

// The words, as each language must read them. Spec 0096 moved the times: a pickup and a delivery stand beside their
// step (the time of day alone), the estimate under the next sentence, the asked time and the deadlines under More.
const LABELS = {
  en: {
    pickedUp: 'Picked up',
    delivered: 'Delivered',
    estimate: 'Estimated delivery',
    asked: 'Drop off time asked',
    pickupDeadline: 'Pickup deadline',
    dropoffDeadline: 'Drop off deadline',
  },
  el: {
    pickedUp: 'Παραλήφθηκε',
    delivered: 'Παραδόθηκε',
    estimate: 'Εκτιμώμενη παράδοση',
    asked: 'Ζητούμενη ώρα παράδοσης',
    pickupDeadline: 'Προθεσμία παραλαβής',
    dropoffDeadline: 'Προθεσμία παράδοσης',
  },
} as const

const recentIso = () => new Date(Date.now() - 10 * 60_000).toISOString()

function partnerOrder(overrides: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  return legFixture('del-1', 1, {
    status: 'ACCEPTED',
    createdAt: recentIso(),
    legNumber: null,
    legCount: null,
    pickupReadyAt: PICKUP_READY_AT,
    readyAt: READY_AT,
    dropoffEta: ETA,
    dropoffReadyAt: DROPOFF_READY_AT,
    pickupDeadlineAt: PICKUP_DEADLINE,
    dropoffDeadlineAt: DROPOFF_DEADLINE,
    cancelledFromStatus: null,
    ...overrides,
  })
}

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

type Call = { url: string; method: string; body: any }

// A fake partner proxy. GET of the order answers the next entry of `reads` (the last again after that);
// POST ready-delay answers `delayed`. Anything else answers an empty list.
function fakeProxy(reads: unknown[], delayed?: unknown) {
  const calls: Call[] = []
  let readIndex = 0
  global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = (init?.method ?? 'GET').toUpperCase()
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ url, method, body })
    const path = url.split('?')[0]
    if (method === 'GET' && path === '/api/partner-proxy/deliveries/del-1') {
      const read = reads[Math.min(readIndex, reads.length - 1)]
      readIndex += 1
      return answer(200, { result: read })
    }
    if (method === 'POST' && path === '/api/partner-proxy/deliveries/del-1/ready-delay') {
      return answer(201, { result: delayed })
    }
    return answer(200, { result: [] })
  }) as unknown as typeof fetch
  return calls
}

function showPage(lang: Language = 'en') {
  const i18n = createI18n(lang)
  return render(
    <I18nextProvider i18n={i18n}>
      <DeliveryStatusPage />
    </I18nextProvider>,
  )
}

// Every label and value pair under More (DetailList renders a <dt> and its <dd>), in page order.
function shownLines(): Array<[string, string]> {
  return Array.from(screen.getByTestId('order-more').querySelectorAll('dt')).map((dt) => [
    (dt.textContent ?? '').trim(),
    (dt.nextElementSibling?.textContent ?? '').trim(),
  ])
}

function valueOf(label: string): string | undefined {
  return shownLines().find(([shown]) => shown === label)?.[1]
}

// The three time lines More can hold (AC-20), in the order shown.
function timeLines(lang: Language): string[] {
  const words = LABELS[lang]
  const times: string[] = [words.asked, words.pickupDeadline, words.dropoffDeadline]
  return shownLines()
    .map(([label]) => label)
    .filter((label) => times.includes(label))
}

const at = (iso: string | null, lang: Language = 'en') => formatDateTime(iso, lang)
// Beside a step. These fixtures are of another day than today, so the step names the day too.
const clock = (iso: string | null, lang: Language = 'en') => formatDateTime(iso, lang)
// Matches that moment however it is written, for the checks that it stands nowhere.
const anywhere = (iso: string) => new RegExp(formatTime(iso, 'en'))

// The time beside the step of this name, or null when the step shows none.
const stepTime = (name: string) => stepNamed(name)?.time ?? null

// The estimate line under the next sentence, or null when there is none.
function estimateLine(lang: Language = 'en'): string | null {
  return screen.queryByText(new RegExp(`^${LABELS[lang].estimate}: `))?.textContent ?? null
}
const estimateAt = (iso: string, lang: Language = 'en') => `${LABELS[lang].estimate}: ${at(iso, lang)}`

const originalFetch = global.fetch

beforeEach(() => {
  mockRouter.query = { deliveryId: 'del-1' }
})

afterEach(() => {
  global.fetch = originalFetch
})

async function openOrder(order: unknown, lang: Language = 'en') {
  const calls = fakeProxy([order])
  showPage(lang)
  await screen.findByTestId('order-more')
  return calls
}

describe('row 242: the order page names each time for what it holds (restaurant view)', () => {
  describe('1. "Picked up" only when the status, or the status a cancel came from, proves it', () => {
    it.each(['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION', 'DROPPED_OFF'])(
      '%s: "Picked up" with the pickup moment (pickupReadyAt)',
      async (status) => {
        await openOrder(partnerOrder({ status }))

        expect(stepTime('Picked up')).toBe(clock(PICKUP_READY_AT))
      },
    )

    it.each(['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION'])(
      'CANCELED from %s: "Picked up" with the pickup moment',
      async (from) => {
        await openOrder(partnerOrder({ status: 'CANCELED', cancelledFromStatus: from }))

        expect(stepTime('Picked up')).toBe(clock(PICKUP_READY_AT))
      },
    )

    it.each(['CREATED', 'ASSIGNING_COURIER', 'ACCEPTED', 'DISPATCHED', 'COURIER_ARRIVED_AT_PICKUP_LOCATION'])(
      '%s, with a pickupReadyAt present: no pickup time at all (left out, not guessed)',
      async (status) => {
        await openOrder(partnerOrder({ status }))

        // The step is still named, as one to come, with no time beside it.
        expect(stepNamed('Picked up')).toEqual({ state: 'todo', words: 'Picked up', time: null })
        // The ready time has its own line in ReadyControls.
        expect(screen.queryByText(anywhere(PICKUP_READY_AT))).not.toBeInTheDocument()
        expect(screen.getByText('Ready at 12:20')).toBeInTheDocument()
      },
    )

    it.each([
      ['ACCEPTED', 'ACCEPTED'],
      ['no cancel status (null)', null],
    ])('CANCELED from %s: no "Picked up", though pickupReadyAt is set', async (_name, from) => {
      await openOrder(partnerOrder({ status: 'CANCELED', cancelledFromStatus: from }))

      expect(stepTime('Picked up')).toBeNull()
      expect(screen.queryByText(anywhere(PICKUP_READY_AT))).not.toBeInTheDocument()
    })

    it('CANCELED from an older server that sends no cancelledFromStatus: no "Picked up"', async () => {
      const order = partnerOrder({ status: 'CANCELED' })
      delete order.cancelledFromStatus
      await openOrder(order)

      expect(stepTime('Picked up')).toBeNull()
      expect(screen.queryByText(anywhere(PICKUP_READY_AT))).not.toBeInTheDocument()
    })

    it('FAILED: no "Picked up", though pickupReadyAt is set', async () => {
      await openOrder(partnerOrder({ status: 'FAILED' }))

      expect(stepTime('Picked up')).toBeNull()
      expect(screen.queryByText(anywhere(PICKUP_READY_AT))).not.toBeInTheDocument()
    })
  })

  describe('2. "Estimated delivery" (dropoffEta) only while the order is on its way', () => {
    it.each([
      'CREATED',
      'ASSIGNING_COURIER',
      'ACCEPTED',
      'DISPATCHED',
      'COURIER_ARRIVED_AT_PICKUP_LOCATION',
      'PICKED_UP',
      'ON_THE_WAY',
      'COURIER_ARRIVED_AT_DROPOFF_LOCATION',
    ])('%s: "Estimated delivery" with dropoffEta', async (status) => {
      await openOrder(partnerOrder({ status }))

      expect(estimateLine()).toBe(estimateAt(ETA))
    })

    it.each([
      ['DROPPED_OFF', null],
      ['CANCELED', 'PICKED_UP'],
      ['CANCELED', 'ACCEPTED'],
      ['FAILED', null],
    ])('%s (cancelled from %s): no estimate once the order has ended', async (status, from) => {
      await openOrder(partnerOrder({ status, cancelledFromStatus: from }))

      expect(estimateLine()).toBeNull()
      // Its time appears nowhere under another name either.
      expect(document.body).not.toHaveTextContent(at(ETA))
      expect(document.body).not.toHaveTextContent(clock(ETA))
    })
  })

  describe('3. "Delivered" on a delivered order, else "Drop off time asked", each with dropoffReadyAt', () => {
    it('DROPPED_OFF: "Delivered" with the delivered moment, never "Drop off time asked"', async () => {
      await openOrder(partnerOrder({ status: 'DROPPED_OFF' }))

      expect(stepTime('Delivered')).toBe(clock(DROPOFF_READY_AT))
      expect(timeLines('en')).toEqual(['Pickup deadline', 'Drop off deadline'])
    })

    it.each([
      ['ACCEPTED', null],
      ['PICKED_UP', null],
      ['ON_THE_WAY', null],
      ['COURIER_ARRIVED_AT_DROPOFF_LOCATION', null],
      ['CANCELED', 'ON_THE_WAY'],
      ['FAILED', null],
    ])('%s (cancelled from %s): "Drop off time asked" with dropoffReadyAt, never "Delivered"', async (status, from) => {
      await openOrder(partnerOrder({ status, cancelledFromStatus: from }))

      expect(valueOf('Drop off time asked')).toBe(at(DROPOFF_READY_AT))
      expect(stepTime('Delivered')).toBeNull()
    })

    it('no drop off time asked: no such line (AC-20: the asked time shows only when set)', async () => {
      await openOrder(partnerOrder({ status: 'ACCEPTED', dropoffReadyAt: null }))

      expect(timeLines('en')).toEqual(['Pickup deadline', 'Drop off deadline'])
    })

    it('the time lines under More: the two deadlines and the asked drop off time between them', async () => {
      await openOrder(partnerOrder({ status: 'ON_THE_WAY' }))

      expect(timeLines('en')).toEqual(['Pickup deadline', 'Drop off time asked', 'Drop off deadline'])
      expect(valueOf('Pickup deadline')).toBe(at(PICKUP_DEADLINE))
      expect(valueOf('Drop off deadline')).toBe(at(DROPOFF_DEADLINE))
    })
  })

  describe('4. the Greek words', () => {
    it('a picked up order in Greek: «Παραλήφθηκε», «Εκτιμώμενη παράδοση», «Ζητούμενη ώρα παράδοσης»', async () => {
      await openOrder(partnerOrder({ status: 'PICKED_UP' }), 'el')

      expect(timeLines('el')).toEqual(['Προθεσμία παραλαβής', 'Ζητούμενη ώρα παράδοσης', 'Προθεσμία παράδοσης'])
      expect(stepTime('Παραλήφθηκε')).toBe(clock(PICKUP_READY_AT, 'el'))
      expect(estimateLine('el')).toBe(estimateAt(ETA, 'el'))
      expect(valueOf('Ζητούμενη ώρα παράδοσης')).toBe(at(DROPOFF_READY_AT, 'el'))
    })

    it('a delivered order in Greek: «Παραδόθηκε» with the delivered moment and no estimate', async () => {
      await openOrder(partnerOrder({ status: 'DROPPED_OFF' }), 'el')

      expect(timeLines('el')).toEqual(['Προθεσμία παραλαβής', 'Προθεσμία παράδοσης'])
      expect(stepTime('Παραλήφθηκε')).toBe(clock(PICKUP_READY_AT, 'el'))
      expect(stepTime('Παραδόθηκε')).toBe(clock(DROPOFF_READY_AT, 'el'))
      expect(estimateLine('el')).toBeNull()
    })
  })

  describe('6. the times move with the order', () => {
    it('after a +10, the page reads the order again and shows the new estimate the backend answered', async () => {
      const before = partnerOrder({ status: 'ACCEPTED' })
      const after = partnerOrder({ status: 'ACCEPTED', readyAt: '2026-12-13T10:30:00Z', dropoffEta: LATER_ETA })
      const calls = fakeProxy([before, after], after)
      showPage()
      await screen.findByTestId('order-more')
      expect(estimateLine()).toBe(estimateAt(ETA))

      fireEvent.click(screen.getByRole('button', { name: '+10' }))

      await waitFor(() => expect(estimateLine()).toBe(estimateAt(LATER_ETA)))
      const delay = calls.find((call) => call.method === 'POST' && call.url.endsWith('/ready-delay'))
      expect(delay?.body).toEqual({ minutes: 10, expectedReadyAt: READY_AT })
      // The new estimate came from a fresh read of the order, through the partner proxy.
      expect(
        calls.filter((call) => call.method === 'GET' && call.url === '/api/partner-proxy/deliveries/del-1'),
      ).toHaveLength(2)
    })

    it('a read after pickup, then after delivery: the lines follow the order', async () => {
      const accepted = partnerOrder({ status: 'ACCEPTED', dropoffReadyAt: null })
      const pickedUp = partnerOrder({
        status: 'PICKED_UP',
        pickupReadyAt: '2026-12-13T10:24:00Z',
        dropoffEta: PICKUP_ETA,
        dropoffReadyAt: null,
      })
      const delivered = partnerOrder({
        status: 'DROPPED_OFF',
        pickupReadyAt: '2026-12-13T10:24:00Z',
        dropoffEta: PICKUP_ETA,
        dropoffReadyAt: '2026-12-13T10:49:00Z',
      })
      fakeProxy([accepted, pickedUp, delivered])
      showPage()
      await screen.findByTestId('order-more')
      expect(timeLines('en')).toEqual(['Pickup deadline', 'Drop off deadline'])
      expect(stepTime('Picked up')).toBeNull()
      expect(estimateLine()).toBe(estimateAt(ETA))

      fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
      await waitFor(() => expect(stepTime('Picked up')).toBe(clock('2026-12-13T10:24:00Z')))
      expect(estimateLine()).toBe(estimateAt(PICKUP_ETA))
      expect(stepTime('Delivered')).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
      await waitFor(() => expect(stepTime('Delivered')).toBe(clock('2026-12-13T10:49:00Z')))
      expect(stepTime('Picked up')).toBe(clock('2026-12-13T10:24:00Z'))
      expect(estimateLine()).toBeNull()
      expect(timeLines('en')).toEqual(['Pickup deadline', 'Drop off deadline'])
    })
  })
})
