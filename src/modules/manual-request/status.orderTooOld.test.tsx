// Row 292: when the backend refuses an order past restaurantHistoryDays with ORDER_OLDER_THAN_HISTORY,
// the order status page shows the sentence in the restaurant's language (Greek or English) with the
// server's day count, and never leaks raw codes or i18n template tokens onto the screen.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { createI18n } from '../../i18n/createI18n'
import { getManualRequestApiMode } from '../../utils/manualRequestAuth'

const mockRouter = {
  query: { deliveryId: 'del-old-292' } as Record<string, unknown>,
}

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}))

jest.mock('../../utils/manualRequestAuth', () => ({
  ...jest.requireActual('../../utils/manualRequestAuth'),
  getManualRequestApiMode: jest.fn(),
}))

function mockOrderError(body: {
  code: string
  message: string
  statusCode: number
  params?: Record<string, unknown>
}) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: body.statusCode,
    json: async () => ({ error: true, result: [body] }),
  })
}

function renderStatusPage(language: 'el' | 'en') {
  // I18nextProvider hands the page a Greek or English i18n instance instead of jest.setup.js's default English one.
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <DeliveryStatusPage />
    </I18nextProvider>,
  )
}

function expectNoRawTokens(container: HTMLElement) {
  const text = container.textContent ?? ''
  expect(text).not.toContain('ORDER_OLDER_THAN_HISTORY')
  expect(text).not.toContain('DELIVERY_NOT_FOUND')
  expect(text).not.toContain('{{')
  expect(text).not.toContain('$t(')
}

describe('DeliveryStatusPage: order older than history period (row 292)', () => {
  const realFetch = global.fetch

  beforeEach(() => {
    jest.resetAllMocks()
    mockRouter.query = { deliveryId: 'del-old-292' }
    ;(getManualRequestApiMode as jest.Mock).mockReturnValue('partner')
  })

  afterEach(() => {
    global.fetch = realFetch
  })

  it.each([
    [
      'el',
      30,
      'MANY',
      'Η παραγγελία είναι παλαιότερη από 30 ημέρες. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    ],
    [
      'el',
      7,
      'MANY',
      'Η παραγγελία είναι παλαιότερη από 7 ημέρες. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    ],
    [
      'el',
      1,
      'ONE',
      'Η παραγγελία είναι παλαιότερη από 1 ημέρα. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    ],
    [
      'en',
      30,
      'MANY',
      'This order is older than 30 days. The co-op can look it up for you.',
    ],
    [
      'en',
      1,
      'ONE',
      'This order is older than 1 day. The co-op can look it up for you.',
    ],
  ] as const)(
    'shows the translated sentence in %s for %i days (%s) with no raw code or placeholders',
    async (language, days, unit, expected) => {
      const unitWord = unit === 'ONE' ? 'day' : 'days'
      mockOrderError({
        code: 'ORDER_OLDER_THAN_HISTORY',
        message: `This order is older than ${days} ${unitWord}. The co-op can look it up for you.`,
        statusCode: 404,
        params: { days, unit },
      })

      const { container } = renderStatusPage(language)

      expect(await screen.findByText(expected)).toBeInTheDocument()
      expectNoRawTokens(container)
    },
  )

  it.each([
    ['el', 'Η παραγγελία δεν βρέθηκε.'],
    ['en', 'This order was not found.'],
  ] as const)(
    'still shows the not-found sentence in %s for an unknown order or another restaurant’s old order',
    async (language, expected) => {
      mockOrderError({
        code: 'DELIVERY_NOT_FOUND',
        message: 'Delivery not found',
        statusCode: 404,
      })

      const { container } = renderStatusPage(language)

      expect(await screen.findByText(expected)).toBeInTheDocument()
      expectNoRawTokens(container)
    },
  )

  it('shows the server English sentence on a pre-row-292 server that sends DELIVERY_NOT_FOUND for an old order', async () => {
    const older = 'This order is older than 30 days. The co-op can look it up for you.'
    mockOrderError({
      code: 'DELIVERY_NOT_FOUND',
      message: older,
      statusCode: 404,
    })

    const { container } = renderStatusPage('el')

    expect(await screen.findByText(older)).toBeInTheDocument()
    expect(screen.queryByText('Η παραγγελία δεν βρέθηκε.')).not.toBeInTheDocument()
    expectNoRawTokens(container)
  })

  it('shows the Greek general load-failed line instead of server words on a 500 error', async () => {
    mockOrderError({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      statusCode: 500,
    })

    const { container } = renderStatusPage('el')

    expect(await screen.findByText('Η παραγγελία δεν φόρτωσε. Δοκιμάστε ξανά σε λίγο.')).toBeInTheDocument()
    expect(screen.queryByText('Internal server error')).not.toBeInTheDocument()
    expectNoRawTokens(container)
  })
})
