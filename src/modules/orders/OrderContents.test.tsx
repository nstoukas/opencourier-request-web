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

// Spec 0112 (AC-11, AC-19): "all of it to the rider" is shown only when the rider actually got the supplement.
describe('OrderContents harsh weather line by order outcome (spec 0112, AC-11, AC-19)', () => {
  // Worked example from spec 0112: €6.50 delivery cost including €1.00 harsh weather supplement.
  const WITH_SUPPLEMENT: Partial<PartnerDeliveryDto> = {
    totalCost: 650,
    weatherFee: 100,
  }
  const CANCELLED_AT = '2026-06-15T10:15:00.000Z'

  it.each([
    ['CREATED (looking for a rider)', { status: 'CREATED' }],
    ['DISPATCHED (rider on the way to shop)', { status: 'DISPATCHED' }],
    ['PICKED_UP (rider on the way to customer)', { status: 'PICKED_UP' }],
    ['DROPPED_OFF (delivered)', { status: 'DROPPED_OFF' }],
    [
      'CANCELED with a partnerCharge equal to totalCost (restaurant cancelled after accept)',
      {
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: { amount: 650, currencyCode: 'EUR', reason: 'CANCELLATION' },
        waivedCharge: null,
      },
    ],
    [
      'CANCELED with that full charge later taken back (waivedCharge equal to totalCost)',
      {
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: null,
        waivedCharge: { amount: 650, currencyCode: 'EUR' },
      },
    ],
    [
      'CANCELED with splitOutcome LEFT and a partnerCharge equal to totalCost',
      {
        status: 'CANCELED',
        splitOutcome: 'LEFT' as const,
        cancelledBy: 'RESTAURANT' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: { amount: 650, currencyCode: 'EUR', reason: 'CANCELLATION' },
        waivedCharge: null,
      },
    ],
    [
      'FAILED with a partnerCharge equal to totalCost',
      {
        status: 'FAILED',
        cancelledBy: 'RESTAURANT' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: { amount: 650, currencyCode: 'EUR', reason: 'CANCELLATION' },
        waivedCharge: null,
      },
    ],
    [
      'FAILED with a full charge later taken back (waivedCharge equal to totalCost)',
      {
        status: 'FAILED',
        cancelledBy: 'RESTAURANT' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: null,
        waivedCharge: { amount: 650, currencyCode: 'EUR' },
      },
    ],
  ])('shows the harsh weather line when the order is %s', (_label, overrides) => {
    const order = makeOrder({ ...WITH_SUPPLEMENT, ...overrides })

    const enView = renderContents(order, 'en')
    expect(valueFor('Delivery cost')).toBe(
      '€6.50\nincludes €1.00 for harsh weather, all of it to the rider',
    )
    enView.unmount()

    renderContents(order, 'el')
    expect(valueFor('Κόστος διανομής')).toBe(
      '6,50 €\nπεριλαμβάνει 1,00 € για κακοκαιρία, όλο στον διανομέα',
    )
  })

  it.each([
    [
      'CANCELED by the customer with no charge',
      {
        status: 'CANCELED',
        cancelledBy: 'CUSTOMER' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: null,
        waivedCharge: null,
      },
    ],
    [
      'CANCELED by the co-op with no charge',
      {
        status: 'CANCELED',
        cancelledBy: 'COOP' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: null,
        waivedCharge: null,
      },
    ],
    [
      'CANCELED before any rider accepted (no charge)',
      {
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT' as const,
        hadRider: false,
        cancelledAt: CANCELLED_AT,
        partnerCharge: null,
        waivedCharge: null,
      },
    ],
    [
      'CANCELED with a charge smaller than totalCost (cancel corrected to restaurant later, spec 0110)',
      {
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: { amount: 550, currencyCode: 'EUR', reason: 'CANCELLATION' },
        waivedCharge: null,
      },
    ],
    [
      'CANCELED with a smaller charge that was later taken back (waivedCharge smaller than totalCost)',
      {
        status: 'CANCELED',
        cancelledBy: 'RESTAURANT' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: null,
        waivedCharge: { amount: 550, currencyCode: 'EUR' },
      },
    ],
    [
      'FAILED with no charge',
      {
        status: 'FAILED',
        partnerCharge: null,
        waivedCharge: null,
      },
    ],
    [
      'FAILED with a partnerCharge smaller than totalCost',
      {
        status: 'FAILED',
        cancelledBy: 'RESTAURANT' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: { amount: 550, currencyCode: 'EUR', reason: 'CANCELLATION' },
        waivedCharge: null,
      },
    ],
    [
      'FAILED with a waivedCharge smaller than totalCost',
      {
        status: 'FAILED',
        cancelledBy: 'RESTAURANT' as const,
        cancelledAt: CANCELLED_AT,
        partnerCharge: null,
        waivedCharge: { amount: 550, currencyCode: 'EUR' },
      },
    ],
  ])('hides the harsh weather line while keeping the delivery cost when the order is %s', (_label, overrides) => {
    const order = makeOrder({ ...WITH_SUPPLEMENT, ...overrides })

    const enView = renderContents(order, 'en')
    expect(valueFor('Delivery cost')).toBe('€6.50')
    expect(screen.queryByText(/harsh weather/i)).not.toBeInTheDocument()
    enView.unmount()

    renderContents(order, 'el')
    expect(valueFor('Κόστος διανομής')).toBe('6,50 €')
    expect(screen.queryByText(/κακοκαιρία/i)).not.toBeInTheDocument()
  })
})
