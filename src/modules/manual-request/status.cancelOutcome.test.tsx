// Row 243 (test round F9): the order page says who asked for a cancel, any charge with its reason,
// shows another cancelled leg's outcome without duplicating this page's own, and replaces the
// stored English "Package" placeholder with "No items listed" in the reader's language.
// (Not under src/pages/: Next.js would treat it as a route.)
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import {
  fetchOrderLegs,
  useCancelManualRequestDeliveryMutation,
  useGetManualRequestDeliveryQuery,
} from '../../api/manualRequestApi'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { legFixture } from '../legs/legFixtures'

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

jest.mock('../../api/manualRequestApi', () => ({
  useGetManualRequestDeliveryQuery: jest.fn(),
  useCancelManualRequestDeliveryMutation: jest.fn(),
  delayDeliveryReady: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
  fetchOrderLegs: jest.fn(),
  cancelDelivery: jest.fn(),
  createDelivery: jest.fn(),
  requestQuote: jest.fn(),
}))

// RiderComplaintSection fetches complaints on mount; stub it so these tests focus on row 243.
jest.mock('../complaints/RiderComplaintSection', () => ({
  RiderComplaintSection: () => null,
}))

// Intl.NumberFormat puts a non-breaking space before € in Greek; normalize it for exact checks.
const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')

// Relative placed time so row 248's 3-hour window does not drift with wall-clock time.
const recentIso = () => new Date(Date.now() - 15 * 60_000).toISOString()

