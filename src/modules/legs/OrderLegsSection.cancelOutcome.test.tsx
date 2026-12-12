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

  it('shows no who-asked line for another leg whose splitOutcome is LEFT with cancelledBy RESTAURANT', async () => {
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
    expect(within(rows[1]).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
  })

  it('renders cleanly with no cancel outcome for an older-server cancelled leg', async () => {
    const leg2 = legFixture('del-2', 2, { createdAt: recentIso(), status: 'CANCELED' })
    delete leg2.cancelledBy
    delete leg2.partnerCharge

    const section = await show([legFixture('del-1', 1, { createdAt: recentIso(), status: 'ACCEPTED' }), leg2])

    expect(within(section).queryByTestId('cancel-outcome')).not.toBeInTheDocument()
  })
})
