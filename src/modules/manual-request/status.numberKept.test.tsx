import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { useGetManualRequestDeliveryQuery, useCancelManualRequestDeliveryMutation } from '../../api/manualRequestApi'
import { getManualRequestApiMode } from '../../utils/manualRequestAuth'

// Operator ruling run9.61 (13 Dec, row 250): "Losing the number should never happen, better to show it twice." The
// order page's address lines (when there is no full address text or address line to show instead) always keep the
// house number, even when the stored street already ends with it.

const mockRouter = { query: { deliveryId: 'del-row-250' } as Record<string, any> }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))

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
}))

jest.mock('../../utils/manualRequestAuth', () => ({ getManualRequestApiMode: jest.fn() }))

jest.mock('../complaints/RiderComplaintSection', () => ({ RiderComplaintSection: () => null }))

function renderWith(pickup: Record<string, unknown>, dropoff: Record<string, unknown>) {
  ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue({
    data: {
      id: 'del-row-250',
      status: 'ACCEPTED',
      createdAt: '2026-12-13T10:00:00Z',
      pickup: { pickupName: 'Nosh', ...pickup },
      dropoff: { dropoffName: 'Elena K.', ...dropoff },
    },
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  })
  return render(<DeliveryStatusPage />)
}

describe('order page address lines, the number never dropped (ruling run9.61)', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    ;(useCancelManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(getManualRequestApiMode as jest.Mock).mockReturnValue('partner')
  })

  it('keeps the number of a street whose name ends in it: pickup "Πάροδος 3" at 3 and drop off "Ermou 120" at 120', () => {
    renderWith(
      { street: 'Πάροδος 3', houseNumber: '3', zipCode: '38221', city: 'Βόλος', countryCode: 'GR' },
      { street: 'Ermou 120', houseNumber: '120', zipCode: '38221', city: 'Volos', countryCode: 'GR' },
    )

    expect(screen.getByText('Πάροδος 3 3, 38221 Βόλος')).toBeInTheDocument()
    expect(screen.getByText('Ermou 120 120, 38221 Volos')).toBeInTheDocument()
  })

  it('keeps it on the pickup line for a stored repeat, and on the drop off line whatever the case', () => {
    renderWith(
      { street: 'Ermou 120', houseNumber: '120', zipCode: '38221', city: 'Volos', countryCode: 'GR' },
      { street: 'Ερμού 12Α', houseNumber: '12α', zipCode: '38221', city: 'Βόλος', countryCode: 'GR' },
    )

    expect(screen.getByText('Ermou 120 120, 38221 Volos')).toBeInTheDocument()
    expect(screen.getByText('Ερμού 12Α 12α, 38221 Βόλος')).toBeInTheDocument()
  })

  it('still joins a plain street and its number, and keeps a date street\'s number', () => {
    renderWith(
      { street: '25 Μαρτίου', houseNumber: '25', zipCode: '38221', city: 'Βόλος', countryCode: 'GR' },
      { street: 'Ιάσονος', houseNumber: '12', zipCode: '38221', city: 'Βόλος', countryCode: 'GR' },
    )

    expect(screen.getByText('25 Μαρτίου 25, 38221 Βόλος')).toBeInTheDocument()
    expect(screen.getByText('Ιάσονος 12, 38221 Βόλος')).toBeInTheDocument()
  })

  it('still prefers the stored address line and the full address text when there is one', () => {
    renderWith(
      { addressLine1: 'Ermou 120', street: 'Ermou 120', houseNumber: '120', zipCode: '38221', city: 'Volos' },
      { formattedAddress: 'Iasonos 12, Volos', street: 'Iasonos 12', houseNumber: '12', city: 'Volos' },
    )

    expect(screen.getByText('Ermou 120, 38221 Volos')).toBeInTheDocument()
    expect(screen.getByText('Iasonos 12, Volos')).toBeInTheDocument()
  })
})
