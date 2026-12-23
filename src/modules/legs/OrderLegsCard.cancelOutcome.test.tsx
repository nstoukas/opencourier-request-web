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
})