describe('order page cancel outcome and item placeholder (row 243)', () => {
  const single = (overrides: Parameters<typeof legFixture>[2] = {}) =>
    legFixture('del-1', 1, {
      createdAt: recentIso(),
      legNumber: null,
      legCount: null,
      ...overrides,
    })

  const showPage = (data: ReturnType<typeof legFixture>, lang: Language = 'en') => {
    ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue({
      data,
      isLoading: false,
      error: undefined,
      refetch: jest.fn(),
    })
    const i18n = createI18n(lang)
    return render(
      <I18nextProvider i18n={i18n}>
        <DeliveryStatusPage />
      </I18nextProvider>,
    )
  }

  beforeEach(() => {
    jest.resetAllMocks()
    mockRouter.query = { deliveryId: 'del-1' }
    ;(useCancelManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs: [], missingLegNumbers: [] })
  })

  describe('who asked for a cancel', () => {
    it.each([
      ['RESTAURANT', 'en', "Cancelled at your restaurant's request"],
      ['CUSTOMER', 'en', "Cancelled at the customer's request"],
      ['COOP', 'en', "Cancelled by the co-op's dispatch"],
      ['RESTAURANT', 'el', 'Ακυρώθηκε με αίτημα του καταστήματός σας'],
      ['CUSTOMER', 'el', 'Ακυρώθηκε με αίτημα του πελάτη'],
      ['COOP', 'el', 'Ακυρώθηκε από τον συντονισμό του συνεταιρισμού'],
    ] as const)('shows the %s sentence on the order page in %s', (cancelledBy, lang, expected) => {
      showPage(single({ status: 'CANCELED', cancelledBy, partnerCharge: null }), lang)

      expect(screen.getByTestId('cancelled-by')).toHaveTextContent(expected)
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
    })

    it('renders the page cleanly with no cancel outcome when cancelledBy is null or absent (older server)', () => {
      const { unmount } = showPage(single({ status: 'CANCELED', cancelledBy: null, partnerCharge: null }))
      expect(screen.getByTestId('order-code')).toBeInTheDocument()
      expect(screen.queryByTestId('cancel-outcome')).not.toBeInTheDocument()
      unmount()

      const olderAnswer = single({ status: 'CANCELED' })
      delete olderAnswer.cancelledBy
      delete olderAnswer.partnerCharge
      showPage(olderAnswer)

      expect(screen.getByTestId('order-code')).toBeInTheDocument()
      expect(screen.queryByTestId('cancel-outcome')).not.toBeInTheDocument()
    })

    it('shows no who-asked line for an unknown cancelledBy value', () => {
      showPage(single({ status: 'CANCELED', cancelledBy: 'UNKNOWN_ACTOR' as any, partnerCharge: null }))

      expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(screen.queryByTestId('cancel-outcome')).not.toBeInTheDocument()
    })

    it('shows the didn\'t fit sentence and no who-asked line when splitOutcome is LEFT with cancelledBy RESTAURANT', () => {
      showPage(single({ status: 'CANCELED', splitOutcome: 'LEFT', cancelledBy: 'RESTAURANT', partnerCharge: null }))

      expect(screen.getByTestId('split-outcome')).toHaveTextContent(
        "Cancelled: didn't fit one box, send it again with the right sizes",
      )
      expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
    })
  })

  describe('cancellation charge and reason', () => {
    it('shows 3,48 € with the reason in Greek (never 348 €) for a 348-cent CANCELLATION charge', () => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
        }),
        'el',
      )

      const chargeText = plain(screen.getByTestId('cancel-charge').textContent)
      expect(chargeText).toBe('Χρέωση στο κατάστημά σας: 3,48 €, γιατί την είχε ήδη αποδεχτεί διανομέας')
      expect(chargeText).not.toContain('348 €')
    })

    it('shows €3.48 with the reason in English (never €348) for a 348-cent CANCELLATION charge', () => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
        }),
        'en',
      )

      const chargeText = plain(screen.getByTestId('cancel-charge').textContent)
      expect(chargeText).toBe('Charged to your restaurant: €3.48, as a rider had already accepted it')
      expect(chargeText).not.toContain('€348')
    })

    it('shows the exact API figure when given a different charge amount', () => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'CUSTOMER',
          partnerCharge: { amount: 415, currencyCode: 'EUR', reason: 'CANCELLATION' },
        }),
        'el',
      )

      expect(plain(screen.getByTestId('cancel-charge').textContent)).toContain('4,15 €')
    })

    it('shows the amount without the cancellation reason when reason is not CANCELLATION', () => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'COOP',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'ADJUSTMENT' },
        }),
        'en',
      )

      const chargeText = plain(screen.getByTestId('cancel-charge').textContent)
      expect(chargeText).toBe('Charged to your restaurant: €3.48')
      expect(chargeText).not.toMatch(/rider had already accepted/i)
    })

    it('shows no charge line and no "not charged" text when partnerCharge is null or absent', () => {
      showPage(single({ status: 'CANCELED', cancelledBy: 'RESTAURANT', partnerCharge: null }), 'en')

      expect(screen.getByTestId('cancelled-by')).toBeInTheDocument()
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
      expect(screen.queryByText(/not charged/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Charged to your restaurant/i)).not.toBeInTheDocument()
    })

    it.each([
      ['NaN', Number.NaN],
      ['a string', '348'],
      ['missing', undefined],
    ])('shows no charge line when partnerCharge.amount is %s', (_label, badAmount) => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: badAmount as any, currencyCode: 'EUR', reason: 'CANCELLATION' },
        }),
        'en',
      )

      expect(screen.getByTestId('cancelled-by')).toBeInTheDocument()
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
    })
  })

  describe('cancelled legs on the order page', () => {
    it('shows this page\'s cancel outcome once at the top and another leg\'s inside OrderLegsSection', async () => {
      const leg1 = legFixture('del-1', 1, {
        createdAt: recentIso(),
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT',
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
      })
      const leg2 = legFixture('del-2', 2, {
        createdAt: recentIso(),
        status: 'CANCELED',
        cancelledBy: 'COOP',
        partnerCharge: null,
      })
      ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs: [leg1, leg2], missingLegNumbers: [] })

      showPage(leg1, 'en')

      const section = await screen.findByTestId('order-legs')
      const rows = within(section).getAllByRole('listitem')

      // Leg 1's cancel outcome is at the top of the page, NOT repeated inside OrderLegsSection.
      expect(within(rows[0]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
      expect(screen.getAllByText("Cancelled at your restaurant's request")).toHaveLength(1)

      // Leg 2's cancel outcome IS shown on leg 2's row in OrderLegsSection.
      expect(within(rows[1]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled by the co-op's dispatch")
    })

    it('shows this leg\'s waived charge once at the top and another leg\'s own charge inside OrderLegsSection', async () => {
      const leg1 = legFixture('del-1', 1, {
        createdAt: recentIso(),
        status: 'CANCELED',
        cancelledBy: 'CUSTOMER',
        partnerCharge: null,
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      })
      const leg2 = legFixture('del-2', 2, {
        createdAt: recentIso(),
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT',
        partnerCharge: { amount: 525, currencyCode: 'EUR', reason: 'CANCELLATION' },
        waivedCharge: null,
      })
      ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs: [leg1, leg2], missingLegNumbers: [] })

      showPage(leg1, 'en')

      const section = await screen.findByTestId('order-legs')
      const rows = within(section).getAllByRole('listitem')

      // Leg 1's taken back line is at the top of the page, not repeated inside OrderLegsSection.
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
      expect(within(rows[0]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()

      // Leg 2 still owes its own charge.
      expect(plain(within(rows[1]).getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €5.25, as a rider had already accepted it',
      )
      expect(within(rows[1]).queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })
  })

  describe('waived charge taken back (spec 0110, AC-16)', () => {
    it('shows the taken back sentence in English with cents as euros and no charged line', () => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'CUSTOMER',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        'en',
      )

      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
      expect(screen.queryByText(/Charged to your restaurant/i)).not.toBeInTheDocument()
    })

    it('shows the taken back sentence in Greek with cents as euros and no charged line', () => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'CUSTOMER',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        'el',
      )

      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €',
      )
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
      expect(screen.queryByText(/Χρέωση στο κατάστημά σας/)).not.toBeInTheDocument()
    })

    it.each([
      ['RESTAURANT', "Cancelled at your restaurant's request"],
      ['CUSTOMER', "Cancelled at the customer's request"],
      ['COOP', "Cancelled by the co-op's dispatch"],
    ] as const)('shows corrected %s together with the waived charge on the order page', (cancelledBy, expectedWho) => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy,
          partnerCharge: null,
          waivedCharge: { amount: 415, currencyCode: 'EUR' },
        }),
        'en',
      )

      expect(screen.getByTestId('cancelled-by')).toHaveTextContent(expectedWho)
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €4.15',
      )
    })

    it('shows no taken back line when waivedCharge is null or absent (older server), keeping partnerCharge as before', () => {
      const { unmount } = showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
          waivedCharge: null,
        }),
        'en',
      )
      expect(plain(screen.getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €3.48, as a rider had already accepted it',
      )
      expect(screen.queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
      unmount()

      const olderOrder = single({
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT',
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
      })
      delete olderOrder.waivedCharge
      showPage(olderOrder, 'en')
      expect(plain(screen.getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €3.48, as a rider had already accepted it',
      )
      expect(screen.queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })

    it('shows only the counting charge and never "took back" if both partnerCharge and waivedCharge arrive', () => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        'en',
      )

      expect(plain(screen.getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €3.48, as a rider had already accepted it',
      )
      expect(screen.queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
      expect(screen.queryByText(/took back/i)).not.toBeInTheDocument()
    })

    it.each([
      ['a string', '348'],
      ['NaN', Number.NaN],
      ['Infinity', Number.POSITIVE_INFINITY],
      ['missing', undefined],
    ])('shows no taken back line when waivedCharge.amount is %s', (_label, badAmount) => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: null,
          waivedCharge: { amount: badAmount as any, currencyCode: 'EUR' },
        }),
        'en',
      )

      expect(screen.getByTestId('cancelled-by')).toBeInTheDocument()
      expect(screen.queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })

    it('shows the taken back line when the waived amount is 0', () => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: null,
          waivedCharge: { amount: 0, currencyCode: 'EUR' },
        }),
        'en',
      )

      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €0.00',
      )
    })

    it('shows the taken back line when cancelledBy is null and no food line is present', () => {
      showPage(
        single({
          status: 'CANCELED',
          cancelledBy: null,
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        'en',
      )

      expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(screen.queryByTestId('returned-food')).not.toBeInTheDocument()
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
    })

    it('shows the taken back line on an order whose status is now FAILED', () => {
      showPage(
        single({
          status: 'FAILED',
          cancelledBy: 'COOP',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        'en',
      )

      expect(screen.getByTestId('cancelled-by')).toHaveTextContent("Cancelled by the co-op's dispatch")
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
    })

    it('keeps the didn\'t fit sentence, hides who cancelled, and shows the taken back line when splitOutcome is LEFT', () => {
      showPage(
        single({
          status: 'CANCELED',
          splitOutcome: 'LEFT',
          cancelledBy: 'RESTAURANT',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        'en',
      )

      expect(screen.getByTestId('split-outcome')).toHaveTextContent(
        "Cancelled: didn't fit one box, send it again with the right sizes",
      )
      expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
    })

    it('never renders waiveReason or waivedByLabel even if the API answer carries them', () => {
      const leakyOrder = single({
        status: 'CANCELED',
        cancelledBy: 'CUSTOMER',
        partnerCharge: null,
        waivedCharge: {
          amount: 348,
          currencyCode: 'EUR',
          waiveReason: 'Disputed by restaurant owner',
          waivedByLabel: 'Eleni Admin',
        } as any,
      }) as any
      leakyOrder.waiveReason = 'Hidden top-level reason'
      leakyOrder.waivedByLabel = 'Kostas Admin'

      const { container } = showPage(leakyOrder, 'en')

      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
      expect(container.textContent).not.toContain('Disputed by restaurant owner')
      expect(container.textContent).not.toContain('Eleni Admin')
      expect(container.textContent).not.toContain('Hidden top-level reason')
      expect(container.textContent).not.toContain('Kostas Admin')
    })
  })

  describe('no English item placeholder', () => {
    it('shows "No items listed" with the size and no "Package" or "×1" in English', () => {
      showPage(single({ orderItems: [{ name: 'Package', quantity: 1, size: 'SMALL' }] }), 'en')

      const row = screen.getByText('No items listed').closest('li') as HTMLElement
      expect(row).toBeInTheDocument()
      expect(row).toHaveTextContent('Small')
      expect(row).not.toHaveTextContent('Package')
      expect(row).not.toHaveTextContent('×1')
      // No stray middle dot separator before the size when quantity is omitted.
      expect(row).not.toHaveTextContent('·')
    })

    it('shows "Δεν δόθηκαν είδη" with the Greek size and no "Package" or "×1" in Greek', () => {
      showPage(single({ orderItems: [{ name: 'Package', quantity: 1, size: 'SMALL' }] }), 'el')

      const row = screen.getByText('Δεν δόθηκαν είδη').closest('li') as HTMLElement
      expect(row).toBeInTheDocument()
      expect(row).toHaveTextContent('Μικρό')
      expect(row).not.toHaveTextContent('Package')
      expect(row).not.toHaveTextContent('×1')
      expect(row).not.toHaveTextContent('·')
    })

    it('shows "No items listed" cleanly when the placeholder item has no size', () => {
      showPage(single({ orderItems: [{ name: 'Package', quantity: 1 }] }), 'en')

      const row = screen.getByText('No items listed').closest('li') as HTMLElement
      expect(row).toHaveTextContent('No items listed')
      expect(row).not.toHaveTextContent('Package')
      expect(row).not.toHaveTextContent('×1')
      expect(row).not.toHaveTextContent('·')
    })

    it('keeps a real item list as before, even if one item is called Package', () => {
      showPage(
        single({
          orderItems: [
            { name: 'Package', quantity: 1, size: 'MEDIUM' },
            { name: 'Cola', quantity: 2, kind: 'DRINK' },
          ],
        }),
        'en',
      )

      expect(screen.queryByText('No items listed')).not.toBeInTheDocument()
      expect(screen.getByText('Package').closest('li')).toHaveTextContent('Package×1 · Medium')
      expect(screen.getByText('Cola').closest('li')).toHaveTextContent('ColaDrink×2')
    })

    it('keeps a single item with another name as before', () => {
      showPage(single({ orderItems: [{ name: 'Souvlaki', quantity: 1, size: 'SMALL' }] }), 'en')

      expect(screen.queryByText('No items listed')).not.toBeInTheDocument()
      expect(screen.getByText('Souvlaki').closest('li')).toHaveTextContent('Souvlaki×1 · Small')
    })

    it('keeps a single Package item with quantity above 1 as before', () => {
      showPage(single({ orderItems: [{ name: 'Package', quantity: 2, size: 'LARGE' }] }), 'en')

      expect(screen.queryByText('No items listed')).not.toBeInTheDocument()
      expect(screen.getByText('Package').closest('li')).toHaveTextContent('Package×2 · Large')
    })

    it('keeps a single Package item with a drink or side mark as before', () => {
      showPage(single({ orderItems: [{ name: 'Package', quantity: 1, kind: 'DRINK', size: 'SMALL' }] }), 'en')

      expect(screen.queryByText('No items listed')).not.toBeInTheDocument()
      const row = screen.getByText('Package').closest('li') as HTMLElement
      expect(row).toHaveTextContent('PackageDrink×1 · Small')
    })
  })
})
