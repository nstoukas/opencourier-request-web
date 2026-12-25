// Row 243 (test round F9): the CancelOutcome component renders who asked for a cancel and any charge
// with its reason, in English and Greek, using the backend's cents amount without inventing anything.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { CancelOutcome } from './CancelOutcome'

// Intl.NumberFormat places a non-breaking space before € in Greek; normalize it for exact checks.
const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')

function renderInLanguage(
  lang: Language,
  delivery: Parameters<typeof CancelOutcome>[0]['delivery'],
) {
  const i18n = createI18n(lang)
  return render(
    <I18nextProvider i18n={i18n}>
      <CancelOutcome delivery={delivery} />
    </I18nextProvider>,
  )
}

describe('CancelOutcome (row 243)', () => {
  describe('who asked', () => {
    it.each([
      ['RESTAURANT', 'en', "Cancelled at your restaurant's request"],
      ['CUSTOMER', 'en', "Cancelled at the customer's request"],
      ['COOP', 'en', "Cancelled by the co-op's dispatch"],
      ['RESTAURANT', 'el', 'Ακυρώθηκε με αίτημα του καταστήματός σας'],
      ['CUSTOMER', 'el', 'Ακυρώθηκε με αίτημα του πελάτη'],
      ['COOP', 'el', 'Ακυρώθηκε από τον συντονισμό του συνεταιρισμού'],
    ] as const)('shows the %s sentence in %s', (cancelledBy, lang, expected) => {
      renderInLanguage(lang, { cancelledBy, splitOutcome: null, partnerCharge: null })

      expect(screen.getByTestId('cancelled-by')).toHaveTextContent(expected)
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
    })

    it('renders nothing when cancelledBy and partnerCharge are null or absent (older server)', () => {
      const { container: nullContainer } = renderInLanguage('en', {
        cancelledBy: null,
        splitOutcome: null,
        partnerCharge: null,
      })
      expect(nullContainer).toBeEmptyDOMElement()

      const { container: absentContainer } = renderInLanguage('el', {})
      expect(absentContainer).toBeEmptyDOMElement()
    })

    it('renders nothing for an unknown cancelledBy value', () => {
      const { container } = renderInLanguage('en', {
        cancelledBy: 'SOMETHING_ELSE' as any,
        splitOutcome: null,
        partnerCharge: null,
      })
      expect(container).toBeEmptyDOMElement()
    })

    it('shows no who-asked line when splitOutcome is LEFT, even if cancelledBy is RESTAURANT', () => {
      const { container } = renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: 'LEFT',
        partnerCharge: null,
      })
      expect(container).toBeEmptyDOMElement()
      expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
    })
  })

  describe('charge with its reason', () => {
    it('formats 348 cents as 3,48 € in Greek with the cancellation reason, never 348 €', () => {
      renderInLanguage('el', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
      })

      const chargeText = plain(screen.getByTestId('cancel-charge').textContent)
      expect(chargeText).toBe('Χρέωση στο κατάστημά σας: 3,48 €, γιατί την είχε ήδη αποδεχτεί διανομέας')
      expect(chargeText).not.toContain('348 €')
      expect(chargeText).not.toContain('348,00')
    })

    it('formats 348 cents as €3.48 in English with the cancellation reason, never €348', () => {
      renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
      })

      const chargeText = plain(screen.getByTestId('cancel-charge').textContent)
      expect(chargeText).toBe('Charged to your restaurant: €3.48, as a rider had already accepted it')
      expect(chargeText).not.toContain('€348')
      expect(chargeText).not.toContain('348.00')
    })

    it('shows the exact figure returned by the API when given a different amount', () => {
      renderInLanguage('el', {
        cancelledBy: 'CUSTOMER',
        splitOutcome: null,
        partnerCharge: { amount: 525, currencyCode: 'EUR', reason: 'CANCELLATION' },
      })

      expect(plain(screen.getByTestId('cancel-charge').textContent)).toContain('5,25 €')
    })

    it('formats a counting charge in a currency other than EUR using partnerCharge.currencyCode', () => {
      // Non-EUR pins that currencyCode is forwarded instead of defaulting to EUR.
      renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: { amount: 348, currencyCode: 'GBP', reason: 'CANCELLATION' },
      })

      const chargeText = plain(screen.getByTestId('cancel-charge').textContent)
      expect(chargeText).toBe('Charged to your restaurant: £3.48, as a rider had already accepted it')
      expect(chargeText).not.toContain('€')
    })

    it('shows the amount without the cancellation reason when reason is not CANCELLATION', () => {
      const { unmount } = renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'OTHER_REASON' },
      })

      const enCharge = plain(screen.getByTestId('cancel-charge').textContent)
      expect(enCharge).toBe('Charged to your restaurant: €3.48')
      expect(enCharge).not.toMatch(/rider had already accepted/i)
      unmount()

      renderInLanguage('el', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'OTHER_REASON' },
      })

      const elCharge = plain(screen.getByTestId('cancel-charge').textContent)
      expect(elCharge).toBe('Χρέωση στο κατάστημά σας: 3,48 €')
      expect(elCharge).not.toMatch(/αποδεχτεί διανομέας/)
    })

    it('shows no charge line and no "not charged" text when partnerCharge is null or absent', () => {
      renderInLanguage('en', {
        cancelledBy: 'COOP',
        splitOutcome: null,
        partnerCharge: null,
      })

      expect(screen.getByTestId('cancelled-by')).toBeInTheDocument()
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
      expect(screen.queryByText(/charged/i)).not.toBeInTheDocument()
    })

    it.each([
      ['NaN', Number.NaN],
      ['Infinity', Number.POSITIVE_INFINITY],
      ['a string', '348'],
      ['missing', undefined],
    ])('shows no charge line when amount is %s', (_label, badAmount) => {
      renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: { amount: badAmount as any, currencyCode: 'EUR', reason: 'CANCELLATION' },
      })

      expect(screen.getByTestId('cancelled-by')).toBeInTheDocument()
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
    })

    it('renders nothing at all when cancelledBy is absent and charge amount is not finite', () => {
      const { container } = renderInLanguage('en', {
        partnerCharge: { amount: Number.NaN, currencyCode: 'EUR', reason: 'CANCELLATION' },
      })
      expect(container).toBeEmptyDOMElement()
    })
  })

  describe('waived charge taken back (spec 0110, AC-16)', () => {
    it('shows the full English sentence with cents formatted to euros and no charged line', () => {
      renderInLanguage('en', {
        cancelledBy: 'CUSTOMER',
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      })

      const text = plain(screen.getByTestId('cancel-charge-taken-back').textContent)
      expect(text).toBe('The co-op took back its charge of €3.48')
      expect(text).not.toContain('€348')
      expect(text).not.toContain('348.00')
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
      expect(screen.queryByText(/Charged to your restaurant/i)).not.toBeInTheDocument()
    })

    it('shows the full Greek sentence with cents formatted to euros and no charged line', () => {
      renderInLanguage('el', {
        cancelledBy: 'CUSTOMER',
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      })

      const text = plain(screen.getByTestId('cancel-charge-taken-back').textContent)
      expect(text).toBe('Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €')
      expect(text).not.toContain('348 €')
      expect(text).not.toContain('348,00')
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
      expect(screen.queryByText(/Χρέωση στο κατάστημά σας/)).not.toBeInTheDocument()
    })

    it('shows the exact waived figure returned by the API when given a different amount', () => {
      renderInLanguage('el', {
        cancelledBy: 'COOP',
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: 525, currencyCode: 'EUR' },
      })

      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'Ο συνεταιρισμός αναίρεσε τη χρέωση των 5,25 €',
      )
    })

    it('formats a waived charge in a currency other than EUR using waivedCharge.currencyCode', () => {
      // Non-EUR pins that takenBack.currencyCode is passed to format.money rather than 'EUR' or undefined.
      renderInLanguage('en', {
        cancelledBy: 'CUSTOMER',
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: 348, currencyCode: 'GBP' },
      })

      const text = plain(screen.getByTestId('cancel-charge-taken-back').textContent)
      expect(text).toBe('The co-op took back its charge of £3.48')
      expect(text).not.toContain('€')
    })

    it('shows both the returned food line and the taken back line when cancelled after pickup', () => {
      const { unmount } = renderInLanguage('en', {
        cancelledBy: 'CUSTOMER',
        splitOutcome: null,
        cancelledFromStatus: 'PICKED_UP',
        cancelledAt: '2026-12-25T10:00:00.000Z',
        foodOutcome: 'RETURNED',
        partnerCharge: null,
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      })

      expect(screen.getByTestId('cancelled-by')).toHaveTextContent("Cancelled at the customer's request")
      expect(screen.getByTestId('returned-food')).toHaveTextContent('The food was returned to your restaurant.')
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
      unmount()

      renderInLanguage('el', {
        cancelledBy: 'CUSTOMER',
        splitOutcome: null,
        cancelledFromStatus: 'PICKED_UP',
        cancelledAt: '2026-12-25T10:00:00.000Z',
        foodOutcome: 'RETURNED',
        partnerCharge: null,
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      })

      expect(screen.getByTestId('returned-food')).toHaveTextContent('Το φαγητό επιστράφηκε στο κατάστημά σας.')
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €',
      )
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
    })

    it('shows the taken back line when the waived amount is 0', () => {
      const { unmount } = renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: 0, currencyCode: 'EUR' },
      })
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €0.00',
      )
      unmount()

      renderInLanguage('el', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: 0, currencyCode: 'EUR' },
      })
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'Ο συνεταιρισμός αναίρεσε τη χρέωση των 0,00 €',
      )
    })

    it('shows no taken back line when waivedCharge is null or absent, keeping partnerCharge as before', () => {
      const { unmount } = renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
        waivedCharge: null,
      })
      expect(plain(screen.getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €3.48, as a rider had already accepted it',
      )
      expect(screen.queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
      expect(screen.queryByText(/took back/i)).not.toBeInTheDocument()
      unmount()

      // Older server: no waivedCharge key at all.
      renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
      })
      expect(plain(screen.getByTestId('cancel-charge').textContent)).toBe(
        'Charged to your restaurant: €3.48, as a rider had already accepted it',
      )
      expect(screen.queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })

    it('shows only the counting charge and never "took back" if both partnerCharge and waivedCharge arrive', () => {
      renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: { amount: 348, currencyCode: 'EUR', reason: 'CANCELLATION' },
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      })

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
      ['-Infinity', Number.NEGATIVE_INFINITY],
      ['null', null],
      ['missing', undefined],
    ])('shows no taken back line when waivedCharge.amount is %s', (_label, badAmount) => {
      renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: badAmount as any, currencyCode: 'EUR' },
      })

      expect(screen.getByTestId('cancelled-by')).toBeInTheDocument()
      expect(screen.queryByTestId('cancel-charge-taken-back')).not.toBeInTheDocument()
    })

    it('renders nothing at all when only a broken waivedCharge is present', () => {
      const { container } = renderInLanguage('en', {
        cancelledBy: null,
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: Number.NaN, currencyCode: 'EUR' },
      })
      expect(container).toBeEmptyDOMElement()
    })

    it('shows the taken back line even when cancelledBy is null and there is no food line', () => {
      renderInLanguage('en', {
        cancelledBy: null,
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      })

      expect(screen.getByTestId('cancel-outcome')).toBeInTheDocument()
      expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(screen.queryByTestId('returned-food')).not.toBeInTheDocument()
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
    })

    it('shows no who-cancelled line but still shows the taken back line when splitOutcome is LEFT', () => {
      renderInLanguage('en', {
        cancelledBy: 'RESTAURANT',
        splitOutcome: 'LEFT',
        partnerCharge: null,
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      })

      expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
    })

    it.each(['CUSTOMER', 'COOP'] as const)(
      'shows no who-cancelled line and still shows the taken back line when splitOutcome is LEFT after a correction to %s',
      (cancelledBy) => {
        // Spec 0110 AC-1 & AC-16: a LEFT cancel corrected away from RESTAURANT keeps its own sentence in place of who cancelled.
        renderInLanguage('en', {
          cancelledBy,
          splitOutcome: 'LEFT',
          partnerCharge: null,
          waivedCharge: { amount: 348, currencyCode: 'EUR' },
        })

        expect(screen.queryByTestId('cancelled-by')).not.toBeInTheDocument()
        expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
        expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
          'The co-op took back its charge of €3.48',
        )
      },
    )

    it.each([
      ['RESTAURANT', 'en', "Cancelled at your restaurant's request", 'The co-op took back its charge of €3.48'],
      ['CUSTOMER', 'en', "Cancelled at the customer's request", 'The co-op took back its charge of €3.48'],
      ['COOP', 'en', "Cancelled by the co-op's dispatch", 'The co-op took back its charge of €3.48'],
      ['RESTAURANT', 'el', 'Ακυρώθηκε με αίτημα του καταστήματός σας', 'Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €'],
      ['CUSTOMER', 'el', 'Ακυρώθηκε με αίτημα του πελάτη', 'Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €'],
      ['COOP', 'el', 'Ακυρώθηκε από τον συντονισμό του συνεταιρισμού', 'Ο συνεταιρισμός αναίρεσε τη χρέωση των 3,48 €'],
    ] as const)('shows corrected %s together with the waived charge in %s', (cancelledBy, lang, expectedWho, expectedWaived) => {
      renderInLanguage(lang, {
        cancelledBy,
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: { amount: 348, currencyCode: 'EUR' },
      })

      expect(screen.getByTestId('cancelled-by')).toHaveTextContent(expectedWho)
      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(expectedWaived)
      expect(screen.queryByTestId('cancel-charge')).not.toBeInTheDocument()
    })

    it('never shows waiveReason or waivedByLabel even if a careless API answer includes them', () => {
      // Simulate extra admin-only fields leaking onto the response; AC-16 forbids showing either.
      const leakyDelivery = {
        cancelledBy: 'CUSTOMER',
        splitOutcome: null,
        partnerCharge: null,
        waivedCharge: {
          amount: 348,
          currencyCode: 'EUR',
          waiveReason: 'Wrong party picked on phone',
          waivedByLabel: 'Maria Papadopoulou',
        },
        waiveReason: 'Top level reason',
        waivedByLabel: 'Nikos Admin',
      } as any

      const { container } = renderInLanguage('en', leakyDelivery)

      expect(plain(screen.getByTestId('cancel-charge-taken-back').textContent)).toBe(
        'The co-op took back its charge of €3.48',
      )
      expect(container.textContent).not.toContain('Wrong party picked on phone')
      expect(container.textContent).not.toContain('Maria Papadopoulou')
      expect(container.textContent).not.toContain('Top level reason')
      expect(container.textContent).not.toContain('Nikos Admin')
    })
  })
})
