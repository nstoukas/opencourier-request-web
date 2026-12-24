// Pin timezone to Europe/Athens (co-op's timezone) before tests run.
process.env.TZ = 'Europe/Athens'

import React from 'react'
import '@testing-library/jest-dom'
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { EditDeliveryDialog, toDatetimeLocal, timeToSend, textToSend } from './EditDeliveryDialog'
import { fetchPartnerDelivery, useUpdateManualRequestDeliveryMutation } from '../../api/manualRequestApi'
import { REQUEST_TIMEOUT_CODE, TOO_MANY_REQUESTS_CODE } from '../../i18n/serverText'
import { dropFocusWhenDisabled } from '../../test-utils/chromeFocus'
import { PartnerDeliveryDto, PartnerDeliveryDropoffDto, PartnerDeliveryPickupDto } from '../manual-request/types'

// Mock the manualRequestApi functions used by EditDeliveryDialog.
const mockUpdateDelivery = jest.fn()
const mockFetchPartnerDelivery = jest.fn()

function mockPickup(fields: Partial<PartnerDeliveryPickupDto> = {}): PartnerDeliveryPickupDto {
  return {
    id: 'pic-1',
    latitude: 39.36,
    longitude: 22.94,
    formattedAddress: 'Volos',
    city: 'Volos',
    state: 'Magnesia',
    pickupName: 'Restaurant',
    pickupPhoneNumber: '2421000000',
    pickupBusinessName: 'Restaurant Co',
    pickupNotes: '',
    ...fields,
  }
}

function mockDropoff(fields: Partial<PartnerDeliveryDropoffDto> = {}): PartnerDeliveryDropoffDto {
  return {
    id: 'drp-1',
    latitude: 39.36,
    longitude: 22.94,
    formattedAddress: 'Volos',
    city: 'Volos',
    state: 'Magnesia',
    dropoffName: 'Customer',
    dropoffPhoneNumber: '6900000000',
    dropoffBusinessName: '',
    dropoffNotes: '',
    ...fields,
  }
}

jest.mock('../../api/manualRequestApi', () => ({
  fetchPartnerDelivery: (...args: any[]) => mockFetchPartnerDelivery(...args),
  useUpdateManualRequestDeliveryMutation: () => {
    const [isLoading, setIsLoading] = React.useState(false)
    const trigger = React.useCallback(async (vars: any) => {
      setIsLoading(true)
      try {
        return await mockUpdateDelivery(vars)
      } finally {
        setIsLoading(false)
      }
    }, [])
    return [trigger, { isLoading }]
  },
}))

function mockDelivery(fields: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  return {
    id: 'del-1',
    status: 'ACCEPTED',
    orderReference: 'ORD-1',
    currencyCode: 'EUR',
    totalCost: 500,
    createdAt: '2026-11-25T10:00:00.000Z',
    pickupReadyAt: '2026-11-25T10:15:00.000Z',
    readyAt: null,
    foodReadyAt: null,
    dropoffEta: null,
    pickupDeadlineAt: '2026-11-25T11:00:00.000Z',
    dropoffReadyAt: '2026-11-25T10:30:00.000Z',
    dropoffDeadlineAt: '2026-11-25T11:30:00.000Z',
    pickup: mockPickup(),
    dropoff: mockDropoff(),
    ...fields,
  }
}

