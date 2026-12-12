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
})
