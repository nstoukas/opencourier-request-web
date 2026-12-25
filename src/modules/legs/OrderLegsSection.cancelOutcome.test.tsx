// Row 243 (test round F9): in OrderLegsSection (on the order page), another cancelled leg shows
// who asked and its charge, while this page's own leg is skipped because the top of the page says it.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { OrderLegsSection } from './OrderLegsSection'
import { fetchOrderLegs } from '../../api/manualRequestApi'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { legFixture } from './legFixtures'

jest.mock('../../api/manualRequestApi', () => ({
  cancelDelivery: jest.fn(),
  createDelivery: jest.fn(),
  fetchOrderLegs: jest.fn(),
  requestQuote: jest.fn(),
}))

const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')
const recentIso = () => new Date(Date.now() - 15 * 60_000).toISOString()

describe('OrderLegsSection cancel outcome (row 243)', () => {
  beforeEach(() => {
    jest.resetAllMocks()
  })

  const show = async (
    legs: ReturnType<typeof legFixture>[],
    deliveryId = 'del-1',
    lang: Language = 'en',
  ) => {
    ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs, missingLegNumbers: [] })
    const i18n = createI18n(lang)
    render(
      <I18nextProvider i18n={i18n}>
        <OrderLegsSection deliveryId={deliveryId} version={0} onChanged={jest.fn()} />
      </I18nextProvider>,
    )
    return screen.findByTestId('order-legs')
  }

  it('shows who asked and charge for another cancelled leg, and skips this page\'s own leg', async () => {
    const section = await show([
      legFixture('del-1', 1, {
        createdAt: recentIso(),
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT',
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
      }),
      legFixture('del-2', 2, {
        createdAt: recentIso(),
        status: 'CANCELED',
        cancelledBy: 'CUSTOMER',
        partnerCharge: { amount: 525, currencyCode: 'EUR', reason: 'CANCELLATION' },
      }),
    ])

    const rows = within(section).getAllByRole('listitem')
    // Leg 1 is this page (deliveryId === 'del-1'): skipped here because the top of the page says it.
    expect(rows[0]).toHaveTextContent('This page')
    expect(within(rows[0]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
    expect(within(rows[0]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
    expect(within(rows[0]).queryByTestId('cancel-charge')).not.toBeInTheDocument()

    // Leg 2 is another leg: shows its own who-asked sentence and charge.
    expect(within(rows[1]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at the customer's request")
    expect(plain(within(rows[1]).getByTestId('cancel-charge').textContent)).toBe(
      'Charged to your restaurant: €5.25, as a rider had already accepted it',
    )
  })

  it('shows Greek who-asked and 3,48 € charge for another cancelled leg when viewing leg 2', async () => {
    const section = await show(
      [
        legFixture('del-1', 1, {
          createdAt: recentIso(),
          status: 'CANCELED',
          cancelledBy: 'COOP',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
        }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
        }),
      ],
      'del-2',
      'el',
    )

    const rows = within(section).getAllByRole('listitem')
    // Leg 1 is another leg when deliveryId is 'del-2'.
    expect(within(rows[0]).getByTestId('cancelled-by')).toHaveTextContent(
      'Ακυρώθηκε από τον συντονισμό του συνεταιρισμού',
    )
    expect(plain(within(rows[0]).getByTestId('cancel-charge').textContent)).toBe(
      'Χρέωση στο κατάστημά σας: 3,48 €, γιατί την είχε ήδη αποδεχτεί διανομέας',
    )

    // Leg 2 is this page's own leg: skipped here.
    expect(within(rows[1]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
  })

  it('shows the didn\'t fit sentence and no who-asked line for another leg whose splitOutcome is LEFT with cancelledBy RESTAURANT', async () => {
    const section = await show([
      legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
      legFixture('del-2', 2, {
        createdAt: recentIso(),
        status: 'CANCELED',
        splitOutcome: 'LEFT',
        cancelledBy: 'RESTAURANT',
        partnerCharge: null,
      }),
    ])

    const rows = within(section).getAllByRole('listitem')
    expect(within(rows[1]).getByTestId('split-outcome-left')).toHaveTextContent(
      "Cancelled: didn't fit one box, send it again with the right sizes",
    )
    expect(within(rows[1]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
    expect(within(rows[1]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
  })

  it('renders cleanly with no cancel outcome for an older-server cancelled leg', async () => {
    const leg2 = legFixture('del-2', 2, { createdAt: recentIso(), status: 'CANCELED' })
    delete leg2.cancelledBy
    delete leg2.partnerCharge

    const section = await show([legFixture('del-1', 1, { createdAt: recentIso(), status: 'ACCEPTED' }), leg2])

    expect(within(section).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
  })

  describe('waived charge taken back per leg (spec 0110, AC-16)', () => {
    it('shows one sibling leg waived and another still charged, each with its own amount in English', async () => {
      const section = await show([
        legFixture('del-1', 1, {
          createdAt: recentIso(),
          status: 'CANCELED',
          legCount: 3,
          cancelledBy: 'RESTAURANT',
          partnerCharge: null,
          waivedCharge: { amount: 200, currencyCode: 'EUR' },
        }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          legCount: 3,
          cancelledBy: 'CUSTOMER',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        legFixture('del-3', 3, {
          createdAt: recentIso(),
          status: 'CANCELED',
          legCount: 3,
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 525, currencyCode: 'EUR', reason: 'CANCELLATION' },
          waivedCharge: null,
        }),
      ])

      const rows = within(section).getAllByRole('listitem')
      // Leg 1 is this page: skipped here so it is not repeated.
      expect(within(rows[0]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()

      // Leg 2 is waived with its own amount.
      expect(within(rows[1]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at the customer's request")
      expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
      expect(within(rows[1]).queryByTestId('cancel-charge')).not.toBeInTheDocument()

      // Leg 3 is still charged with its own amount.
      expect(within(rows[2]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at your restaurant's request")
      expect(plain(within(rows[2]).getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €5.25, as a rider had already accepted it',
      )
      expect(within(rows[2]).queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })

    it('shows each waived sibling leg\'s own amount in Greek', async () => {
      const section = await show(
        [
          legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF', legCount: 3 }),
          legFixture('del-2', 2, {
            createdAt: recentIso(),
            status: 'CANCELED',
            legCount: 3,
            cancelledBy: 'COOP',
            partnerCharge: null,
            waivedCharge: { amount: 348, currencyCode: 'EUR' },
          }),
          legFixture('del-3', 3, {
            createdAt: recentIso(),
            status: 'CANCELED',
            legCount: 3,
            cancelledBy: 'RESTAURANT',
            partnerCharge: null,
            waivedCharge: { amount: 490, currencyCode: 'EUR' },
          }),
        ],
        'del-1',
        'el',
      )

      const rows = within(section).getAllByRole('listitem')
      expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €',
      )
      expect(within(rows[1]).queryByTestId('cancel-charge')).not.toBeInTheDocument()

      expect(plain(within(rows[2]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'Ο συνεταιρισμός αναίρεσε τη χρέωση των 4,90 €',
      )
      expect(within(rows[2]).queryByTestId('cancel-charge')).not.toBeInTheDocument()
    })

    it('shows the didn\'t fit sentence, no who-cancelled line, and the taken back line for a LEFT sibling leg in English', async () => {
      const section = await show([
        legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          splitOutcome: 'LEFT',
          cancelledBy: 'RESTAURANT',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
      ])

      const rows = within(section).getAllByRole('listitem')
      expect(within(rows[1]).getByTestId('split-outcome-left')).toHaveTextContent(
        "Cancelled: didn't fit one box, send it again with the right sizes",
      )
      expect(within(rows[1]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(within(rows[1]).queryByTestId('cancel-charge')).not.toBeInTheDocument()
      expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
    })

    it('shows the Greek didn\'t fit sentence, no who-cancelled line, and the taken back line for a LEFT sibling leg', async () => {
      const section = await show(
        [
          legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
          legFixture('del-2', 2, {
            createdAt: recentIso(),
            status: 'CANCELED',
            splitOutcome: 'LEFT',
            cancelledBy: 'RESTAURANT',
            partnerCharge: null,
            waivedCharge: { amount: 348, currencyCode: 'EUR' },
          }),
        ],
        'del-1',
        'el',
      )

      const rows = within(section).getAllByRole('listitem')
      expect(within(rows[1]).getByTestId('split-outcome-left')).toHaveTextContent(
        'Ακυρώθηκε: δεν χωρούσε σε ένα κουτί, στείλτε την ξανά με τα σωστά μεγέθη',
      )
      expect(within(rows[1]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €',
      )
    })

    it('shows the didn\'t fit sentence, no who-cancelled line, and the counting charge for a LEFT sibling leg', async () => {
      const section = await show([
        legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          splitOutcome: 'LEFT',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
          waivedCharge: null,
        }),
      ])

      const rows = within(section).getAllByRole('listitem')
      expect(within(rows[1]).getByTestId('split-outcome-left')).toHaveTextContent(
        "Cancelled: didn't fit one box, send it again with the right sizes",
      )
      expect(within(rows[1]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(plain(within(rows[1]).getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €3.48, as a rider had already accepted it',
      )
      expect(within(rows[1]).queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })

    it('does not repeat the didn\'t fit sentence for this page\'s own LEFT leg', async () => {
      const section = await show([
        legFixture('del-1', 1, {
          createdAt: recentIso(),
          status: 'CANCELED',
          splitOutcome: 'LEFT',
          cancelledBy: 'RESTAURANT',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          splitOutcome: 'LEFT',
          cancelledBy: 'RESTAURANT',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
      ])

      const rows = within(section).getAllByRole('listitem')
      // Leg 1 is this page: the top of the page already says it was left unsplit.
      expect(within(rows[0]).queryByTestId('split-outcome-left')).not.toBeInTheDocument()
      expect(within(rows[0]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()

      // Leg 2 is another leg: shows its own didn't fit sentence and taken back charge.
      expect(within(rows[1]).getByTestId('split-outcome-left')).toHaveTextContent(
        "Cancelled: didn't fit one box, send it again with the right sizes",
      )
      expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
    })

    it('does not show the didn\'t fit sentence for sibling legs with splitOutcome SPLIT or null', async () => {
      const section = await show([
        legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF', legCount: 3 }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          legCount: 3,
          splitOutcome: 'SPLIT',
          cancelledBy: 'CUSTOMER',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        legFixture('del-3', 3, {
          createdAt: recentIso(),
          status: 'CANCELED',
          legCount: 3,
          splitOutcome: null,
          cancelledBy: 'COOP',
          partnerCharge: null,
          waivedCharge: { amount: 420, currencyCode: 'EUR' },
        }),
      ])

      const rows = within(section).getAllByRole('listitem')
      expect(within(rows[1]).queryByTestId('split-outcome-left')).not.toBeInTheDocument()
      expect(within(rows[1]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at the customer's request")

      expect(within(rows[2]).queryByTestId('split-outcome-left')).not.toBeInTheDocument()
      expect(within(rows[2]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled by the co-op's dispatch")
    })

    it.each(['CUSTOMER', 'COOP'] as const)(
      'keeps the didn\'t fit sentence, hides who cancelled, and shows taken back for a LEFT sibling leg after a correction to %s',
      async (cancelledBy) => {
        // Spec 0110 AC-1 & AC-16: correcting a LEFT cancel away from RESTAURANT waives its charge
        // while keeping the didn't fit sentence in place of who cancelled.
        const section = await show([
          legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
          legFixture('del-2', 2, {
            createdAt: recentIso(),
            status: 'CANCELED',
            splitOutcome: 'LEFT',
            cancelledBy,
            partnerCharge: null,
            waivedCharge: { amount: 348, currencyCode: 'EUR' },
          }),
        ])

        const rows = within(section).getAllByRole('listitem')
        expect(within(rows[1]).getByTestId('split-outcome-left')).toHaveTextContent(
          "Cancelled: didn't fit one box, send it again with the right sizes",
        )
        expect(within(rows[1]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
        expect(within(rows[1]).queryByTestId('cancel-charge')).not.toBeInTheDocument()
        expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
          'The co-op took back its charge of €3.48',
        )
      },
    )

    it('shows the taken back line for a FAILED sibling leg with cancelledBy null and ignores extra admin keys', async () => {
      const section = await show([
        legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'FAILED',
          cancelledBy: null,
          partnerCharge: null,
          waivedCharge: {
            amount: 310,
            currencyCode: 'EUR',
            waiveReason: 'Admin note never for restaurant',
            waivedByLabel: 'Giorgos Admin',
          } as any,
        }),
      ])

      const rows = within(section).getAllByRole('listitem')
      expect(within(rows[1]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.10',
      )
      expect(section.textContent).not.toContain('Admin note never for restaurant')
      expect(section.textContent).not.toContain('Giorgos Admin')
    })

    it('shows only the counting charge if another leg ever carries both partnerCharge and waivedCharge', async () => {
      const section = await show([
        legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
      ])

      const rows = within(section).getAllByRole('listitem')
      expect(plain(within(rows[1]).getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €3.48, as a rider had already accepted it',
      )
      expect(within(rows[1]).queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })
  })
})