describe('EditDeliveryDialog (Row 165: after a refused edit, the portal shows the order as it is now)', () => {
  const onClose = jest.fn()
  const onSaved = jest.fn()

  const initialDelivery: PartnerDeliveryDto = mockDelivery({
    id: 'del-old-1',
    orderReference: 'ORD-OLD-REF',
    pickupReadyAt: '2026-11-25T10:15:00.000Z',
    pickupDeadlineAt: '2026-11-25T11:00:00.000Z',
    dropoffReadyAt: '2026-11-25T10:30:00.000Z',
    dropoffDeadlineAt: '2026-11-25T11:30:00.000Z',
    pickup: mockPickup({
      pickupNotes: 'Old pickup instructions',
    }),
    dropoff: mockDropoff({
      dropoffNotes: 'Old dropoff instructions',
      latitude: 39.361,
      longitude: 22.941,
    }),
  })

  const reloadedDelivery: PartnerDeliveryDto = mockDelivery({
    id: 'del-reloaded-2',
    orderReference: 'ORD-RELOADED-REF',
    totalCost: 650,
    pickupReadyAt: '2026-11-25T10:45:00.000Z',
    pickupDeadlineAt: '2026-11-25T12:00:00.000Z',
    dropoffReadyAt: '2026-11-25T11:45:00.000Z',
    dropoffDeadlineAt: '2026-11-25T12:45:00.000Z',
    pickup: mockPickup({
      pickupNotes: 'Current pickup instructions from backend',
    }),
    dropoff: mockDropoff({
      dropoffNotes: 'Current dropoff instructions from backend',
      latitude: 39.385,
      longitude: 22.965,
    }),
  })

  beforeEach(() => {
    jest.resetAllMocks()
  })

  // Helper to query all edit inputs from the dialog DOM (rendered via portal into document.body)
  function getInputs() {
    return {
      orderRef: document.querySelector('#edit-order-ref') as HTMLInputElement,
      pickupNotes: document.querySelector('#edit-pickup-notes') as HTMLTextAreaElement,
      pickupDeadline: document.querySelector('#edit-pickup-deadline') as HTMLInputElement,
      dropoffNotes: document.querySelector('#edit-dropoff-notes') as HTMLTextAreaElement,
      dropoffReady: document.querySelector('#edit-dropoff-ready') as HTMLInputElement,
      dropoffDeadline: document.querySelector('#edit-dropoff-deadline') as HTMLInputElement,
    }
  }

  describe('Clause 1: reload on each of the three server refusals (PARTNER_EDIT_ORDER_ENDED, PARTNER_EDIT_POINT_HELD, PARTNER_EDIT_CHANGED)', () => {
    it('after PARTNER_EDIT_ORDER_ENDED refusal, rereads order and fills boxes with current values, showing refusal and editReloaded in English', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_ORDER_ENDED',
        message: 'This order has ended, so it can no longer be changed.',
      })
      mockFetchPartnerDelivery.mockResolvedValueOnce(reloadedDelivery)

      const { container } = render(
        <EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />,
      )

      const inputsBefore = getInputs()
      expect(inputsBefore.orderRef.value).toBe('ORD-OLD-REF')
      expect(inputsBefore.pickupNotes.value).toBe('Old pickup instructions')

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockFetchPartnerDelivery).toHaveBeenCalledWith('del-old-1')
      })

      // Refusal sentence stays shown
      expect(
        screen.getByText('This order has ended, so it can no longer be changed.'),
      ).toBeInTheDocument()

      // The line orders.editReloaded shows
      expect(screen.getByText('The boxes now show the order as it is.')).toBeInTheDocument()

      // The boxes now show the current values read again with fetchPartnerDelivery
      const inputsAfter = getInputs()
      expect(inputsAfter.orderRef.value).toBe('ORD-RELOADED-REF')
      expect(inputsAfter.pickupNotes.value).toBe('Current pickup instructions from backend')
      expect(inputsAfter.pickupDeadline.value).toBe('2026-11-25T14:00')
      expect(inputsAfter.dropoffNotes.value).toBe('Current dropoff instructions from backend')
      expect(inputsAfter.dropoffReady.value).toBe('2026-11-25T13:45')
      expect(inputsAfter.dropoffDeadline.value).toBe('2026-11-25T14:45')

      // Assert they are not the old values
      expect(inputsAfter.orderRef.value).not.toBe('ORD-OLD-REF')
      expect(inputsAfter.pickupNotes.value).not.toBe('Old pickup instructions')
      expect(inputsAfter.pickupDeadline.value).not.toBe('2026-11-25T11:00')
      expect(inputsAfter.dropoffNotes.value).not.toBe('Old dropoff instructions')
      expect(inputsAfter.dropoffReady.value).not.toBe('2026-11-25T10:30')
      expect(inputsAfter.dropoffDeadline.value).not.toBe('2026-11-25T11:30')
    })

    it('after PARTNER_EDIT_POINT_HELD refusal, rereads order and fills boxes with current values, showing refusal and editReloaded in English', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_POINT_HELD',
        message: "A rider is already on this order, so its drop off point can't move. Message dispatch to change it.",
      })
      mockFetchPartnerDelivery.mockResolvedValueOnce(reloadedDelivery)

      const { container } = render(
        <EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockFetchPartnerDelivery).toHaveBeenCalledWith('del-old-1')
      })

      expect(
        screen.getByText(
          "A rider is already on this order, so its drop off point can't move. Message dispatch to change it.",
        ),
      ).toBeInTheDocument()
      expect(screen.getByText('The boxes now show the order as it is.')).toBeInTheDocument()

      const inputs = getInputs()
      expect(inputs.orderRef.value).toBe('ORD-RELOADED-REF')
      expect(inputs.pickupNotes.value).toBe('Current pickup instructions from backend')
      expect(inputs.pickupDeadline.value).toBe('2026-11-25T14:00')
      expect(inputs.dropoffNotes.value).toBe('Current dropoff instructions from backend')
      expect(inputs.dropoffReady.value).toBe('2026-11-25T13:45')
      expect(inputs.dropoffDeadline.value).toBe('2026-11-25T14:45')
    })

    it('after PARTNER_EDIT_CHANGED refusal, rereads order and fills boxes with current values, showing refusal and editReloaded in English', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_CHANGED',
        message: 'This order just changed. Look again before you save.',
      })
      mockFetchPartnerDelivery.mockResolvedValueOnce(reloadedDelivery)

      const { container } = render(
        <EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockFetchPartnerDelivery).toHaveBeenCalledWith('del-old-1')
      })

      expect(
        screen.getByText('This order just changed. Look again before you save.'),
      ).toBeInTheDocument()
      expect(screen.getByText('The boxes now show the order as it is.')).toBeInTheDocument()

      const inputs = getInputs()
      expect(inputs.orderRef.value).toBe('ORD-RELOADED-REF')
      expect(inputs.pickupNotes.value).toBe('Current pickup instructions from backend')
      expect(inputs.pickupDeadline.value).toBe('2026-11-25T14:00')
      expect(inputs.dropoffNotes.value).toBe('Current dropoff instructions from backend')
      expect(inputs.dropoffReady.value).toBe('2026-11-25T13:45')
      expect(inputs.dropoffDeadline.value).toBe('2026-11-25T14:45')
    })

    it('renders the refusal message and orders.editReloaded in Greek for each refusal code', async () => {
      const i18nEl = createI18n('el')

      // 1. PARTNER_EDIT_CHANGED in Greek
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_CHANGED',
        message: 'This order just changed. Look again before you save.',
      })
      mockFetchPartnerDelivery.mockResolvedValueOnce(reloadedDelivery)

      const { unmount } = render(
        <I18nextProvider i18n={i18nEl}>
          <EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

      await waitFor(() => {
        expect(
          screen.getByText('Η παραγγελία μόλις άλλαξε. Δείτε την ξανά πριν αποθηκεύσετε.'),
        ).toBeInTheDocument()
      })
      expect(
        screen.getByText('Τα πεδία δείχνουν τώρα την παραγγελία όπως είναι.'),
      ).toBeInTheDocument()
      unmount()

      // 2. PARTNER_EDIT_ORDER_ENDED in Greek
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_ORDER_ENDED',
        message: 'This order has ended, so it can no longer be changed.',
      })
      mockFetchPartnerDelivery.mockResolvedValueOnce(reloadedDelivery)

      const render2 = render(
        <I18nextProvider i18n={i18nEl}>
          <EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

      await waitFor(() => {
        expect(
          screen.getByText('Αυτή η παραγγελία έχει ολοκληρωθεί, οπότε δεν αλλάζει πια.'),
        ).toBeInTheDocument()
      })
      expect(
        screen.getByText('Τα πεδία δείχνουν τώρα την παραγγελία όπως είναι.'),
      ).toBeInTheDocument()
      render2.unmount()

      // 3. PARTNER_EDIT_POINT_HELD in Greek
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_POINT_HELD',
        message: "A rider is already on this order, so its drop off point can't move. Message dispatch to change it.",
      })
      mockFetchPartnerDelivery.mockResolvedValueOnce(reloadedDelivery)

      render(
        <I18nextProvider i18n={i18nEl}>
          <EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

      await waitFor(() => {
        expect(
          screen.getByText(
            'Ένας διανομέας έχει ήδη αναλάβει αυτή την παραγγελία, οπότε το σημείο παράδοσης δεν μετακινείται. Στείλτε μήνυμα στη διανομή για να το αλλάξετε.',
          ),
        ).toBeInTheDocument()
      })
      expect(
        screen.getByText('Τα πεδία δείχνουν τώρα την παραγγελία όπως είναι.'),
      ).toBeInTheDocument()
    })
  })

  describe('Clause 2: second save after reload sends reloaded order id with untouched fields left out (Row 165 / Row 178)', () => {
    it('sends the reloaded order’s id on a second save, leaving untouched fields out and never sending coordinates', async () => {
      // First save fails with refusal
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_CHANGED',
        message: 'This order just changed. Look again before you save.',
      })
      mockFetchPartnerDelivery.mockResolvedValueOnce(reloadedDelivery)

      const { container } = render(
        <EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />,
      )

      // First click -> refusal -> reload
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockFetchPartnerDelivery).toHaveBeenCalledWith('del-old-1')
      })

      // The boxes are updated to reloaded values
      const inputs = getInputs()
      expect(inputs.orderRef.value).toBe('ORD-RELOADED-REF')

      // Second save succeeds
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-reloaded-2', status: 'ACCEPTED' })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(2)
      })

      // Check first save sent initial delivery id and left untouched fields out (Row 178)
      expect(mockUpdateDelivery).toHaveBeenNthCalledWith(1, {
        deliveryId: 'del-old-1',
        orderReference: undefined,
        pickupNotes: undefined,
        pickupDeadlineAt: undefined,
        dropoffNotes: undefined,
        dropoffReadyAt: undefined,
        dropoffDeadlineAt: undefined,
      })
      expect('pickupReadyAt' in mockUpdateDelivery.mock.calls[0][0]).toBe(false)
      expect('dropoffLatitude' in mockUpdateDelivery.mock.calls[0][0]).toBe(false)
      expect('dropoffLongitude' in mockUpdateDelivery.mock.calls[0][0]).toBe(false)

      // Check second save sent RELOADED delivery values:
      // - reloaded delivery id ('del-reloaded-2')
      // - dropoff coordinates are never sent (Row 178)
      // - stored pickupReadyAt is never sent (decision 168.2)
      // - reloaded stored times left out as undefined because untouched
      // - reloaded order reference and notes left out as undefined because untouched (Row 178)
      expect(mockUpdateDelivery).toHaveBeenNthCalledWith(2, {
        deliveryId: 'del-reloaded-2',
        orderReference: undefined,
        pickupNotes: undefined,
        pickupDeadlineAt: undefined,
        dropoffNotes: undefined,
        dropoffReadyAt: undefined,
        dropoffDeadlineAt: undefined,
      })
      expect('pickupReadyAt' in mockUpdateDelivery.mock.calls[1][0]).toBe(false)
      expect('dropoffLatitude' in mockUpdateDelivery.mock.calls[1][0]).toBe(false)
      expect('dropoffLongitude' in mockUpdateDelivery.mock.calls[1][0]).toBe(false)

      expect(onSaved).toHaveBeenCalledTimes(1)
    })
  })

  describe('Clause 3: successful save, network failure, and failed reread', () => {
    it('a successful save calls onSaved and does not reread the order', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-old-1', status: 'ACCEPTED' })

      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      expect(onSaved).toHaveBeenCalledTimes(1)
      expect(mockFetchPartnerDelivery).not.toHaveBeenCalled()
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()
    })

    it('a network failure (no server sentence) keeps typed values and does not reread', async () => {
      // Simulating a network error or failure with NO_ANSWER_CODE
      mockUpdateDelivery.mockRejectedValueOnce({
        code: 'NO_ANSWER',
        message: '',
      })

      const { container } = render(
        <EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />,
      )

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: 'TYPED-REF-123' } })
      fireEvent.change(inputs.pickupNotes, { target: { value: 'Custom typed pickup note' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      // Update failed message is shown
      expect(screen.getByText('Update failed.')).toBeInTheDocument()

      // Does not reread
      expect(mockFetchPartnerDelivery).not.toHaveBeenCalled()
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()

      // Keeps restaurant's typed values
      expect(inputs.orderRef.value).toBe('TYPED-REF-123')
      expect(inputs.pickupNotes.value).toBe('Custom typed pickup note')
      expect(onSaved).not.toHaveBeenCalled()
    })

    it('a failed reread keeps the typed values and the refusal stays shown', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_CHANGED',
        message: 'This order just changed. Look again before you save.',
      })
      // Reread fails (e.g. network timeout or 500)
      mockFetchPartnerDelivery.mockRejectedValueOnce(new Error('Reread failed'))

      const { container } = render(
        <EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />,
      )

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: 'TYPED-REF-456' } })
      fireEvent.change(inputs.dropoffNotes, { target: { value: 'Custom typed dropoff note' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockFetchPartnerDelivery).toHaveBeenCalledWith('del-old-1')
      })

      // Refusal shows
      expect(
        screen.getByText('This order just changed. Look again before you save.'),
      ).toBeInTheDocument()

      // Reload line does not show because reload failed
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()

      // Typed values are preserved
      expect(inputs.orderRef.value).toBe('TYPED-REF-456')
      expect(inputs.dropoffNotes.value).toBe('Custom typed dropoff note')
      expect(onSaved).not.toHaveBeenCalled()
    })
  })

  describe('Clause 4: non-reread failures (timeout, uncoded 409, validation 400, coded refusal outside the three) keep typed values and do not reread', () => {
    it('a timeout (REQUEST_TIMEOUT) shows common.requestTimedOut, keeps typed values, and does not reread', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        code: REQUEST_TIMEOUT_CODE,
        message: 'Request timed out after 12s. Check backend availability and token.',
      })

      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: 'TYPED-REF-TIMEOUT' } })
      fireEvent.change(inputs.pickupNotes, { target: { value: 'Custom pickup note during timeout' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      // Timeout message from common.requestTimedOut shows
      expect(
        screen.getByText('The server did not answer in time. Please try again in a moment.'),
      ).toBeInTheDocument()

      // fetchPartnerDelivery is NOT called
      expect(mockFetchPartnerDelivery).not.toHaveBeenCalled()

      // Typed values stay intact
      expect(inputs.orderRef.value).toBe('TYPED-REF-TIMEOUT')
      expect(inputs.pickupNotes.value).toBe('Custom pickup note during timeout')

      // Reloaded line does not show
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()
      expect(onSaved).not.toHaveBeenCalled()
    })

    it('an uncoded 409 error shows the error message, keeps typed values, and does not reread', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        message: 'Conflict: some other operation is in progress.',
      })

      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: 'TYPED-REF-UNCODED-409' } })
      fireEvent.change(inputs.dropoffNotes, { target: { value: 'Custom dropoff note for 409' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      // The server's uncoded message shows
      expect(
        screen.getByText('Conflict: some other operation is in progress.'),
      ).toBeInTheDocument()

      // fetchPartnerDelivery is NOT called
      expect(mockFetchPartnerDelivery).not.toHaveBeenCalled()

      // Typed values stay intact
      expect(inputs.orderRef.value).toBe('TYPED-REF-UNCODED-409')
      expect(inputs.dropoffNotes.value).toBe('Custom dropoff note for 409')

      // Reloaded line does not show
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()
      expect(onSaved).not.toHaveBeenCalled()
    })

    it('a validation 400 with a sentence shows the message, keeps typed values, and does not reread', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 400,
        message: 'pickupDeadlineAt must be a Date instance',
      })

      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: 'TYPED-REF-VAL-400' } })
      fireEvent.change(inputs.pickupNotes, { target: { value: 'Custom pickup note for 400' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      // Validation error message shows
      expect(screen.getByText('pickupDeadlineAt must be a Date instance')).toBeInTheDocument()

      // fetchPartnerDelivery is NOT called
      expect(mockFetchPartnerDelivery).not.toHaveBeenCalled()

      // Typed values stay intact
      expect(inputs.orderRef.value).toBe('TYPED-REF-VAL-400')
      expect(inputs.pickupNotes.value).toBe('Custom pickup note for 400')

      // Reloaded line does not show
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()
      expect(onSaved).not.toHaveBeenCalled()
    })

    it('a coded refusal not in the three (drift refusal) shows the message, keeps typed values, and does not reread', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 400,
        code: 'DELIVERY_DROPOFF_LOCATION_DRIFT',
        message: "Delivery dropoff location doesn't match quote location",
      })

      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: 'TYPED-REF-DRIFT' } })
      fireEvent.change(inputs.dropoffNotes, { target: { value: 'Custom dropoff note for drift' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      // Refusal message shows
      expect(
        screen.getByText("Delivery dropoff location doesn't match quote location"),
      ).toBeInTheDocument()

      // fetchPartnerDelivery is NOT called
      expect(mockFetchPartnerDelivery).not.toHaveBeenCalled()

      // Typed values stay intact
      expect(inputs.orderRef.value).toBe('TYPED-REF-DRIFT')
      expect(inputs.dropoffNotes.value).toBe('Custom dropoff note for drift')

      // Reloaded line does not show
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()
      expect(onSaved).not.toHaveBeenCalled()
    })

    it('a coded 409 refusal outside the three (LEG_LABELS_LOCKED) shows the message, keeps typed values, and does not reread', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'LEG_LABELS_LOCKED',
        message: 'This delivery is one leg of an order: its order reference and leg numbers cannot change.',
      })

      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: 'TYPED-REF-LOCKED' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      // Refusal message shows
      expect(
        screen.getByText(
          'This delivery is one leg of an order: its order reference and leg numbers cannot change.',
        ),
      ).toBeInTheDocument()

      // fetchPartnerDelivery is NOT called
      expect(mockFetchPartnerDelivery).not.toHaveBeenCalled()

      // Typed values stay intact
      expect(inputs.orderRef.value).toBe('TYPED-REF-LOCKED')

      // Reloaded line does not show
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()
      expect(onSaved).not.toHaveBeenCalled()
    })

    it('spec 0065 (AC-6): a 429 (TOO_MANY_REQUESTS) shows common.tooManyRequests, keeps typed values, and does not reread', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 429,
        code: TOO_MANY_REQUESTS_CODE,
        message: 'ThrottlerException: Too Many Requests',
      })

      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: 'TYPED-REF-429' } })
      fireEvent.change(inputs.pickupNotes, { target: { value: 'Keep my pickup note' } })
      fireEvent.change(inputs.dropoffNotes, { target: { value: 'Keep my dropoff note' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      expect(
        screen.getByText('Too many requests. Wait a minute and try again.'),
      ).toBeInTheDocument()
      expect(screen.queryByText(/ThrottlerException/)).not.toBeInTheDocument()
      expect(screen.queryByText('Update failed.')).not.toBeInTheDocument()

      // Does not reread the order and keeps what the restaurant typed.
      expect(mockFetchPartnerDelivery).not.toHaveBeenCalled()
      expect(inputs.orderRef.value).toBe('TYPED-REF-429')
      expect(inputs.pickupNotes.value).toBe('Keep my pickup note')
      expect(inputs.dropoffNotes.value).toBe('Keep my dropoff note')
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()
      expect(onSaved).not.toHaveBeenCalled()
    })
  })

  describe('Clause 5: Save button disabled while reread is pending after refusal', () => {
    it('Save button is disabled while fetchPartnerDelivery is pending after refusal, and re-enabled after it resolves', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_CHANGED',
        message: 'This order just changed. Look again before you save.',
      })

      // A deferred promise so we can control when fetchPartnerDelivery finishes
      let resolveReread!: (value: PartnerDeliveryDto) => void
      const rereadPromise = new Promise<PartnerDeliveryDto>((resolve) => {
        resolveReread = resolve
      })
      mockFetchPartnerDelivery.mockReturnValueOnce(rereadPromise)

      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      const saveButton = screen.getByRole('button', { name: 'Save changes' })
      expect(saveButton).toBeEnabled()

      fireEvent.click(saveButton)

      // Wait until fetchPartnerDelivery has been triggered
      await waitFor(() => {
        expect(mockFetchPartnerDelivery).toHaveBeenCalledWith('del-old-1')
      })

      // While fetchPartnerDelivery is pending, Save button must be disabled
      expect(saveButton).toHaveAttribute('aria-disabled', 'true')
      expect(saveButton).not.toBeDisabled()

      // Settle the reread promise (resolve)
      resolveReread(reloadedDelivery)

      // Once reread settles, Save button is enabled again
      await waitFor(() => {
        expect(saveButton).toHaveAttribute('aria-disabled', 'false')
      })

      // Reloaded line shows
      expect(screen.getByText('The boxes now show the order as it is.')).toBeInTheDocument()
    })

    it('Save button is disabled while fetchPartnerDelivery is pending after refusal, and re-enabled after it rejects', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_POINT_HELD',
        message: "A rider is already on this order, so its drop off point can't move. Message dispatch to change it.",
      })

      // A deferred promise for fetchPartnerDelivery that will reject
      let rejectReread!: (err: any) => void
      const rereadPromise = new Promise<PartnerDeliveryDto>((_resolve, reject) => {
        rejectReread = reject
      })
      mockFetchPartnerDelivery.mockReturnValueOnce(rereadPromise)

      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      const saveButton = screen.getByRole('button', { name: 'Save changes' })
      expect(saveButton).toBeEnabled()

      fireEvent.click(saveButton)

      // Wait until fetchPartnerDelivery has been triggered
      await waitFor(() => {
        expect(mockFetchPartnerDelivery).toHaveBeenCalledWith('del-old-1')
      })

      // While fetchPartnerDelivery is pending, Save button must be disabled
      expect(saveButton).toHaveAttribute('aria-disabled', 'true')
      expect(saveButton).not.toBeDisabled()

      // Settle the reread promise (reject)
      rejectReread(new Error('Network error during reread'))

      // Once reread settles (rejected), Save button is enabled again
      await waitFor(() => {
        expect(saveButton).toHaveAttribute('aria-disabled', 'false')
      })

      // Refusal stays shown, but reloaded line does not show
      expect(
        screen.getByText(
          "A rider is already on this order, so its drop off point can't move. Message dispatch to change it.",
        ),
      ).toBeInTheDocument()
      expect(screen.queryByText('The boxes now show the order as it is.')).not.toBeInTheDocument()
    })
  })

  // Row 392: the keyboard stays on Save. jsdom is made to drop a disabled button's focus, as Chrome does.
  describe('the focus after a refused Save', () => {
    let stopChromeFocus: () => void
    beforeEach(() => {
      stopChromeFocus = dropFocusWhenDisabled()
    })
    afterEach(() => stopChromeFocus())

    it.each([
      ['with no reread', 'SOMETHING_ELSE', 0],
      ['with the order read again', 'PARTNER_EDIT_CHANGED', 1],
    ])('stays on Save %s, and a second press meanwhile sends nothing', async (_name, code, rereads) => {
      let refuse!: (reason: unknown) => void
      mockUpdateDelivery.mockReturnValue(new Promise((_resolve, reject) => (refuse = reject)))
      let answerReread!: (value: PartnerDeliveryDto) => void
      mockFetchPartnerDelivery.mockReturnValue(new Promise<PartnerDeliveryDto>((resolve) => (answerReread = resolve)))
      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)
      const save = screen.getByRole('button', { name: 'Save changes' })
      save.focus()

      await act(async () => {
        fireEvent.click(save)
      })

      // While it saves.
      expect(save).toHaveAttribute('aria-disabled', 'true')
      expect(save).not.toBeDisabled()
      expect(save).toHaveFocus()
      fireEvent.click(save)
      expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)

      await act(async () => refuse({ statusCode: 409, code, message: 'No.' }))

      if (rereads) {
        // While it reads the order again.
        expect(save).toHaveAttribute('aria-disabled', 'true')
        expect(save).toHaveFocus()
        fireEvent.click(save)
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
        await act(async () => answerReread(reloadedDelivery))
      }

      await waitFor(() => expect(save).toHaveAttribute('aria-disabled', 'false'))
      expect(mockFetchPartnerDelivery).toHaveBeenCalledTimes(rereads)
      expect(save).toHaveFocus()
    })
  })

  // Row 401 (R2-6): an order that has ended takes no more changes.
  describe('an order that has ended', () => {
    const asked = () => document.querySelector('#edit-dropoff-ready')
    const onlyClose = () => {
      expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
      // The dialog's own corner cross is also called Close: the button with words is the one meant.
      expect(screen.getAllByRole('button', { name: 'Close' }).some((b) => b.textContent === 'Close')).toBe(true)
    }
    const show = (status: string) =>
      render(<EditDeliveryDialog delivery={mockDelivery({ status })} onClose={onClose} onSaved={onSaved} />)

    it('delivered: no asked time box, no Save, a button that says Close and closes', () => {
      show('DROPPED_OFF')

      expect(asked()).toBeNull()
      onlyClose()
      fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).find((b) => b.textContent === 'Close')!)
      expect(onClose).toHaveBeenCalled()
    })

    it.each(['CANCELED', 'FAILED'])('%s with an asked time: the box stays, no Save, Close', (status) => {
      show(status)

      expect(asked()).not.toBeNull()
      onlyClose()
    })

    it('running: the box, Save and Cancel', () => {
      show('ACCEPTED')

      expect(asked()).not.toBeNull()
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    })

    it.each([
      ['DROPPED_OFF', false],
      ['ACCEPTED', true],
    ])('a refused Save that reads the order again as %s: Save there is %s', async (status, open) => {
      mockUpdateDelivery.mockRejectedValue({ statusCode: 409, code: 'PARTNER_EDIT_CHANGED', message: 'No.' })
      mockFetchPartnerDelivery.mockResolvedValue(mockDelivery({ status }))
      show('ACCEPTED')

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await screen.findByText('The boxes now show the order as it is.')
      expect(screen.queryByRole('button', { name: 'Save changes' }) !== null).toBe(open)
      expect(asked() !== null).toBe(open)
      if (!open) onlyClose()
    })
  })

  // Row 401 (R2-7): the restaurant's own reference has a limit.
  describe('the reference box', () => {
    it('stops at 100 characters', () => {
      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      expect(document.querySelector('#edit-order-ref')).toHaveAttribute('maxlength', '100')
    })

    it('does not send a longer stored reference the restaurant left alone', async () => {
      mockUpdateDelivery.mockResolvedValue({ id: 'del-1' })
      render(
        <EditDeliveryDialog
          delivery={mockDelivery({ orderReference: 'R'.repeat(130) })}
          onClose={onClose}
          onSaved={onSaved}
        />,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(1))
      expect(JSON.stringify(mockUpdateDelivery.mock.calls[0])).not.toContain('RRRR')
    })
  })

  describe('Dialog controls and validation', () => {
    it('clicking Cancel calls onClose without saving', () => {
      render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

      expect(onClose).toHaveBeenCalledTimes(1)
      expect(mockUpdateDelivery).not.toHaveBeenCalled()
      expect(onSaved).not.toHaveBeenCalled()
    })

    it('Requirement e: an order whose dropoff has no latitude/longitude can be saved (the mutation is called; no error shown)', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-no-coords', status: 'ACCEPTED' })

      const deliveryWithoutCoords: PartnerDeliveryDto = {
        ...initialDelivery,
        id: 'del-no-coords',
        dropoff: mockDropoff({
          dropoffNotes: 'Notes',
          latitude: null,
          longitude: null,
        }),
      }

      render(
        <EditDeliveryDialog delivery={deliveryWithoutCoords} onClose={onClose} onSaved={onSaved} />,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      // The mutation is called, no coordinates error shown, save succeeds
      expect(screen.queryByText(/Dropoff coordinates are missing/)).not.toBeInTheDocument()
      expect(mockUpdateDelivery).toHaveBeenCalledWith(
        expect.objectContaining({
          deliveryId: 'del-no-coords',
        }),
      )
      expect('dropoffLatitude' in mockUpdateDelivery.mock.calls[0][0]).toBe(false)
      expect('dropoffLongitude' in mockUpdateDelivery.mock.calls[0][0]).toBe(false)
      expect(onSaved).toHaveBeenCalledTimes(1)
    })
  })
})

