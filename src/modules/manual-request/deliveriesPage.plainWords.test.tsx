// Row 241: My Orders names each order by # plus its 6-char order code (never the full 25-char id)
// and shows the restaurant's own reference on its own labelled line, hiding system quote ids.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import DeliveriesPage from '../../pages/manual-request/deliveries/index'
import {
  useListManualRequestDeliveriesQuery,
  useUpdateManualRequestDeliveryMutation,
  useCancelManualRequestDeliveryMutation,
  useWaitRecordQuery,
} from '../../api/manualRequestApi'
import { answeringAsAsked } from '../../test-utils/listAnswer'

// My Orders reads its tab from the address (spec 0097): here the bare one, In progress.
jest.mock('next/router', () => ({ useRouter: () => ({ query: {}, pathname: '/manual-request/deliveries' }) }))
jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))

jest.mock('../../hooks/usePartnerSession', () => ({
  usePartnerSession: jest.fn(),
}))

jest.mock('../../api/manualRequestApi', () => ({
  fetchPartnerDelivery: jest.fn(),
  delayDeliveryReady: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
  useListManualRequestDeliveriesQuery: jest.fn(),
  useUpdateManualRequestDeliveryMutation: jest.fn(),
  useCancelManualRequestDeliveryMutation: jest.fn(),
  useWaitRecordQuery: jest.fn(),
}))

const FULL_ID = 'cly999888777666555473tlme'
const QUOTE_CUID = 'cm11122233344455566677788'
const OTHER_CUID = 'cm99988877766655544433322'

function makeOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: FULL_ID,
    status: 'ACCEPTED',
    orderReference: 'ORD-12345',
    quoteId: QUOTE_CUID,
    deliveryQuoteId: 'dq-internal-1',
    totalCost: 500,
    currencyCode: 'EUR',
    createdAt: '2026-12-12T10:00:00.000Z',
    pickup: { pickupName: 'Nosh', city: 'Volos' },
    dropoff: { dropoffName: 'Elena K.', city: 'Volos' },
    ...overrides,
  }
}

function renderList(deliveries: Record<string, unknown>[], lang: 'en' | 'el' = 'en') {
  ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
    data: {
      data: deliveries,
      pagination: { currentPage: 1, totalPages: 1 },
      historyDays: 30,
    },
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  }))
  return render(
    <I18nextProvider i18n={createI18n(lang)}>
      <DeliveriesPage />
    </I18nextProvider>,
  )
}

describe('My Orders cards: order code and reference line (row 241)', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    ;(useUpdateManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(useCancelManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(useWaitRecordQuery as jest.Mock).mockReturnValue({
      data: undefined,
      error: undefined,
      isLoading: false,
      refetch: jest.fn(),
    })
  })

  it('shows "#" plus the last 6 characters of the id and never the full 25-character id', () => {
    renderList([makeOrder()], 'en')

    const code = screen.getByTestId('order-code')
    expect(code).toHaveTextContent('#73tlme')
    expect(screen.queryByText(FULL_ID)).not.toBeInTheDocument()
    // Screen-reader label names it as Order code
    expect(screen.getByText('Order code')).toHaveClass('sr-only')
  })

  it('shows a typed reference on its own labelled line in English and Greek (not "Κωδικός παραγγελίας")', () => {
    const enRender = renderList([makeOrder({ orderReference: 'ORD-12345' })], 'en')
    expect(screen.getByText('Your reference: ORD-12345')).toBeInTheDocument()
    enRender.unmount()

    renderList([makeOrder({ orderReference: 'ORD-12345' })], 'el')
    expect(screen.getByText('Δικός σας αριθμός: ORD-12345')).toBeInTheDocument()
    // Κωδικός παραγγελίας is only the sr-only order code label, never the reference line
    expect(screen.getByText('Κωδικός παραγγελίας')).toHaveClass('sr-only')
  })

  it('shows only the typed part of "typed#quoteId" on the reference line', () => {
    renderList([makeOrder({ orderReference: `ORD-99#${QUOTE_CUID}` })], 'en')

    expect(screen.getByText('Your reference: ORD-99')).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(QUOTE_CUID))).not.toBeInTheDocument()
  })

  it.each([
    ['equals quoteId', QUOTE_CUID],
    ['equals deliveryQuoteId', 'dq-internal-1'],
    ['is another cuid', OTHER_CUID],
    ['is null', null],
  ])('omits the reference line when orderReference %s', (_label, ref) => {
    renderList([makeOrder({ orderReference: ref })], 'en')

    expect(screen.queryByText(/Your reference:/)).not.toBeInTheDocument()
    if (typeof ref === 'string') {
      expect(screen.queryByText(ref)).not.toBeInTheDocument()
    }
  })
})
