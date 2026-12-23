import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../../i18n/createI18n'
import { CustomerCard } from './CustomerCard'
import { formatDateTime } from '../../../utils/format'
import type { SavedCustomer } from '../types'

// Row 99 (decision 99.1): a restaurant sees on a saved customer that a rider moved its pin, and when.
describe('CustomerCard pin moved by a rider (row 99, spec 0016)', () => {
  const baseCustomer: SavedCustomer = {
    id: 'cust-99',
    name: 'Eleni Volou',
    phone: '+306912340099',
    notes: null,
    addressLine1: 'Iasonos 10',
    addressLine2: null,
    floor: '3',
    doorbell: 'Volou',
    city: 'Volos',
    zipCode: '38221',
    latitude: 39.362,
    longitude: 22.945,
    formattedAddress: 'Iasonos 10, Volos',
    lastUsedAt: '2026-11-01T10:00:00.000Z',
    createdAt: '2026-10-20T10:00:00.000Z',
    updatedAt: '2026-11-03T12:32:00.000Z',
  }

  function renderCard(customer: SavedCustomer) {
    return render(<CustomerCard customer={customer} onEdit={jest.fn()} onDelete={jest.fn()} />)
  }

  it('says "Pin moved by a rider on <date and time>" with a <time dateTime> when pinMovedByRiderAt is set', () => {
    const movedAt = '2026-11-03T12:32:00.000Z'

    renderCard({ ...baseCustomer, pinMovedByRiderAt: movedAt })

    const line = screen.getByText(/Pin moved by a rider on/)
    expect(line).toHaveTextContent(`Pin moved by a rider on ${formatDateTime(movedAt)}`)
    // Athens time, day first, 24 hour clock: 12:32 UTC on 3 November is 14:32 in Volos.
    expect(line).toHaveTextContent('Pin moved by a rider on 03/11/2026, 14:32')

    const time = line.querySelector('time')
    expect(time).not.toBeNull()
    expect(time).toHaveAttribute('dateTime', movedAt)
    expect(time).toHaveTextContent(formatDateTime(movedAt))
  })

  it('shows nothing about a moved pin when pinMovedByRiderAt is null', () => {
    renderCard({ ...baseCustomer, pinMovedByRiderAt: null })

    expect(screen.queryByText(/Pin moved/i)).toBeNull()
    expect(screen.queryByTestId('pin-moved-by-rider')).toBeNull()
  })

  it('shows nothing about a moved pin when pinMovedByRiderAt is absent (an older backend)', () => {
    renderCard(baseCustomer)

    expect(screen.queryByText(/Pin moved/i)).toBeNull()
    expect(screen.queryByTestId('pin-moved-by-rider')).toBeNull()
  })

  it('still shows the name, phone and last used line beside the moved pin line', () => {
    renderCard({ ...baseCustomer, pinMovedByRiderAt: '2026-11-03T12:32:00.000Z' })

    expect(screen.getByRole('heading', { name: 'Eleni Volou' })).toBeInTheDocument()
    expect(screen.getByText('+306912340099')).toBeInTheDocument()
    expect(screen.getByText(/^used /)).toBeInTheDocument()
  })

  it('in Greek, says "Η πινέζα μετακινήθηκε από διανομέα:" ending in a colon without "στις" (Finding 5, decision 47.16)', () => {
    const elI18n = createI18n('el')
    const movedAt = '2026-11-03T12:32:00.000Z'

    render(
      <I18nextProvider i18n={elI18n}>
        <CustomerCard customer={{ ...baseCustomer, pinMovedByRiderAt: movedAt }} onEdit={jest.fn()} onDelete={jest.fn()} />
      </I18nextProvider>,
    )

    const line = screen.getByTestId('pin-moved-by-rider')
    expect(line).toHaveTextContent('Η πινέζα μετακινήθηκε από διανομέα: 03/11/2026, 14:32')
    expect(line).not.toHaveTextContent('στις')
  })

  it('spec 0071 (AC-8): shows "street, town" from addressLine1 and city rather than a long formattedAddress', () => {
    renderCard({
      ...baseCustomer,
      addressLine1: 'Κουμουνδούρου 20',
      city: 'Βόλος',
      formattedAddress: 'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
    })

    expect(screen.getByText('Κουμουνδούρου 20, Βόλος')).toBeInTheDocument()
    expect(screen.queryByText(/Περιφέρεια Θεσσαλίας/)).not.toBeInTheDocument()
  })
})