describe('Row 168: toDatetimeLocal', () => {
  const originalTz = process.env.TZ

  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ
    else process.env.TZ = originalTz
  })

  it('returns empty string for null, undefined, or empty string', () => {
    expect(toDatetimeLocal(null)).toBe('')
    expect(toDatetimeLocal(undefined)).toBe('')
    expect(toDatetimeLocal('')).toBe('')
  })

  it('returns empty string for invalid date text', () => {
    expect(toDatetimeLocal('invalid-date')).toBe('')
    expect(toDatetimeLocal('not a date string')).toBe('')
  })

  it('Clause 3: converts UTC ISO timestamp to browser local wall time (Europe/Athens: 19:15:47Z -> 21:15)', () => {
    process.env.TZ = 'Europe/Athens'
    // Stored UTC time 19:15:47 becomes local wall time 21:15 in Athens (UTC+2 in winter)
    expect(toDatetimeLocal('2026-11-25T19:15:47Z')).toBe('2026-11-25T21:15')
    expect(toDatetimeLocal('2026-11-25T19:15:47.000Z')).toBe('2026-11-25T21:15')
  })

  it('Clause 3: pads single-digit day, hour, and minute with leading zeros in local wall time', () => {
    // In Athens (UTC+2 in November): 06:07 UTC is 08:07 local wall time; day 04, hour 08, min 07 are padded
    expect(toDatetimeLocal('2026-11-04T06:07:08.000Z')).toBe('2026-11-04T08:07')
  })

  it('Clause 3: proves it uses local wall time and not slicing UTC text (shows 21:15, not 19:15)', () => {
    const iso = '2026-11-25T19:15:47Z'
    // The old bug did iso.slice(0, 16), which returned '2026-11-25T19:15'.
    // In Athens, local wall time is 21:15.
    expect(toDatetimeLocal(iso)).toBe('2026-11-25T21:15')
    expect(toDatetimeLocal(iso)).not.toBe(iso.slice(0, 16))
  })
})

