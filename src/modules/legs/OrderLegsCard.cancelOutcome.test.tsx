// Row 243 (test round F9): in My Orders, each cancelled leg in OrderLegsCard shows who asked and
// its own charge (never leaking onto sibling legs or duplicating a LEFT leg's didn't fit line).
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { OrderLegsCard } from './OrderLegsCard'
import { groupHistory } from '../manual-request/utils/legs'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { legFixture } from './legFixtures'

jest.mock('../../api/manualRequestApi', () => ({
  cancelDelivery: jest.fn(),
  delayDeliveryReady: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
}))

const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')
const recentIso = () => new Date(Date.now() - 15 * 60_000).toISOString()

function renderOrder(legs: PartnerDeliveryDto[], lang: Language = 'en') {
  const order = groupHistory(legs).find((item) => item.kind === 'order')
  if (!order || order.kind !== 'order') throw new Error('the fixture is not a multi leg order')
  const i18n = createI18n(lang)
  return render(
    <I18nextProvider i18n={i18n}>
      <OrderLegsCard order={order} onChanged={jest.fn()} onCancelAll={jest.fn()} />
    </I18nextProvider>,
  )
}

describe('OrderLegsCard cancel outcome (row 243)', () => {
  it('shows who asked and the charge on the cancelled leg\'s row only', () => {
    renderOrder([
      legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
      legFixture('del-2', 2, {
        createdAt: recentIso(),
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT',
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
      }),
    ])

    const rows = within(screen.getByTestId('order-legs-card')).getAllByRole('listitem')
    expect(within(rows[0]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
    expect(within(rows[1]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at your restaurant's request")
    expect(plain(within(rows[1]).getByTestId('cancel-charge').textContent)).toBe(
      'Charged to your restaurant: €3.48, as a rider had already accepted it',
    )
  })

  it('shows Greek who-asked and 3,48 € charge on a cancelled leg', () => {
    renderOrder(
      [
        legFixture('del-1', 1, {
          createdAt: recentIso(),
          status: 'CANCELED',
          cancelledBy: 'COOP',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
        }),
        legFixture('del-2', 2, { createdAt: recentIso(), status: 'ACCEPTED' }),
      ],
      'el',
    )

    const rows = within(screen.getByTestId('order-legs-card')).getAllByRole('listitem')
    expect(within(rows[0]).getByTestId('cancelled-by')).toHaveTextContent(
      'Ακυρώθηκε από τον συντονισμό του συνεταιρισμού',
    )
    expect(plain(within(rows[0]).getByTestId('cancel-charge').textContent)).toBe(
      'Χρέωση στο κατάστημά σας: 3,48 €, γιατί την είχε ήδη αποδεχτεί διανομέας',
    )
    expect(within(rows[1]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
  })

  it('shows each cancelled leg\'s own who-asked line and charge when multiple legs were cancelled', () => {
    renderOrder([
      legFixture('del-1', 1, {
        createdAt: recentIso(),
        status: 'CANCELED',
        cancelledBy: 'CUSTOMER',
        partnerCharge: null,
      }),
      legFixture('del-2', 2, {
        createdAt: recentIso(),
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT',
        partnerCharge: { amount: 420, currencyCode: 'EUR', reason: 'CANCELLATION' },
      }),
    ])

    const rows = within(screen.getByTestId('order-legs-card')).getAllByRole('listitem')
    expect(within(rows[0]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at the customer's request")
    expect(within(rows[0]).queryByTestId('cancel-charge')).not.toBeInTheDocument()

    expect(within(rows[1]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at your restaurant's request")
    expect(plain(within(rows[1]).getByTestId('cancel-charge').textContent)).toContain('€4.20')
  })

  it('shows the didn\'t fit line and no who-asked line for a LEFT leg with cancelledBy RESTAURANT', () => {
    renderOrder([
      legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
      legFixture('del-2', 2, {
        createdAt: recentIso(),
        status: 'CANCELED',
        splitOutcome: 'LEFT',
        cancelledBy: 'RESTAURANT',
        partnerCharge: null,
      }),
    ])

    const rows = within(screen.getByTestId('order-legs-card')).getAllByRole('listitem')
    expect(within(rows[1]).getByTestId('split-outcome-left')).toHaveTextContent(
      "Cancelled: didn't fit one box, send it again with the right sizes",
    )
    expect(within(rows[1]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
  })

  it('renders cleanly with no cancel outcome for older-server legs lacking cancelledBy and partnerCharge', () => {
    const leg1 = legFixture('del-1', 1, { createdAt: recentIso(), status: 'CANCELED' })
    const leg2 = legFixture('del-2', 2, { createdAt: recentIso(), status: 'ACCEPTED' })
    delete leg1.cancelledBy
    delete leg1.partnerCharge

    renderOrder([leg1, leg2])

    expect(screen.queryByTestId('cancel-outcome')).not.toBeInTheDocument()
  })

  describe('waived charge taken back per leg (spec 0110, AC-16)', () => {
    it('shows one leg waived and another still charged, each with its own amount in English', () => {
      renderOrder([
        legFixture('del-1', 1, {
          createdAt: recentIso(),
          status: 'CANCELED',
          cancelledBy: 'CUSTOMER',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 525, currencyCode: 'EUR', reason: 'CANCELLATION' },
          waivedCharge: null,
        }),
      ])

      const rows = within(screen.getByTestId('order-legs-card')).getAllByRole('listitem')
      expect(within(rows[0]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at the customer's request")
      expect(plain(within(rows[0]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
      expect(within(rows[0]).queryByTestId('cancel-charge')).not.toBeInTheDocument()

      expect(within(rows[1]).getByTestId('cancelled-by')).toHaveTextContent("Cancelled at your restaurant's request")
      expect(plain(within(rows[1]).getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €5.25, as a rider had already accepted it',
      )
      expect(within(rows[1]).queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })

    it('shows each waived leg\'s own amount in Greek without leaking onto a live sibling leg', () => {
      renderOrder(
        [
          legFixture('del-1', 1, {
            createdAt: recentIso(),
            status: 'CANCELED',
            cancelledBy: 'COOP',
            legCount: 3,
            partnerCharge: null,
            waivedCharge: { amount: 348, currencyCode: 'EUR' },
          }),
          legFixture('del-2', 2, {
            createdAt: recentIso(),
            status: 'CANCELED',
            cancelledBy: 'RESTAURANT',
            legCount: 3,
            partnerCharge: null,
            waivedCharge: { amount: 610, currencyCode: 'EUR' },
          }),
          legFixture('del-3', 3, {
            createdAt: recentIso(),
            status: 'ACCEPTED',
            legCount: 3,
          }),
        ],
        'el',
      )

      const rows = within(screen.getByTestId('order-legs-card')).getAllByRole('listitem')
      expect(plain(within(rows[0]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €',
      )
      expect(within(rows[0]).queryByTestId('cancel-charge')).not.toBeInTheDocument()

      expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'Ο συνεταιρισμός αναίρεσε τη χρέωση των 6,10 €',
      )
      expect(within(rows[1]).queryByTestId('cancel-charge')).not.toBeInTheDocument()

      expect(within(rows[2]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
    })

    it('keeps the didn\'t fit line, hides who cancelled, and shows the taken back line on a LEFT leg', () => {
      renderOrder([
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

      const rows = within(screen.getByTestId('order-legs-card')).getAllByRole('listitem')
      expect(within(rows[1]).getByTestId('split-outcome-left')).toHaveTextContent(
        "Cancelled: didn't fit one box, send it again with the right sizes",
      )
      expect(within(rows[1]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
    })

    it('shows the taken back line on a FAILED leg with cancelledBy null and ignores extra admin keys', () => {
      const { container } = renderOrder([
        legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'FAILED',
          cancelledBy: null,
          partnerCharge: null,
          waivedCharge: {
            amount: 275,
            currencyCode: 'EUR',
            waiveReason: 'Internal dispute note',
            waivedByLabel: 'Sofia Admin',
          } as any,
        }),
      ])

      const rows = within(screen.getByTestId('order-legs-card')).getAllByRole('listitem')
      expect(within(rows[1]).queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(plain(within(rows[1]).getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €2.75',
      )
      expect(container.textContent).not.toContain('Internal dispute note')
      expect(container.textContent).not.toContain('Sofia Admin')
    })

    it('shows only the counting charge if a leg ever carries both partnerCharge and waivedCharge', () => {
      renderOrder([
        legFixture('del-1', 1, { createdAt: recentIso(), status: 'DROPPED_OFF' }),
        legFixture('del-2', 2, {
          createdAt: recentIso(),
          status: 'CANCELED',
          cancelledBy: 'RESTAURANT',
          partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        }),
      ])

      const rows = within(screen.getByTestId('order-legs-card')).getAllByRole('listitem')
      expect(plain(within(rows[1]).getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €3.48, as a rider had already accepted it',
      )
      expect(within(rows[1]).queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })
  })
})
