// Row 243 (test round F9): My Orders shows who asked for a cancel and any charge with its reason
// on single-delivery cards and on cancelled legs inside multi-leg cards.
// (Not under src/pages/: Next.js would treat it as a route.)
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveriesPage from '../../pages/manual-request/deliveries/index'
import {
  useCancelManualRequestDeliveryMutation,
  useListManualRequestDeliveriesQuery,
  useUpdateManualRequestDeliveryMutation,
  useWaitRecordQuery,
} from '../../api/manualRequestApi'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { legFixture } from '../legs/legFixtures'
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
  cancelDelivery: jest.fn(),
  delayDeliveryReady: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
  useListManualRequestDeliveriesQuery: jest.fn(),
  useUpdateManualRequestDeliveryMutation: jest.fn(),
  useCancelManualRequestDeliveryMutation: jest.fn(),
  useWaitRecordQuery: jest.fn(),
}))

// Intl.NumberFormat places a non-breaking space before € in Greek; normalize it for exact checks.
const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')

// Relative placed time so row 248's 3-hour window stays consistent regardless of clock time.
const recentIso = () => new Date(Date.now() - 15 * 60_000).toISOString()

describe('My Orders cancel outcome (row 243)', () => {
  const single = (id: string, overrides: Parameters<typeof legFixture>[2] = {}) =>
    legFixture(id, 1, {
      createdAt: recentIso(),
      legNumber: null,
      legCount: null,
      orderReference: `${id}-ref`,
      ...overrides,
    })

  const showList = (deliveries: ReturnType<typeof legFixture>[], lang: Language = 'en') => {
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: { data: deliveries, pagination: { currentPage: 1, totalPages: 1 }, historyDays: 30 },
      isLoading: false,
      error: undefined,
      refetch: jest.fn(),
    }))
    const i18n = createI18n(lang)
    return render(
      <I18nextProvider i18n={i18n}>
        <DeliveriesPage />
      </I18nextProvider>,
    )
  }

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

  describe('who asked on My Orders cards', () => {
    it.each([
      ['RESTAURANT', 'en', "Cancelled at your restaurant's request"],
      ['CUSTOMER', 'en', "Cancelled at the customer's request"],
      ['COOP', 'en', "Cancelled by the co-op's dispatch"],
      ['RESTAURANT', 'el', 'Ακυρώθηκε με αίτημα του καταστήματός σας'],
      ['CUSTOMER', 'el', 'Ακυρώθηκε με αίτημα του πελάτη'],
      ['COOP', 'el', 'Ακυρώθηκε από τον συντονισμό του συνεταιρισμού'],
    ] as const)('shows the %s sentence on the My Orders card in %s', (cancelledBy, lang, expected) => {
      showList([single('del-cancel-001', { status: 'CANCELED', cancelledBy, partnerCharge: null })], lang)

      expect(screen.getByTestId('cancelled-by')).toHaveTextContent(expected)
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
    })

    it('renders cards cleanly with no cancel outcome when cancelledBy is null or absent (older server)', () => {
      const olderOrder = single('del-older-001', { status: 'CANCELED' })
      delete olderOrder.cancelledBy
      delete olderOrder.partnerCharge

      showList([
        single('del-null-001', { status: 'CANCELED', cancelledBy: null, partnerCharge: null }),
        olderOrder,
      ])

      expect(screen.getAllByTestId('order-code')).toHaveLength(2)
      expect(screen.queryByTestId('cancel-outcome')).not.toBeInTheDocument()
    })

    it('shows no who-asked line for an unknown cancelledBy value', () => {
      showList([single('del-unknown-001', { status: 'CANCELED', cancelledBy: 'UNKNOWN' as any, partnerCharge: null })])

      expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
    })

    it('shows the didn\'t fit sentence and no who-asked line when splitOutcome is LEFT with cancelledBy RESTAURANT', () => {
      showList([
        single('del-left-001', {
          status: 'CANCELED',
          splitOutcome: 'LEFT',
          cancelledBy: 'RESTAURANT',
          partnerCharge: null,
        }),
      ])

      expect(screen.getByTestId('split-outcome')).toHaveTextContent(
        "Cancelled: didn't fit one box, send it again with the right sizes",
      )
      expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
    })
  })

  describe('charge with its reason on My Orders cards', () => {
    it('shows 3,48 € with the reason in Greek (never 348 €)', () => {
      showList(
        [
          single('del-charge-001', {
            status: 'CANCELED',
            cancelledBy: 'RESTAURANT',
            partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
          }),
        ],
        'el',
      )

      const chargeText = plain(screen.getByTestId('cancel-charge').textContent)
      expect(chargeText).toBe('Χρέωση στο κατάστημά σας: 3,48 €, γιατί την είχε ήδη αποδεχτεί διανομέας')
      expect(chargeText).not.toContain('348 €')
    })

    it('shows €3.48 with the reason in English (never €348)', () => {
      showList(
        [
          single('del-charge-001', {
            status: 'CANCELED',
            cancelledBy: 'RESTAURANT',
            partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
          }),
        ],
        'en',
      )

      const chargeText = plain(screen.getByTestId('cancel-charge').textContent)
      expect(chargeText).toBe('Charged to your restaurant: €3.48, as a rider had already accepted it')
      expect(chargeText).not.toContain('€348')
    })

    it('shows the amount without the cancellation reason for another charge reason', () => {
      showList(
        [
          single('del-other-reason', {
            status: 'CANCELED',
            cancelledBy: 'COOP',
            partnerCharge: { amount: 250, currencyCode: 'EUR', reason: 'OTHER' },
          }),
        ],
        'en',
      )

      const chargeText = plain(screen.getByTestId('cancel-charge').textContent)
      expect(chargeText).toBe('Charged to your restaurant: €2.50')
      expect(chargeText).not.toMatch(/rider had already accepted/i)
    })

    it('shows no charge line and no "not charged" text when partnerCharge is null or invalid', () => {
      showList([
        single('del-no-charge', { status: 'CANCELED', cancelledBy: 'CUSTOMER', partnerCharge: null }),
        single('del-bad-charge', {
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: '348' as any, currencyCode: 'EUR', reason: 'CANCELLATION' },
        }),
      ])

      expect(screen.getAllByTestId('cancelled-by')).toHaveLength(2)
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
      expect(screen.queryByText(/not charged/i)).not.toBeInTheDocument()
    })
  })

  describe('cancelled leg inside a multi-leg card on My Orders', () => {
    it('shows the cancelled leg\'s who-asked line and charge inside the OrderLegsCard', () => {
      showList([
        legFixture('del-leg-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
        legFixture('del-leg-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          cancelledBy: 'CUSTOMER',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
        }),
      ])

      const card = screen.getByTestId('order-legs-card')
      const rows = within(card).getAllByRole('listitem')
      expect(within(rows[0]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
      expect(within(rows[1]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at the customer's request")
      expect(plain(within(rows[1]).getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €3.48, as a rider had already accepted it',
      )
    })
  })
})