describe('Row 168: timeToSend', () => {
  const originalTz = process.env.TZ

  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ
    else process.env.TZ = originalTz
  })

  describe('untouched box (box matches toDatetimeLocal(stored))', () => {
    it('Clause 1: answers undefined for an untouched box, leaving field out so server keeps stored time', () => {
      process.env.TZ = 'Europe/Athens'
      const storedWithSeconds = '2026-11-25T19:15:47.000Z'
      const box = toDatetimeLocal(storedWithSeconds) // '2026-11-25T21:15'
      expect(timeToSend(box, storedWithSeconds)).toBeUndefined()
      expect(timeToSend(box, storedWithSeconds)).not.toBeNull()
      expect(timeToSend(box, storedWithSeconds)).not.toBe(storedWithSeconds)

      const storedWithMs = '2026-11-25T19:15:47.123Z'
      expect(timeToSend(toDatetimeLocal(storedWithMs), storedWithMs)).toBeUndefined()
    })

    it('Clause 1: answers undefined when stored time is null or undefined (empty stays undefined)', () => {
      expect(timeToSend('', null)).toBeUndefined()
      expect(timeToSend('', undefined)).toBeUndefined()
      expect(timeToSend('', null)).not.toBeNull()
    })
  })

  describe('changed box (box does not match toDatetimeLocal(stored))', () => {
    it('Clause 2: sends local datetime converted to UTC ISO string (new Date(value).toISOString())', () => {
      process.env.TZ = 'Europe/Athens'
      const stored = '2026-11-25T19:15:47.000Z'
      const typedLocalTime = '2026-11-25T23:30'

      const result = timeToSend(typedLocalTime, stored)
      expect(result).toBe(new Date('2026-11-25T23:30').toISOString())
      // In Athens (UTC+2), 23:30 is 21:30 UTC
      expect(result).toBe('2026-11-25T21:30:00.000Z')
    })

    it('Clause 2: sends null when box is cleared to empty string (it had a time, now empty)', () => {
      const stored = '2026-11-25T19:15:47.000Z'
      expect(timeToSend('', stored)).toBeNull()
    })
  })
})