// Row 245: a customer never used (lastUsedAt null, added by hand on the Customers page) reads "not used
// yet", never "used less than a minute ago" and never a 1970 distance. One an order used keeps its time.
describe('CustomerCard last used line (row 245)', () => {
  const customer: SavedCustomer = {
    id: 'cust-245',
    name: 'Nikos Neos',
    phone: '+306912340245',
    notes: null,
    addressLine1: 'Iasonos 12',
    addressLine2: null,
    floor: null,
    doorbell: null,
    city: 'Volos',
    zipCode: '38221',
    latitude: 39.362,
    longitude: 22.945,
    formattedAddress: 'Iasonos 12, Volos',
    lastUsedAt: null,
    createdAt: '2026-12-13T11:59:30.000Z',
    updatedAt: '2026-12-13T11:59:30.000Z',
  }

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date('2026-12-13T12:00:00.000Z'))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  function renderIn(language: 'en' | 'el', shown: SavedCustomer) {
    return render(
      <I18nextProvider i18n={createI18n(language)}>
        <CustomerCard customer={shown} onEdit={jest.fn()} onDelete={jest.fn()} />
      </I18nextProvider>,
    )
  }

  // The muted line under "phone · street" (spec 0096, AC-26): when an order last used the customer.
  const lastUsedLine = () =>
    screen.getByText('Iasonos 12, Volos').closest('p')!.nextElementSibling as HTMLElement

  it('a never used customer reads "not used yet" in English, with no <time>, no "used" and no 1970', () => {
    renderIn('en', customer)

    expect(screen.getByText('not used yet')).toBeInTheDocument()
    const line = lastUsedLine()
    expect(line).toHaveTextContent(/^not used yet$/)
    expect(line.querySelector('time')).toBeNull()
    expect(line.textContent).not.toMatch(/\bused .*ago/)
    expect(line.textContent).not.toMatch(/less than a minute|1970|56 years|Invalid/i)
  })

  it('a never used customer reads «αχρησιμοποίητος» in Greek, with no <time> and no "χρησιμοποιήθηκε"', () => {
    renderIn('el', customer)

    expect(screen.getByText('αχρησιμοποίητος')).toBeInTheDocument()
    const line = lastUsedLine()
    expect(line).toHaveTextContent(/^αχρησιμοποίητος$/)
    expect(line.querySelector('time')).toBeNull()
    expect(line.textContent).not.toMatch(/χρησιμοποιήθηκε|1970|Invalid/)
  })

  it('the Greek word is the one the retention notice uses ("αχρησιμοποίητος")', () => {
    const el = createI18n('el')
    expect(el.t('customers.notUsedYet')).toBe('αχρησιμοποίητος')
    expect(el.t('customers.retentionMonths', { count: 6 })).toContain('αχρησιμοποίητος')
  })

  it('a customer an order used still reads "used 3 days ago" inside <time dateTime> in English', () => {
    const usedAt = '2026-12-10T12:00:00.000Z'
    renderIn('en', { ...customer, lastUsedAt: usedAt })

    const time = lastUsedLine().querySelector('time')
    expect(time).not.toBeNull()
    expect(time).toHaveAttribute('dateTime', usedAt)
    expect(time).toHaveTextContent(/^used 3 days ago$/)
    expect(screen.queryByText('not used yet')).toBeNull()
  })

  it('a customer an order used still reads "χρησιμοποιήθηκε 3 ημέρες πριν" inside <time dateTime> in Greek', () => {
    const usedAt = '2026-12-10T12:00:00.000Z'
    renderIn('el', { ...customer, lastUsedAt: usedAt })

    const time = lastUsedLine().querySelector('time')
    expect(time).not.toBeNull()
    expect(time).toHaveAttribute('dateTime', usedAt)
    expect(time).toHaveTextContent(/^χρησιμοποιήθηκε 3 ημέρες πριν$/)
    expect(screen.queryByText('αχρησιμοποίητος')).toBeNull()
  })
})
