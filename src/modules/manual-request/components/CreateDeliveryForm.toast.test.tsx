// Row 241 review (minor 1): the creation toast after sending names the order by its 6-character code
// ("Order #<code> is now being processed."), never the full 25-character internal id, in English and Greek.
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../../i18n/createI18n'
import { CreateDeliveryForm } from './CreateDeliveryForm'
import {
  usePartnerProfileQuery,
  useCreateManualRequestQuoteMutation,
  useConfirmManualRequestDeliveryMutation,
} from '../../../api/manualRequestApi'
import { useRequestPageNavigator } from '../../../hooks/useRequestPageNavigator'
import { PartnerProfileDto } from '../types'
import { saveCustomerAfterOrder } from '../../saved-customers/utils/saveAfterOrder'
import { useSavedCustomerSearch } from '../../saved-customers/hooks/useSavedCustomerSearch'

const mockToast = jest.fn()
jest.mock('../../../admin-web-components/components/molecules/toast/useToast', () => ({
  ...jest.requireActual('../../../admin-web-components/components/molecules/toast/useToast'),
  useToast: () => ({ toast: mockToast, toasts: [], dismiss: jest.fn() }),
}))

// PinMapCanvas uses react-leaflet (ESM only), so tests stub it.
jest.mock('./PinMapCanvas', () => ({
  PinMapCanvas: () => <div data-testid="mock-pin-map-canvas" />,
}))

jest.mock('../../../api/manualRequestApi', () => ({
  usePartnerProfileQuery: jest.fn(),
  useCreateManualRequestQuoteMutation: jest.fn(),
  useConfirmManualRequestDeliveryMutation: jest.fn(),
}))

jest.mock('../../../hooks/useRequestPageNavigator', () => ({
  useRequestPageNavigator: jest.fn(),
}))

jest.mock('../../saved-customers/utils/saveAfterOrder', () => ({
  CUSTOMER_SAVE_FAILURES: ['clash', 'invalid', 'failed'],
  saveCustomerAfterOrder: jest.fn().mockResolvedValue('none'),
}))

jest.mock('../../saved-customers/hooks/useSavedCustomerSearch', () => ({
  useSavedCustomerSearch: jest.fn().mockReturnValue({ status: 'idle' }),
}))

jest.mock('../../saved-customers/hooks/useRetentionMonths', () => ({
  useRetentionMonths: jest.fn().mockReturnValue(12),
  retentionHelperText: () => 'Only your restaurant sees it.',
}))

const fixtureProfile: PartnerProfileDto = {
  name: 'Nosh',
  phoneNumber: '+302421012345',
  pickupAddress: {
    street: 'Ermou',
    houseNumber: '120',
    city: 'Volos',
    state: 'Thessaly',
    zipCode: '38221',
    countryCode: 'GR',
    latitude: 39.3628,
    longitude: 22.9435,
    formattedAddress: 'Ermou 120, Volos, Thessaly, 38221, GR',
  },
}

const sampleCustomer = {
  id: 'cust-toast-1',
  name: 'Vassilis Spanoulis',
  phone: '+306911223344',
  notes: 'Ring twice',
  addressLine1: 'Iasonos 80',
  addressLine2: null,
  floor: '4',
  doorbell: 'Spanoulis',
  city: 'Volos',
  zipCode: '38221',
  latitude: 39.361,
  longitude: 22.942,
  formattedAddress: 'Iasonos 80, Volos',
  lastUsedAt: '2026-10-26T10:00:00Z',
  createdAt: '2026-10-20T10:00:00Z',
  updatedAt: '2026-10-26T10:00:00Z',
}

const FULL_DELIVERY_ID = 'cly999888777666555473tlme'

describe('CreateDeliveryForm creation toast uses the 6-character order code (row 241)', () => {
  const mockCreateQuote = jest.fn()
  const mockConfirmDelivery = jest.fn()
  const mockNavigator = { goToManualRequestStatus: jest.fn() }

  beforeEach(() => {
    jest.resetAllMocks()
    ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({ data: fixtureProfile, isLoading: false, error: undefined })
    ;(useCreateManualRequestQuoteMutation as jest.Mock).mockReturnValue([mockCreateQuote, { isLoading: false }])
    ;(useConfirmManualRequestDeliveryMutation as jest.Mock).mockReturnValue([mockConfirmDelivery, { isLoading: false }])
    ;(useRequestPageNavigator as jest.Mock).mockReturnValue(mockNavigator)
    ;(saveCustomerAfterOrder as jest.Mock).mockResolvedValue('none')
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({ status: 'ready', items: [sampleCustomer], total: 1 })
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ savedCustomerRetentionMonths: 12 }),
    })
    mockCreateQuote.mockResolvedValue({
      id: 'cm11122233344455566677788',
      quoteRangeFrom: 380,
      quoteRangeTo: 380,
      currency: 'EUR',
      duration: 15,
      distance: 2.0,
      distanceUnit: 'km',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      dropoffEta: null,
      createdAt: new Date().toISOString(),
    })
    mockConfirmDelivery.mockResolvedValue({ id: FULL_DELIVERY_ID, status: 'CREATED' })
  })

  it('shows "Order #73tlme is now being processed." in English and never the full 25-char id', async () => {
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    fireEvent.click(screen.getByText('Vassilis Spanoulis').closest('[role="option"]')!)
    fireEvent.click(screen.getByRole('radio', { name: 'Now' }))
    fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '20' } })
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Box size' })).getByRole('radio', { name: 'Small' }))

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Get price' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send order' }))
    })

    expect(mockToast).toHaveBeenCalledWith({
      title: 'Delivery created',
      description: 'Order #73tlme is now being processed.',
    })
    expect(mockToast.mock.calls[0][0].description).not.toContain(FULL_DELIVERY_ID)
  })

  it('shows "Η παραγγελία #73tlme είναι σε επεξεργασία." in Greek and never the full 25-char id', async () => {
    render(
      <I18nextProvider i18n={createI18n('el')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    fireEvent.click(screen.getByText('Vassilis Spanoulis').closest('[role="option"]')!)
    fireEvent.click(screen.getByRole('radio', { name: 'Τώρα' }))
    fireEvent.change(screen.getByLabelText(/Σύνολο παραγγελίας/i), { target: { value: '20' } })
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Μέγεθος κουτιού' })).getByRole('radio', { name: 'Μικρό' }))

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Λήψη τιμής' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Αποστολή παραγγελίας' }))
    })

    expect(mockToast).toHaveBeenCalledWith({
      title: 'Η διανομή δημιουργήθηκε',
      description: 'Η παραγγελία #73tlme είναι σε επεξεργασία.',
    })
    expect(mockToast.mock.calls[0][0].description).not.toContain(FULL_DELIVERY_ID)
  })
})
