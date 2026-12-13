// Row 242 (test round F7): each time on the order page is named for what it holds and moves with the order.
// Written from the row's Done when, the review's request-web cases and decisions run9.50/run9.51, not from the code.
// Through the path the app uses: the real order page, the real useGetManualRequestDeliveryQuery (usePolledFetch),
// delayDeliveryReady and manualRequestFetch. Only `fetch` (the partner proxy) and Next's router, head and link are
// faked, and the API mode is set through the same environment variable the app reads.
// (Not under src/pages/: Next.js would treat it as a route.)
import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { formatDateTime } from '../../utils/format'
import { legFixture } from '../legs/legFixtures'
import type { ManualRequestDeliveryDto, PartnerDeliveryDto } from './types'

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

// The labels, as each language must read them (row 242: the same words as adminweb's).
const LABELS = {
  en: {
    pickedUp: 'Picked up',
    pickupTime: 'Pickup time',
    estimate: 'Estimated delivery',
    asked: 'Drop off time asked',
    delivered: 'Delivered',
    oldReady: 'Dropoff ready',
    oldEta: 'Dropoff ETA',
    schedule: 'Schedule',
  },
  el: {
    pickedUp: 'Παραλήφθηκε',
    pickupTime: 'Ώρα παραλαβής',
    estimate: 'Εκτιμώμενη ώρα παράδοσης',
    asked: 'Ζητούμενη ώρα παράδοσης',
    delivered: 'Παραδόθηκε',
    oldReady: 'Έτοιμο για παράδοση',
    oldEta: 'Εκτιμώμενη άφιξη',
    schedule: 'Χρόνοι',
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

function adminOrder(overrides: Partial<ManualRequestDeliveryDto> = {}): ManualRequestDeliveryDto {
  return {
    id: 'del-1',
    status: 'ACCEPTED',
    pickupName: 'Nosh',
    pickupPhoneNumber: '+302421012345',
    pickupBusinessName: 'Nosh',
    pickupNotes: null,
    pickupLocationId: 'loc-p',
    pickupReadyAt: PICKUP_READY_AT,
    pickupDeadlineAt: PICKUP_DEADLINE,
    dropoffName: 'Vassilis',
    dropoffPhoneNumber: '+306911223344',
    dropoffBusinessName: null,
    dropoffNotes: null,
    dropoffLocationId: 'loc-d',
    dropoffReadyAt: DROPOFF_READY_AT,
    dropoffEta: ETA,
    dropoffDeadlineAt: DROPOFF_DEADLINE,
    deliverableAction: 'HAND_TO_CUSTOMER',
    undeliverableAction: null,
    currencyCode: 'EUR',
    totalCost: 356,
    pay: 300,
    fee: 56,
    deliveryQuoteId: 'quote-1',
    courierId: null,
    partnerId: null,
    orderReference: null,
    createdAt: recentIso(),
    updatedAt: recentIso(),
    ...overrides,
  }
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
    if (method === 'GET' && (path === '/api/partner-proxy/deliveries/del-1' || path === '/api/partner-proxy/delivery/del-1')) {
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

// Every label and value pair on the page (DetailList renders a <dt> and its <dd>), in page order.
function shownLines(): Array<[string, string]> {
  return Array.from(document.querySelectorAll('dt')).map((dt) => [
    (dt.textContent ?? '').trim(),
    (dt.nextElementSibling?.textContent ?? '').trim(),
  ])
}

function valueOf(label: string): string | undefined {
  return shownLines().find(([shown]) => shown === label)?.[1]
}

function labelsShown(): string[] {
  return shownLines().map(([label]) => label)
}

// The order page's Schedule section's labels, in order.
function scheduleLabels(lang: Language): string[] {
  const section = screen.getByText(LABELS[lang].schedule).closest('section')!
  return Array.from(section.querySelectorAll('dt')).map((dt) => (dt.textContent ?? '').trim())
}

const at = (iso: string | null, lang: Language = 'en') => formatDateTime(iso, lang)

const originalFetch = global.fetch
const originalMode = process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE

beforeEach(() => {
  mockRouter.query = { deliveryId: 'del-1' }
  process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE = 'partner'
})

afterEach(() => {
  global.fetch = originalFetch
  if (originalMode === undefined) delete process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE
  else process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE = originalMode
})

async function openOrder(order: unknown, lang: Language = 'en') {
  const calls = fakeProxy([order])
  showPage(lang)
  await screen.findByText(LABELS[lang].schedule)
  return calls
}

describe('row 242: the order page names each time for what it holds (restaurant view)', () => {
  describe('1. "Picked up" only when the status, or the status a cancel came from, proves it', () => {
    it.each(['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION', 'DROPPED_OFF'])(
      '%s: "Picked up" with the pickup moment (pickupReadyAt)',
      async (status) => {
        await openOrder(partnerOrder({ status }))

        expect(valueOf('Picked up')).toBe(at(PICKUP_READY_AT))
        expect(labelsShown()).not.toContain('Pickup time')
      },
    )

    it.each(['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION'])(
      'CANCELED from %s: "Picked up" with the pickup moment',
      async (from) => {
        await openOrder(partnerOrder({ status: 'CANCELED', cancelledFromStatus: from }))

        expect(valueOf('Picked up')).toBe(at(PICKUP_READY_AT))
      },
    )

    it.each(['CREATED', 'ASSIGNING_COURIER', 'ACCEPTED', 'DISPATCHED', 'COURIER_ARRIVED_AT_PICKUP_LOCATION'])(
      '%s, with a pickupReadyAt present: no pickup line at all (left out, not guessed)',
      async (status) => {
        await openOrder(partnerOrder({ status }))

        expect(labelsShown()).not.toContain('Picked up')
        // The restaurant's view leaves the line out rather than naming the asked ready time a second way;
        // the ready time has its own line in ReadyControls.
        expect(labelsShown()).not.toContain('Pickup time')
        expect(screen.getByText('Ready at 12:20')).toBeInTheDocument()
      },
    )

    it.each([
      ['ACCEPTED', 'ACCEPTED'],
      ['no cancel status (null)', null],
    ])('CANCELED from %s: no "Picked up", though pickupReadyAt is set', async (_name, from) => {
      await openOrder(partnerOrder({ status: 'CANCELED', cancelledFromStatus: from }))

      expect(labelsShown()).not.toContain('Picked up')
    })

    it('CANCELED from an older server that sends no cancelledFromStatus: no "Picked up"', async () => {
      const order = partnerOrder({ status: 'CANCELED' })
      delete order.cancelledFromStatus
      await openOrder(order)

      expect(labelsShown()).not.toContain('Picked up')
    })

    it('FAILED: no "Picked up", though pickupReadyAt is set', async () => {
      await openOrder(partnerOrder({ status: 'FAILED' }))

      expect(labelsShown()).not.toContain('Picked up')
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

      expect(valueOf('Estimated delivery')).toBe(at(ETA))
      expect(labelsShown()).not.toContain('Dropoff ETA')
    })

    it.each([
      ['DROPPED_OFF', null],
      ['CANCELED', 'PICKED_UP'],
      ['CANCELED', 'ACCEPTED'],
      ['FAILED', null],
    ])('%s (cancelled from %s): no estimate once the order has ended', async (status, from) => {
      await openOrder(partnerOrder({ status, cancelledFromStatus: from }))

      expect(labelsShown()).not.toContain('Estimated delivery')
      expect(labelsShown()).not.toContain('Dropoff ETA')
      // Its time appears nowhere under another name either.
      expect(shownLines().map(([, value]) => value)).not.toContain(at(ETA))
    })
  })

  describe('3. "Delivered" on a delivered order, else "Drop off time asked", each with dropoffReadyAt', () => {
    it('DROPPED_OFF: "Delivered" with the delivered moment, never "Dropoff ready" or "Drop off time asked"', async () => {
      await openOrder(partnerOrder({ status: 'DROPPED_OFF' }))

      expect(valueOf('Delivered')).toBe(at(DROPOFF_READY_AT))
      expect(labelsShown()).not.toContain('Drop off time asked')
      expect(labelsShown()).not.toContain('Dropoff ready')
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
      expect(labelsShown()).not.toContain('Delivered')
      expect(labelsShown()).not.toContain('Dropoff ready')
    })

    it('no drop off time asked: the line reads an em dash, still under "Drop off time asked"', async () => {
      await openOrder(partnerOrder({ status: 'ACCEPTED', dropoffReadyAt: null }))

      expect(valueOf('Drop off time asked')).toBe('—')
    })

    it('the Schedule lines in order: Picked up, Estimated delivery, Drop off time asked, then the two deadlines', async () => {
      await openOrder(partnerOrder({ status: 'ON_THE_WAY' }))

      expect(scheduleLabels('en')).toEqual([
        'Picked up',
        'Estimated delivery',
        'Drop off time asked',
        'Pickup deadline',
        'Dropoff deadline',
      ])
      expect(valueOf('Pickup deadline')).toBe(at(PICKUP_DEADLINE))
      expect(valueOf('Dropoff deadline')).toBe(at(DROPOFF_DEADLINE))
    })
  })

  describe('4. the Greek labels', () => {
    it('a picked up order in Greek: «Παραλήφθηκε», «Εκτιμώμενη ώρα παράδοσης», «Ζητούμενη ώρα παράδοσης»', async () => {
      await openOrder(partnerOrder({ status: 'PICKED_UP' }), 'el')

      expect(scheduleLabels('el')).toEqual([
        'Παραλήφθηκε',
        'Εκτιμώμενη ώρα παράδοσης',
        'Ζητούμενη ώρα παράδοσης',
        'Προθεσμία παραλαβής',
        'Προθεσμία παράδοσης',
      ])
      expect(valueOf('Παραλήφθηκε')).toBe(at(PICKUP_READY_AT, 'el'))
      expect(valueOf('Εκτιμώμενη ώρα παράδοσης')).toBe(at(ETA, 'el'))
      expect(valueOf('Ζητούμενη ώρα παράδοσης')).toBe(at(DROPOFF_READY_AT, 'el'))
    })

    it('a delivered order in Greek: «Παραδόθηκε» with the delivered moment, no estimate, no «Έτοιμο για παράδοση»', async () => {
      await openOrder(partnerOrder({ status: 'DROPPED_OFF' }), 'el')

      expect(scheduleLabels('el')).toEqual([
        'Παραλήφθηκε',
        'Παραδόθηκε',
        'Προθεσμία παραλαβής',
        'Προθεσμία παράδοσης',
      ])
      expect(valueOf('Παραδόθηκε')).toBe(at(DROPOFF_READY_AT, 'el'))
      expect(labelsShown()).not.toContain('Εκτιμώμενη ώρα παράδοσης')
      expect(labelsShown()).not.toContain('Έτοιμο για παράδοση')
    })

    it('the English delivered order reads the same lines in English', async () => {
      await openOrder(partnerOrder({ status: 'DROPPED_OFF' }))

      expect(scheduleLabels('en')).toEqual(['Picked up', 'Delivered', 'Pickup deadline', 'Dropoff deadline'])
    })
  })

  describe('6. the times move with the order', () => {
    it('after a +10, the page reads the order again and shows the new estimate the backend answered', async () => {
      const before = partnerOrder({ status: 'ACCEPTED' })
      const after = partnerOrder({ status: 'ACCEPTED', readyAt: '2026-12-13T10:30:00Z', dropoffEta: LATER_ETA })
      const calls = fakeProxy([before, after], after)
      showPage()
      await screen.findByText('Schedule')
      expect(valueOf('Estimated delivery')).toBe(at(ETA))

      fireEvent.click(screen.getByRole('button', { name: '+10' }))

      await waitFor(() => expect(valueOf('Estimated delivery')).toBe(at(LATER_ETA)))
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
      await screen.findByText('Schedule')
      expect(scheduleLabels('en')).toEqual([
        'Estimated delivery',
        'Drop off time asked',
        'Pickup deadline',
        'Dropoff deadline',
      ])
      expect(valueOf('Estimated delivery')).toBe(at(ETA))

      fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
      await waitFor(() => expect(valueOf('Picked up')).toBe(at('2026-12-13T10:24:00Z')))
      expect(valueOf('Estimated delivery')).toBe(at(PICKUP_ETA))
      expect(valueOf('Drop off time asked')).toBe('—')

      fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
      await waitFor(() => expect(valueOf('Delivered')).toBe(at('2026-12-13T10:49:00Z')))
      expect(valueOf('Picked up')).toBe(at('2026-12-13T10:24:00Z'))
      expect(labelsShown()).not.toContain('Estimated delivery')
      expect(labelsShown()).not.toContain('Drop off time asked')
    })
  })
})

describe('row 242: 5. the older admin mode view uses the same names', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE = 'admin'
  })

  async function openAdmin(order: ManualRequestDeliveryDto, lang: Language = 'en') {
    const calls = fakeProxy([order])
    showPage(lang)
    await waitFor(() => expect(document.querySelectorAll('dt').length).toBeGreaterThan(0))
    return calls
  }

  it('before pickup: "Pickup time" with pickupReadyAt, "Drop off time asked", "Estimated delivery"', async () => {
    const calls = await openAdmin(adminOrder({ status: 'ACCEPTED' }))

    expect(calls[0].url).toBe('/api/partner-proxy/delivery/del-1')
    expect(valueOf('Pickup time')).toBe(at(PICKUP_READY_AT))
    expect(labelsShown()).not.toContain('Picked up')
    expect(valueOf('Drop off time asked')).toBe(at(DROPOFF_READY_AT))
    expect(valueOf('Estimated delivery')).toBe(at(ETA))
    expect(labelsShown()).not.toContain('Ready')
    expect(labelsShown()).not.toContain('ETA')
  })

  it.each(['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION'])(
    '%s: "Picked up" with the pickup moment, the estimate still shown',
    async (status) => {
      await openAdmin(adminOrder({ status }))

      expect(valueOf('Picked up')).toBe(at(PICKUP_READY_AT))
      expect(labelsShown()).not.toContain('Pickup time')
      expect(valueOf('Estimated delivery')).toBe(at(ETA))
      expect(valueOf('Drop off time asked')).toBe(at(DROPOFF_READY_AT))
    },
  )

  it('delivered: "Picked up", "Delivered" with the delivered moment, no estimate', async () => {
    await openAdmin(adminOrder({ status: 'DROPPED_OFF' }))

    expect(valueOf('Picked up')).toBe(at(PICKUP_READY_AT))
    expect(valueOf('Delivered')).toBe(at(DROPOFF_READY_AT))
    expect(labelsShown()).not.toContain('Estimated delivery')
    expect(labelsShown()).not.toContain('Drop off time asked')
  })

  it.each(['CANCELED', 'FAILED'])('%s: the neutral "Pickup time", no estimate (this answer has no cancel status)', async (status) => {
    await openAdmin(adminOrder({ status }))

    expect(valueOf('Pickup time')).toBe(at(PICKUP_READY_AT))
    expect(labelsShown()).not.toContain('Picked up')
    expect(labelsShown()).not.toContain('Estimated delivery')
    expect(valueOf('Drop off time asked')).toBe(at(DROPOFF_READY_AT))
  })

  it('in Greek, before pickup: «Ώρα παραλαβής», «Ζητούμενη ώρα παράδοσης», «Εκτιμώμενη ώρα παράδοσης»', async () => {
    await openAdmin(adminOrder({ status: 'ACCEPTED' }), 'el')
    expect(valueOf('Ώρα παραλαβής')).toBe(at(PICKUP_READY_AT, 'el'))
    expect(valueOf('Ζητούμενη ώρα παράδοσης')).toBe(at(DROPOFF_READY_AT, 'el'))
    expect(valueOf('Εκτιμώμενη ώρα παράδοσης')).toBe(at(ETA, 'el'))
    expect(labelsShown()).not.toContain('Έτοιμο')
    expect(labelsShown()).not.toContain('Εκτιμώμενη άφιξη')
  })

  it('in Greek, a delivered order: «Παραλήφθηκε» and «Παραδόθηκε», no estimate', async () => {
    await openAdmin(adminOrder({ status: 'DROPPED_OFF' }), 'el')
    expect(valueOf('Παραλήφθηκε')).toBe(at(PICKUP_READY_AT, 'el'))
    expect(valueOf('Παραδόθηκε')).toBe(at(DROPOFF_READY_AT, 'el'))
    expect(labelsShown()).not.toContain('Εκτιμώμενη ώρα παράδοσης')
  })
})
