import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { useGetManualRequestDeliveryQuery, useCancelManualRequestDeliveryMutation } from '../../api/manualRequestApi'
import { getManualRequestApiMode } from '../../utils/manualRequestAuth'

// Row 250: the order page read "Ermou 120 120" for a stored street that already held its number. The page's
// address lines say the number once (only when there is no full address text or address line to show instead).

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

describe('order page address lines, the number once (row 250)', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    ;(useCancelManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(getManualRequestApiMode as jest.Mock).mockReturnValue('partner')
  })

  it('shows "Ermou 120, 38221 Volos" for a pickup stored as street "Ermou 120" and number "120", never "Ermou 120 120"', () => {
    const { container } = renderWith(
      { street: 'Ermou 120', houseNumber: '120', zipCode: '38221', city: 'Volos', countryCode: 'GR' },
      { street: 'Ιάσονος', houseNumber: '12', zipCode: '38221', city: 'Βόλος', countryCode: 'GR' },
    )

    expect(screen.getByText('Ermou 120, 38221 Volos')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/120 120/)
    // A street that does not already end with its number still gets it.
    expect(screen.getByText('Ιάσονος 12, 38221 Βόλος')).toBeInTheDocument()
  })

  it('says the number once on the drop off line too, and keeps a date street\'s number on the pickup line', () => {
    renderWith(
      { street: '25 Μαρτίου', houseNumber: '25', zipCode: '38221', city: 'Βόλος', countryCode: 'GR' },
      { street: 'Ερμού 12Α', houseNumber: '12α', zipCode: '38221', city: 'Βόλος', countryCode: 'GR' },
    )

    expect(screen.getByText('25 Μαρτίου 25, 38221 Βόλος')).toBeInTheDocument()
    expect(screen.getByText('Ερμού 12Α, 38221 Βόλος')).toBeInTheDocument()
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