describe('Row 168: EditDeliveryDialog - keeping order times as they are', () => {
  const onClose = jest.fn()
  const onSaved = jest.fn()

  beforeEach(() => {
    jest.resetAllMocks()
    process.env.TZ = 'Europe/Athens'
  })

  function getInputs() {
    return {
      orderRef: document.querySelector('#edit-order-ref') as HTMLInputElement,
      pickupNotes: document.querySelector('#edit-pickup-notes') as HTMLTextAreaElement,
      pickupDeadline: document.querySelector('#edit-pickup-deadline') as HTMLInputElement,
      dropoffNotes: document.querySelector('#edit-dropoff-notes') as HTMLTextAreaElement,
      dropoffReady: document.querySelector('#edit-dropoff-ready') as HTMLInputElement,
      dropoffDeadline: document.querySelector('#edit-dropoff-deadline') as HTMLInputElement,
    }
  }

  describe('Clause 1: Untouched times are left out (undefined), empty stays undefined, and pickupReadyAt is never sent', () => {
    it('leaves out pickupDeadlineAt, dropoffReadyAt, and dropoffDeadlineAt when untouched, and never sends pickupReadyAt', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-168-1', status: 'ACCEPTED' })

      const delivery = mockDelivery({
        id: 'del-168-1',
        pickupReadyAt: '2026-11-25T17:00:15.123Z',
        pickupDeadlineAt: '2026-11-25T19:15:47.000Z',
        dropoffReadyAt: '2026-11-25T18:30:22.456Z',
        dropoffDeadlineAt: '2026-11-25T20:45:59.999Z',
      })

      render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

      // Change only the notes, leaving all times untouched
      const inputs = getInputs()
      fireEvent.change(inputs.pickupNotes, { target: { value: 'Updated pickup note only' } })
      fireEvent.change(inputs.dropoffNotes, { target: { value: 'Updated dropoff note only' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      // Untouched times must be undefined (omitted in JSON), not stored text and not null
      expect(sentPayload.pickupDeadlineAt).toBeUndefined()
      expect(sentPayload.dropoffReadyAt).toBeUndefined()
      expect(sentPayload.dropoffDeadlineAt).toBeUndefined()
      expect(sentPayload.pickupDeadlineAt).not.toBe('2026-11-25T19:15:47.000Z')
      expect(sentPayload.pickupDeadlineAt).not.toBeNull()

      // pickupReadyAt is never sent in the update payload
      expect('pickupReadyAt' in sentPayload).toBe(false)
      expect(sentPayload.pickupReadyAt).toBeUndefined()

      expect(sentPayload.pickupNotes).toBe('Updated pickup note only')
      expect(sentPayload.dropoffNotes).toBe('Updated dropoff note only')
      expect(onSaved).toHaveBeenCalledTimes(1)
    })

    it('leaves out empty stored times (answers undefined, not null) and does not invent a "now plus one hour" deadline', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-168-null', status: 'ACCEPTED' })

      const delivery = mockDelivery({
        id: 'del-168-null',
        pickupReadyAt: null,
        pickupDeadlineAt: null,
        dropoffReadyAt: null,
        dropoffDeadlineAt: null,
      })

      render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      // Spec 0096 (AC-23): an order with no such time has no box for it, so none can be added here.
      expect(inputs.pickupDeadline).toBeNull()
      expect(inputs.dropoffReady).toBeNull()
      expect(inputs.dropoffDeadline).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      expect('pickupReadyAt' in sentPayload).toBe(false)
      expect(sentPayload.pickupReadyAt).toBeUndefined()
      expect(sentPayload.pickupDeadlineAt).toBeUndefined()
      expect(sentPayload.dropoffReadyAt).toBeUndefined()
      expect(sentPayload.dropoffDeadlineAt).toBeUndefined()
      expect(sentPayload.pickupDeadlineAt).not.toBeNull()
      expect(onSaved).toHaveBeenCalledTimes(1)
    })
  })

  describe('Clause 2: A changed box sends that local time, and a cleared box sends null', () => {
    it('typing a new value into time boxes sends new Date(value).toISOString() and never sends pickupReadyAt', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-168-2', status: 'ACCEPTED' })

      const delivery = mockDelivery({
        id: 'del-168-2',
        pickupReadyAt: '2026-11-25T17:00:00.000Z',
        pickupDeadlineAt: '2026-11-25T19:00:00.000Z',
        dropoffReadyAt: '2026-11-25T18:00:00.000Z',
        dropoffDeadlineAt: '2026-11-25T20:00:00.000Z',
      })

      render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      // User types new local times (Athens time)
      fireEvent.change(inputs.pickupDeadline, { target: { value: '2026-11-25T22:30' } })
      fireEvent.change(inputs.dropoffReady, { target: { value: '2026-11-25T21:45' } })
      fireEvent.change(inputs.dropoffDeadline, { target: { value: '2026-11-25T23:15' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      expect(sentPayload.pickupDeadlineAt).toBe(new Date('2026-11-25T22:30').toISOString())
      expect(sentPayload.dropoffReadyAt).toBe(new Date('2026-11-25T21:45').toISOString())
      expect(sentPayload.dropoffDeadlineAt).toBe(new Date('2026-11-25T23:15').toISOString())
      // pickupReadyAt is never sent
      expect('pickupReadyAt' in sentPayload).toBe(false)
      expect(sentPayload.pickupReadyAt).toBeUndefined()
    })

    it('clearing a time box that had a time sends null', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-168-clear', status: 'ACCEPTED' })

      const delivery = mockDelivery({
        id: 'del-168-clear',
        pickupDeadlineAt: '2026-11-25T19:00:00.000Z',
        dropoffReadyAt: '2026-11-25T18:00:00.000Z',
        dropoffDeadlineAt: '2026-11-25T20:00:00.000Z',
      })

      render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.pickupDeadline, { target: { value: '' } })
      fireEvent.change(inputs.dropoffReady, { target: { value: '' } })
      fireEvent.change(inputs.dropoffDeadline, { target: { value: '' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      expect(sentPayload.pickupDeadlineAt).toBeNull()
      expect(sentPayload.dropoffReadyAt).toBeNull()
      expect(sentPayload.dropoffDeadlineAt).toBeNull()
      expect('pickupReadyAt' in sentPayload).toBe(false)
    })

    it('changing only one time box sends that local time while untouched boxes are left out (undefined)', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-168-mixed', status: 'ACCEPTED' })

      const delivery = mockDelivery({
        id: 'del-168-mixed',
        pickupDeadlineAt: '2026-11-25T19:15:47.000Z',
        dropoffReadyAt: '2026-11-25T18:30:00.123Z',
        dropoffDeadlineAt: '2026-11-25T20:45:00.999Z',
      })

      render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      // Only change dropoffDeadline
      fireEvent.change(inputs.dropoffDeadline, { target: { value: '2026-11-25T23:50' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      // Untouched boxes are undefined (left out)
      expect(sentPayload.pickupDeadlineAt).toBeUndefined()
      expect(sentPayload.dropoffReadyAt).toBeUndefined()
      expect('pickupReadyAt' in sentPayload).toBe(false)
      // Changed box sends new Date(value).toISOString()
      expect(sentPayload.dropoffDeadlineAt).toBe(new Date('2026-11-25T23:50').toISOString())
    })
  })

  describe('Clause 3: The boxes show the stored times in local time', () => {
    it('renders input values in local wall time to the minute (Europe/Athens: UTC+2 in winter)', () => {
      process.env.TZ = 'Europe/Athens'

      const delivery = mockDelivery({
        pickupDeadlineAt: '2026-11-25T19:15:47Z',
        dropoffReadyAt: '2026-11-25T18:30:00Z',
        dropoffDeadlineAt: '2026-11-25T20:45:10Z',
      })

      render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      // 19:15 UTC -> 21:15 Athens
      expect(inputs.pickupDeadline.value).toBe('2026-11-25T21:15')
      // 18:30 UTC -> 20:30 Athens
      expect(inputs.dropoffReady.value).toBe('2026-11-25T20:30')
      // 20:45 UTC -> 22:45 Athens
      expect(inputs.dropoffDeadline.value).toBe('2026-11-25T22:45')

      // Assert they are NOT the UTC sliced strings (which would be 19:15, 18:30, 20:45)
      expect(inputs.pickupDeadline.value).not.toBe('2026-11-25T19:15')
      expect(inputs.dropoffReady.value).not.toBe('2026-11-25T18:30')
      expect(inputs.dropoffDeadline.value).not.toBe('2026-11-25T20:45')
    })
  })

  describe('Clause 4: A test fails if an untouched time moves', () => {
    it('fails if an untouched time is resent instead of left out as undefined when editing non-time fields', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-168-immobile', status: 'ACCEPTED' })

      const storedPickupDeadline = '2026-11-25T19:15:47.654Z'
      const storedDropoffReady = '2026-11-25T18:30:22.321Z'
      const storedDropoffDeadline = '2026-11-25T20:45:10.111Z'
      const storedPickupReady = '2026-11-25T17:15:00.000Z'

      const delivery = mockDelivery({
        id: 'del-168-immobile',
        orderReference: 'ORD-ORIGINAL',
        pickupReadyAt: storedPickupReady,
        pickupDeadlineAt: storedPickupDeadline,
        dropoffReadyAt: storedDropoffReady,
        dropoffDeadlineAt: storedDropoffDeadline,
      })

      render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      // Restaurant only changes the order reference
      fireEvent.change(inputs.orderRef, { target: { value: 'ORD-EDITED-ONLY' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sent = mockUpdateDelivery.mock.calls[0][0]

      // Decision 168.2: untouched times are left out (undefined), not resent
      expect(sent.pickupDeadlineAt).toBeUndefined()
      expect(sent.dropoffReadyAt).toBeUndefined()
      expect(sent.dropoffDeadlineAt).toBeUndefined()
      expect('pickupReadyAt' in sent).toBe(false)

      // Specifically prove it was not sent as stored text, not null, not re-serialized
      expect(sent.pickupDeadlineAt).not.toBe(storedPickupDeadline)
      expect(sent.pickupDeadlineAt).not.toBeNull()
      expect(sent.pickupDeadlineAt).not.toBe('2026-11-25T19:15:00.000Z')
    })
  })
})

describe('Row 168 (Minor 1 & Decision 168.2): Half-typed time box and unfinished times handling', () => {
  const onClose = jest.fn()
  const onSaved = jest.fn()

  beforeEach(() => {
    jest.resetAllMocks()
    process.env.TZ = 'Europe/Athens'
  })

  // datetime-local input validity is read-only in jsdom; define property to simulate browser's badInput.
  function setBadInput(input: HTMLInputElement, badInput: boolean) {
    Object.defineProperty(input, 'validity', {
      get: () => ({ badInput }),
      configurable: true,
    })
  }

  function getInputs() {
    return {
      orderRef: document.querySelector('#edit-order-ref') as HTMLInputElement,
      pickupNotes: document.querySelector('#edit-pickup-notes') as HTMLTextAreaElement,
      pickupDeadline: document.querySelector('#edit-pickup-deadline') as HTMLInputElement,
      dropoffNotes: document.querySelector('#edit-dropoff-notes') as HTMLTextAreaElement,
      dropoffReady: document.querySelector('#edit-dropoff-ready') as HTMLInputElement,
      dropoffDeadline: document.querySelector('#edit-dropoff-deadline') as HTMLInputElement,
    }
  }

  it('a half typed box refuses save with orders.editTimeUnfinished in English and sends nothing', async () => {
    const delivery = mockDelivery({
      id: 'del-bad-input-en',
      pickupDeadlineAt: '2026-11-25T19:00:00.000Z',
    })

    render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

    const inputs = getInputs()
    // Simulate typing a half-typed date into pickupDeadline (browser sets validity.badInput = true and value = '')
    setBadInput(inputs.pickupDeadline, true)
    fireEvent.change(inputs.pickupDeadline, { target: { value: '' } })

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    // Refusal sentence displayed in English
    expect(screen.getByText('A time is not finished. Complete it or clear it.')).toBeInTheDocument()
    // Nothing sent to the backend
    expect(mockUpdateDelivery).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('a half typed box refuses save with orders.editTimeUnfinished in Greek and sends nothing', async () => {
    const delivery = mockDelivery({
      id: 'del-bad-input-el',
      dropoffReadyAt: '2026-11-25T18:00:00.000Z',
    })

    const elI18n = createI18n('el')
    render(
      <I18nextProvider i18n={elI18n}>
        <EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />
      </I18nextProvider>,
    )

    const inputs = getInputs()
    setBadInput(inputs.dropoffReady, true)
    fireEvent.change(inputs.dropoffReady, { target: { value: '' } })

    fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

    // Refusal sentence displayed in Greek
    expect(screen.getByText('Μια ώρα δεν είναι πλήρης. Συμπληρώστε τη ή σβήστε τη.')).toBeInTheDocument()
    // Nothing sent to the backend
    expect(mockUpdateDelivery).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('refuses save when dropoffDeadline is half typed', async () => {
    const delivery = mockDelivery({
      id: 'del-bad-input-dropoff-dl',
      dropoffDeadlineAt: '2026-11-25T20:00:00.000Z',
    })

    render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

    const inputs = getInputs()
    setBadInput(inputs.dropoffDeadline, true)
    fireEvent.change(inputs.dropoffDeadline, { target: { value: '' } })

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(screen.getByText('A time is not finished. Complete it or clear it.')).toBeInTheDocument()
    expect(mockUpdateDelivery).not.toHaveBeenCalled()
  })

  it('finishing a half typed box with a valid date clears unfinished error and allows save', async () => {
    mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-finish-ok', status: 'ACCEPTED' })

    const delivery = mockDelivery({
      id: 'del-finish-ok',
      pickupDeadlineAt: '2026-11-25T19:00:00.000Z',
    })

    render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

    const inputs = getInputs()
    // Step 1: User enters half-typed input -> Save fails
    setBadInput(inputs.pickupDeadline, true)
    fireEvent.change(inputs.pickupDeadline, { target: { value: '' } })

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByText('A time is not finished. Complete it or clear it.')).toBeInTheDocument()
    expect(mockUpdateDelivery).not.toHaveBeenCalled()

    // Step 2: User completes typing the full date -> validity.badInput becomes false
    setBadInput(inputs.pickupDeadline, false)
    fireEvent.change(inputs.pickupDeadline, { target: { value: '2026-11-25T23:30' } })

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
    })

    const sentPayload = mockUpdateDelivery.mock.calls[0][0]
    expect(sentPayload.pickupDeadlineAt).toBe(new Date('2026-11-25T23:30').toISOString())
    expect(screen.queryByText('A time is not finished. Complete it or clear it.')).not.toBeInTheDocument()
    expect(onSaved).toHaveBeenCalledTimes(1)
  })

  it('clearing a half typed box clears unfinished error and allows save (sending null for a previously set time)', async () => {
    mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-clear-ok', status: 'ACCEPTED' })

    const delivery = mockDelivery({
      id: 'del-clear-ok',
      pickupDeadlineAt: '2026-11-25T19:00:00.000Z',
    })

    render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

    const inputs = getInputs()
    // Step 1: User backspaces partially -> half typed
    setBadInput(inputs.pickupDeadline, true)
    fireEvent.change(inputs.pickupDeadline, { target: { value: '' } })

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.getByText('A time is not finished. Complete it or clear it.')).toBeInTheDocument()
    expect(mockUpdateDelivery).not.toHaveBeenCalled()

    // Step 2: User completely clears the input -> badInput is false, value is ''
    setBadInput(inputs.pickupDeadline, false)
    // Reset React's internal value tracker so fireEvent.change triggers onChange when value is empty string again
    if ((inputs.pickupDeadline as any)._valueTracker) {
      ;(inputs.pickupDeadline as any)._valueTracker.setValue('half-typed')
    }
    fireEvent.change(inputs.pickupDeadline, { target: { value: '' } })

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
    })

    const sentPayload = mockUpdateDelivery.mock.calls[0][0]
    // A cleared box sends null
    expect(sentPayload.pickupDeadlineAt).toBeNull()
    expect(screen.queryByText('A time is not finished. Complete it or clear it.')).not.toBeInTheDocument()
    expect(onSaved).toHaveBeenCalledTimes(1)
  })

  it('a reload after a refusal (row 165) forgets the unfinished mark', async () => {
    // First save fails on server with 409 PARTNER_EDIT_CHANGED
    mockUpdateDelivery.mockRejectedValueOnce({
      statusCode: 409,
      code: 'PARTNER_EDIT_CHANGED',
      message: 'This order just changed. Look again before you save.',
    })

    let resolveReload: (d: any) => void
    mockFetchPartnerDelivery.mockImplementationOnce(
      () => new Promise((resolve) => { resolveReload = resolve }),
    )

    const initialDelivery = mockDelivery({
      id: 'del-reload-unfinished',
      orderReference: 'ORD-INIT',
      pickupDeadlineAt: '2026-11-25T19:00:00.000Z',
    })

    const reloadedDelivery = mockDelivery({
      id: 'del-reload-unfinished',
      orderReference: 'ORD-RELOADED',
      pickupDeadlineAt: '2026-11-25T20:00:00.000Z',
    })

    render(<EditDeliveryDialog delivery={initialDelivery} onClose={onClose} onSaved={onSaved} />)

    const inputs = getInputs()
    // First click -> server refusal triggered, fetchPartnerDelivery in flight
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mockFetchPartnerDelivery).toHaveBeenCalledWith('del-reload-unfinished')
    })

    // While rereading / after refusal, user had typed half-typed input into pickupDeadline
    setBadInput(inputs.pickupDeadline, true)
    fireEvent.change(inputs.pickupDeadline, { target: { value: '' } })

    // Reload resolves: fillFrom is called with reloaded delivery and resets unfinishedTimes
    resolveReload!(reloadedDelivery)

    await waitFor(() => {
      expect(screen.getByText('The boxes now show the order as it is.')).toBeInTheDocument()
    })

    // Refilled box shows reloaded time
    expect(inputs.pickupDeadline.value).toBe('2026-11-25T22:00')

    // Second save succeeds because reload forgot the unfinished mark
    mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-reload-unfinished', status: 'ACCEPTED' })

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      expect(mockUpdateDelivery).toHaveBeenCalledTimes(2)
    })

    expect(screen.queryByText('A time is not finished. Complete it or clear it.')).not.toBeInTheDocument()
    expect(onSaved).toHaveBeenCalledTimes(1)
  })
})

describe('Row 178: textToSend', () => {
  it('Requirement f: answers undefined for an untouched box matching stored value', () => {
    expect(textToSend('ORD-123', 'ORD-123')).toBeUndefined()
    expect(textToSend('Gate code 1234', 'Gate code 1234')).toBeUndefined()
    expect(textToSend('', '')).toBeUndefined()
  })

  it('Requirement f: answers undefined when stored value is null and box is left empty (null stored with "")', () => {
    // Stored null displays as '' in the text box. If left empty, it is untouched -> undefined.
    // Proves (stored ?? '') is used: '' === (null ?? '') is true, returning undefined.
    expect(textToSend('', null)).toBeUndefined()
    expect(textToSend('', null)).not.toBe('')
  })

  it('Requirement f: answers undefined when stored value is undefined and box is left empty (undefined stored with "")', () => {
    expect(textToSend('', undefined)).toBeUndefined()
  })

  it('Requirement f: answers typed string when box value is changed from stored value', () => {
    expect(textToSend('NEW-REF', 'OLD-REF')).toBe('NEW-REF')
    expect(textToSend('New note', 'Old note')).toBe('New note')
    expect(textToSend('New note', null)).toBe('New note')
    expect(textToSend('New note', undefined)).toBe('New note')
  })

  it('Requirement f: answers empty string "" when box is emptied from text that was stored', () => {
    expect(textToSend('', 'OLD-REF')).toBe('')
    expect(textToSend('', 'Previous instructions')).toBe('')
  })
})

describe('Row 178: EditDeliveryDialog - sending only changed fields and keeping stored values (Done when 1, 2, 3)', () => {
  const onClose = jest.fn()
  const onSaved = jest.fn()

  beforeEach(() => {
    jest.resetAllMocks()
    process.env.TZ = 'Europe/Athens'
  })

  function getInputs() {
    return {
      orderRef: document.querySelector('#edit-order-ref') as HTMLInputElement,
      pickupNotes: document.querySelector('#edit-pickup-notes') as HTMLTextAreaElement,
      pickupDeadline: document.querySelector('#edit-pickup-deadline') as HTMLInputElement,
      dropoffNotes: document.querySelector('#edit-dropoff-notes') as HTMLTextAreaElement,
      dropoffReady: document.querySelector('#edit-dropoff-ready') as HTMLInputElement,
      dropoffDeadline: document.querySelector('#edit-dropoff-deadline') as HTMLInputElement,
    }
  }

  describe('Done when 1 & Requirement b: opening and saving with nothing touched', () => {
    it('Requirement b: opening and saving with nothing touched sends no orderReference, pickupNotes, dropoffNotes, point or verification', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-untouched-178', status: 'ACCEPTED' })

      const delivery = mockDelivery({
        id: 'del-untouched-178',
        orderReference: 'ORD-INITIAL-REF',
        pickupReadyAt: '2026-11-25T10:00:00.000Z',
        pickupDeadlineAt: '2026-11-25T11:00:00.000Z',
        dropoffReadyAt: '2026-11-25T10:30:00.000Z',
        dropoffDeadlineAt: '2026-11-25T11:30:00.000Z',
        pickup: mockPickup({
          pickupNotes: 'Initial pickup notes',
        }),
        dropoff: mockDropoff({
          dropoffNotes: 'Initial dropoff notes',
          latitude: 39.361,
          longitude: 22.941,
        }),
      })

      render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

      // Click Save changes immediately without touching any box
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]

      // deliveryId is always sent to identify the delivery
      expect(sentPayload.deliveryId).toBe('del-untouched-178')

      // All three text fields are left out as undefined
      expect(sentPayload.orderReference).toBeUndefined()
      expect(sentPayload.pickupNotes).toBeUndefined()
      expect(sentPayload.dropoffNotes).toBeUndefined()

      // Done when 3: A test fails if an untouched field is sent again
      expect(sentPayload.orderReference).not.toBe('ORD-INITIAL-REF')
      expect(sentPayload.pickupNotes).not.toBe('Initial pickup notes')
      expect(sentPayload.dropoffNotes).not.toBe('Initial dropoff notes')

      // Untouched times are left out as undefined (Row 168)
      expect(sentPayload.pickupDeadlineAt).toBeUndefined()
      expect(sentPayload.dropoffReadyAt).toBeUndefined()
      expect(sentPayload.dropoffDeadlineAt).toBeUndefined()

      // Dropoff point is NEVER sent (Row 178)
      expect('dropoffLatitude' in sentPayload).toBe(false)
      expect('dropoffLongitude' in sentPayload).toBe(false)

      // Verification rules and tip are NEVER sent (Row 169 & 178)
      expect('pickupVerification' in sentPayload).toBe(false)
      expect('dropoffVerification' in sentPayload).toBe(false)
      expect('tipByCustomer' in sentPayload).toBe(false)
      expect('pickupReadyAt' in sentPayload).toBe(false)

      expect(onSaved).toHaveBeenCalledTimes(1)
    })
  })

  describe('Done when 1 & Requirement c: changing only one box in turn, emptying boxes, and stored null', () => {
    const baseDelivery = mockDelivery({
      id: 'del-c-178',
      orderReference: 'ORD-BASE',
      pickupDeadlineAt: '2026-11-25T11:00:00.000Z',
      dropoffReadyAt: '2026-11-25T10:30:00.000Z',
      dropoffDeadlineAt: '2026-11-25T11:30:00.000Z',
      pickup: mockPickup({
        pickupNotes: 'Base pickup notes',
      }),
      dropoff: mockDropoff({
        dropoffNotes: 'Base dropoff notes',
        latitude: 39.36,
        longitude: 22.94,
      }),
    })

    it('Requirement c: changing only orderReference sends that one field with typed value and leaves other two out', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-c-178', status: 'ACCEPTED' })

      render(<EditDeliveryDialog delivery={baseDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: 'ORD-NEW-REFERENCE' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      expect(sentPayload.orderReference).toBe('ORD-NEW-REFERENCE')
      expect(sentPayload.pickupNotes).toBeUndefined()
      expect(sentPayload.dropoffNotes).toBeUndefined()
      expect(sentPayload.pickupDeadlineAt).toBeUndefined()
      expect(sentPayload.dropoffReadyAt).toBeUndefined()
      expect(sentPayload.dropoffDeadlineAt).toBeUndefined()
      expect('dropoffLatitude' in sentPayload).toBe(false)
      expect('dropoffLongitude' in sentPayload).toBe(false)
    })

    it('Requirement c: changing only pickupNotes sends that one field with typed value and leaves other two out', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-c-178', status: 'ACCEPTED' })

      render(<EditDeliveryDialog delivery={baseDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.pickupNotes, { target: { value: 'Changed pickup notes for courier' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      expect(sentPayload.pickupNotes).toBe('Changed pickup notes for courier')
      expect(sentPayload.orderReference).toBeUndefined()
      expect(sentPayload.dropoffNotes).toBeUndefined()
      expect(sentPayload.pickupDeadlineAt).toBeUndefined()
      expect(sentPayload.dropoffReadyAt).toBeUndefined()
      expect(sentPayload.dropoffDeadlineAt).toBeUndefined()
    })

    it('Requirement c: changing only dropoffNotes sends that one field with typed value and leaves other two out', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-c-178', status: 'ACCEPTED' })

      render(<EditDeliveryDialog delivery={baseDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.dropoffNotes, { target: { value: 'Floor 4, leave by door' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      expect(sentPayload.dropoffNotes).toBe('Floor 4, leave by door')
      expect(sentPayload.orderReference).toBeUndefined()
      expect(sentPayload.pickupNotes).toBeUndefined()
      expect(sentPayload.pickupDeadlineAt).toBeUndefined()
      expect(sentPayload.dropoffReadyAt).toBeUndefined()
      expect(sentPayload.dropoffDeadlineAt).toBeUndefined()
    })

    it('Requirement c: emptying orderReference that held text sends empty string ""', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-c-178', status: 'ACCEPTED' })

      render(<EditDeliveryDialog delivery={baseDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.orderRef, { target: { value: '' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      expect(sentPayload.orderReference).toBe('')
      expect(sentPayload.pickupNotes).toBeUndefined()
      expect(sentPayload.dropoffNotes).toBeUndefined()
    })

    it('Requirement c: emptying pickupNotes that held text sends empty string ""', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-c-178', status: 'ACCEPTED' })

      render(<EditDeliveryDialog delivery={baseDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.pickupNotes, { target: { value: '' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      expect(sentPayload.pickupNotes).toBe('')
      expect(sentPayload.orderReference).toBeUndefined()
      expect(sentPayload.dropoffNotes).toBeUndefined()
    })

    it('Requirement c: emptying dropoffNotes that held text sends empty string ""', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-c-178', status: 'ACCEPTED' })

      render(<EditDeliveryDialog delivery={baseDelivery} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      fireEvent.change(inputs.dropoffNotes, { target: { value: '' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      expect(sentPayload.dropoffNotes).toBe('')
      expect(sentPayload.orderReference).toBeUndefined()
      expect(sentPayload.pickupNotes).toBeUndefined()
    })

    it('Requirement c: a stored null with the box left empty sends nothing (undefined for all three)', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-null-text', status: 'ACCEPTED' })

      const deliveryWithNulls = mockDelivery({
        id: 'del-null-text',
        orderReference: null as any,
        pickup: mockPickup({ pickupNotes: null as any }),
        dropoff: mockDropoff({ dropoffNotes: null as any }),
      })

      render(<EditDeliveryDialog delivery={deliveryWithNulls} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      // Boxes render as empty string ''
      expect(inputs.orderRef.value).toBe('')
      expect(inputs.pickupNotes.value).toBe('')
      expect(inputs.dropoffNotes.value).toBe('')

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]
      // Because (stored ?? '') is '' and box is '', box === (stored ?? '') is true -> undefined
      expect(sentPayload.orderReference).toBeUndefined()
      expect(sentPayload.pickupNotes).toBeUndefined()
      expect(sentPayload.dropoffNotes).toBeUndefined()
      // And specifically not empty strings or null
      expect(sentPayload.orderReference).not.toBe('')
      expect(sentPayload.pickupNotes).not.toBe('')
      expect(sentPayload.dropoffNotes).not.toBe('')
    })
  })

  describe('Done when 2 & Requirement d: values changed through API survive, and reread comparison', () => {
    it('Clause 2: order opened with reference "A" and notes; API changes them meanwhile; restaurant changes only one time box and saves; request carries the time and none of the three text fields and no point and no rule so server values survive', async () => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-api-survives', status: 'ACCEPTED' })

      const deliveryOpened = mockDelivery({
        id: 'del-api-survives',
        orderReference: 'ORD-REF-A',
        pickupDeadlineAt: '2026-11-25T11:00:00.000Z',
        dropoffReadyAt: '2026-11-25T10:30:00.000Z',
        dropoffDeadlineAt: '2026-11-25T11:30:00.000Z',
        pickup: mockPickup({
          pickupNotes: 'Pickup notes A',
        }),
        dropoff: mockDropoff({
          dropoffNotes: 'Dropoff notes A',
          latitude: 39.361,
          longitude: 22.941,
        }),
      })

      render(<EditDeliveryDialog delivery={deliveryOpened} onClose={onClose} onSaved={onSaved} />)

      const inputs = getInputs()
      // Restaurant only changes one time box: dropoffDeadline
      fireEvent.change(inputs.dropoffDeadline, { target: { value: '2026-11-25T23:45' } })

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(1)
      })

      const sentPayload = mockUpdateDelivery.mock.calls[0][0]

      // Request carries only the changed time
      expect(sentPayload.dropoffDeadlineAt).toBe(new Date('2026-11-25T23:45').toISOString())

      // And NONE of the three text fields (omitted so server's API-updated values survive)
      expect(sentPayload.orderReference).toBeUndefined()
      expect(sentPayload.pickupNotes).toBeUndefined()
      expect(sentPayload.dropoffNotes).toBeUndefined()

      // Untouched times are also omitted
      expect(sentPayload.pickupDeadlineAt).toBeUndefined()
      expect(sentPayload.dropoffReadyAt).toBeUndefined()

      // Drop off point and verification rules are never sent
      expect('dropoffLatitude' in sentPayload).toBe(false)
      expect('dropoffLongitude' in sentPayload).toBe(false)
      expect('pickupVerification' in sentPayload).toBe(false)
      expect('dropoffVerification' in sentPayload).toBe(false)
      expect('tipByCustomer' in sentPayload).toBe(false)
      expect('pickupReadyAt' in sentPayload).toBe(false)

      expect(onSaved).toHaveBeenCalledTimes(1)
    })

    it('Clause 2: after a row 165 refusal and reread (fillFrom), the comparison is against the reread order: a second save with boxes untouched sends none of the three', async () => {
      const initial = mockDelivery({
        id: 'del-reread-comp',
        orderReference: 'ORD-OLD',
        pickup: mockPickup({ pickupNotes: 'Old pickup note' }),
        dropoff: mockDropoff({ dropoffNotes: 'Old dropoff note' }),
      })

      const reloaded = mockDelivery({
        id: 'del-reread-comp',
        orderReference: 'ORD-REREAD-NEW',
        pickup: mockPickup({ pickupNotes: 'Reread pickup note' }),
        dropoff: mockDropoff({ dropoffNotes: 'Reread dropoff note' }),
      })

      // First save fails on server with 409 PARTNER_EDIT_CHANGED
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_CHANGED',
        message: 'This order just changed. Look again before you save.',
      })
      mockFetchPartnerDelivery.mockResolvedValueOnce(reloaded)

      render(<EditDeliveryDialog delivery={initial} onClose={onClose} onSaved={onSaved} />)

      // First click -> fails and triggers reread
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockFetchPartnerDelivery).toHaveBeenCalledWith('del-reread-comp')
      })

      // The boxes now show the reread order's values
      const inputs = getInputs()
      expect(inputs.orderRef.value).toBe('ORD-REREAD-NEW')
      expect(inputs.pickupNotes.value).toBe('Reread pickup note')
      expect(inputs.dropoffNotes.value).toBe('Reread dropoff note')

      // Second save succeeds
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-reread-comp', status: 'ACCEPTED' })

      // Second click without touching any box
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => {
        expect(mockUpdateDelivery).toHaveBeenCalledTimes(2)
      })

      const secondSavePayload = mockUpdateDelivery.mock.calls[1][0]

      // The comparison is against `current` (the reread order), NOT `initial`:
      // Because boxes match `current`, all three text fields are undefined!
      expect(secondSavePayload.orderReference).toBeUndefined()
      expect(secondSavePayload.pickupNotes).toBeUndefined()
      expect(secondSavePayload.dropoffNotes).toBeUndefined()

      // Proves it did not send the reread strings as changes
      expect(secondSavePayload.orderReference).not.toBe('ORD-REREAD-NEW')
      expect(secondSavePayload.pickupNotes).not.toBe('Reread pickup note')
      expect(secondSavePayload.dropoffNotes).not.toBe('Reread dropoff note')

      expect(onSaved).toHaveBeenCalledTimes(1)
    })
  })

  describe('spec 0096 (AC-23, AC-32): only the times the order carries, each untouched one not sent', () => {
    const TIMES = [
      ['pickupDeadlineAt', 'Pickup deadline', 'edit-pickup-deadline'],
      ['dropoffReadyAt', 'Drop off time asked', 'edit-dropoff-ready'],
      ['dropoffDeadlineAt', 'Drop off deadline', 'edit-dropoff-deadline'],
    ] as const

    it.each(TIMES)('an order with %s alone shows that box alone, named "%s"', async (field, label, id) => {
      mockUpdateDelivery.mockResolvedValueOnce({ id: 'del-1', status: 'ACCEPTED' })
      const delivery = mockDelivery({
        pickupDeadlineAt: null,
        dropoffReadyAt: null,
        dropoffDeadlineAt: null,
        [field]: '2026-11-25T11:00:00.000Z',
      })

      render(<EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />)

      expect(document.querySelectorAll('input[type="datetime-local"]')).toHaveLength(1)
      expect(screen.getByLabelText(label)).toHaveAttribute('id', id)

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(1))
      const sent = mockUpdateDelivery.mock.calls[0][0]
      for (const [other] of TIMES) expect(sent[other]).toBeUndefined()
    })

    it('puts Save first and Cancel under it', () => {
      render(<EditDeliveryDialog delivery={mockDelivery()} onClose={onClose} onSaved={onSaved} />)

      const save = screen.getByRole('button', { name: 'Save changes' })
      expect(save.parentElement).toHaveClass('grid')
      expect(Array.from(save.parentElement!.children).map((el) => el.textContent)).toEqual(['Save changes', 'Cancel'])
    })
  })
})
