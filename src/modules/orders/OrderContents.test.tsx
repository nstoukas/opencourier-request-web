// Spec 0112 (AC-7, AC-13, AC-19, AC-21): the harsh weather supplement line under the delivery cost on an order page.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { OrderContents } from './OrderContents'

// Intl puts a non-breaking space before € in Greek ("0,68\u00a0€"); normalize spaces while keeping line breaks.
const plain = (text: string | null | undefined) => (text ?? '').replace(/[\u00a0\u202f]/g, ' ')

function makeOrder(overrides: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  return {
    id: 'del-order-001',
    status: 'ACCEPTED',
    orderReference: null,
    currencyCode: 'EUR',
    totalCost: 418,
    orderTotalValue: 1850,
    orderItems: [{ name: 'Souvlaki', quantity: 2 }],
    createdAt: '2026-06-15T10:00:00.000Z',
    pickupReadyAt: null,
    readyAt: null,
    foodReadyAt: null,
    pickupDeadlineAt: null,
    dropoffEta: null,
    dropoffReadyAt: null,
    dropoffDeadlineAt: null,
    ...overrides,
  }
}

function renderContents(order: PartnerDeliveryDto, language: Language = 'en') {
  const i18n = createI18n(language)
  return render(
    <I18nextProvider i18n={i18n}>
      <OrderContents order={order} />
    </I18nextProvider>,
  )
}

// DetailList pairs each <dt> label with its immediately following <dd> value.
function valueFor(label: string): string {
  const term = screen.getByText(label)
  const value = term.nextElementSibling
  expect(value?.tagName).toBe('DD')
  return plain(value?.textContent)
}

describe('OrderContents harsh weather supplement (spec 0112, AC-7, AC-13, AC-19, AC-21)', () => {
  it('shows the harsh weather words under the delivery cost in English (€0.68)', () => {
    renderContents(makeOrder({ totalCost: 418, weatherFee: 68 }), 'en')

    expect(valueFor('Delivery cost')).toBe(
      '€4.18\nincludes €0.68 for harsh weather, all of it to the rider',
    )
  })

  it('shows the harsh weather words under the delivery cost in Greek (0,68 €)', () => {
    renderContents(makeOrder({ totalCost: 418, weatherFee: 68 }), 'el')

    expect(valueFor('Κόστος διανομής')).toBe(
      '4,18 €\nπεριλαμβάνει 0,68 € για κακοκαιρία, όλο στον διανομέα',
    )
  })

  it.each([
    ['weatherFee is 0', { totalCost: 350, weatherFee: 0 }, '€3.50', '3,50 €'],
    ['a split leg sends totalCost 0 and weatherFee 0', { totalCost: 0, weatherFee: 0 }, '€0.00', '0,00 €'],
    ['weatherFee is missing (older server)', { totalCost: 350 }, '€3.50', '3,50 €'],
    [
      'only weatherPercent is present without a positive weatherFee',
      { totalCost: 350, weatherPercent: 20 } as Partial<PartnerDeliveryDto>,
      '€3.50',
      '3,50 €',
    ],
  ])('shows exactly the old delivery cost text when %s', (_case, overrides, expectedEn, expectedEl) => {
    const enView = renderContents(makeOrder(overrides), 'en')
    expect(valueFor('Delivery cost')).toBe(expectedEn)
    expect(screen.queryByText(/harsh weather/i)).not.toBeInTheDocument()
    enView.unmount()

    renderContents(makeOrder(overrides), 'el')
    expect(valueFor('Κόστος διανομής')).toBe(expectedEl)
    expect(screen.queryByText(/κακοκαιρία/i)).not.toBeInTheDocument()
  })

  it('AC-7: never renders an admin name or id even if the order response held one', () => {
    const orderWithAdmin = {
      ...makeOrder({ totalCost: 418, weatherFee: 68 }),
      startedBy: 'Eleni Papadopoulou',
      startedByUserId: 'admin-user-42',
    } as PartnerDeliveryDto

    renderContents(orderWithAdmin, 'en')

    expect(valueFor('Delivery cost')).toContain('includes €0.68 for harsh weather, all of it to the rider')
    expect(document.body).not.toHaveTextContent('Eleni Papadopoulou')
    expect(document.body).not.toHaveTextContent('admin-user-42')
  })
})
