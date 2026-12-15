// Row 241: EditDeliveryDialog title uses the order code, reference box hides system quote ids,
// dropoff note box strips admin's Floor/Doorbell line on display and re-adds it on save,
// keeps row 178's untouched=undefined rule, and enforces adminNoteRoom maxLength + LimitCounter.
process.env.TZ = 'Europe/Athens'

import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import {
  EditDeliveryDialog,
  dropoffNoteShown,
  dropoffNoteToSend,
  referenceShown,
} from './EditDeliveryDialog'
import { PartnerDeliveryDto, PartnerDeliveryDropoffDto, PartnerDeliveryPickupDto } from '../manual-request/types'
import { adminNoteRoom, composeAdminNote } from '../manual-request/utils/orderForm'

const mockUpdateDelivery = jest.fn()
const mockFetchPartnerDelivery = jest.fn()

jest.mock('../../api/manualRequestApi', () => ({
  fetchPartnerDelivery: (...args: unknown[]) => mockFetchPartnerDelivery(...args),
  useUpdateManualRequestDeliveryMutation: () => {
    const [isLoading, setIsLoading] = React.useState(false)
    const trigger = React.useCallback(async (vars: unknown) => {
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

const FULL_ID = 'cly999888777666555473tlme'
const QUOTE_CUID = 'cm11122233344455566677788'
const OTHER_LEG_CUID = 'cm99988877766655544433322'

function makePickup(fields: Partial<PartnerDeliveryPickupDto> = {}): PartnerDeliveryPickupDto {
  return {
    id: 'pic-1',
    latitude: 39.36,
    longitude: 22.94,
    formattedAddress: 'Volos',
    city: 'Volos',
    state: 'Magnesia',
    pickupName: 'Nosh',
    pickupPhoneNumber: '2421000000',
    pickupBusinessName: 'Nosh',
    pickupNotes: '',
    ...fields,
  }
}

function makeDropoff(fields: Partial<PartnerDeliveryDropoffDto> = {}): PartnerDeliveryDropoffDto {
  return {
    id: 'drp-1',
    latitude: 39.36,
    longitude: 22.94,
    formattedAddress: 'Iasonos 40, Volos',
    city: 'Volos',
    state: 'Magnesia',
    dropoffName: 'Elena K.',
    dropoffPhoneNumber: '6900000000',
    dropoffBusinessName: '',
    dropoffFloor: '3',
    dropoffDoorbell: 'Papadopoulou',
    dropoffNotes: 'Floor: 3 · Doorbell: Papadopoulou\nRing twice',
    ...fields,
  }
}

function makeDelivery(fields: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  return {
    id: FULL_ID,
    status: 'ACCEPTED',
    orderReference: QUOTE_CUID,
    quoteId: QUOTE_CUID,
    deliveryQuoteId: 'dq-77',
    currencyCode: 'EUR',
    totalCost: 500,
    createdAt: '2026-12-12T10:00:00.000Z',
    pickupReadyAt: '2026-12-12T10:15:00.000Z',
    readyAt: null,
    foodReadyAt: null,
    dropoffEta: null,
    pickupDeadlineAt: '2026-12-12T11:00:00.000Z',
    dropoffReadyAt: null,
    dropoffDeadlineAt: null,
    pickup: makePickup(),
    dropoff: makeDropoff(),
    ...fields,
  }
}

describe('EditDeliveryDialog plain words, order code, reference, and dropoff note (row 241)', () => {
  const onClose = jest.fn()
  const onSaved = jest.fn()

  beforeEach(() => {
    jest.resetAllMocks()
    mockUpdateDelivery.mockResolvedValue({ id: FULL_ID, status: 'ACCEPTED' })
  })

  describe('Clause 2: dialog title names the order by its 6-character code', () => {
    it('shows "Edit order #73tlme" in English and "Αλλαγή παραγγελίας #73tlme" in Greek, never the full id', () => {
      const enRender = render(
        <I18nextProvider i18n={createI18n('en')}>
          <EditDeliveryDialog delivery={makeDelivery()} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )
      expect(screen.getByRole('heading', { name: 'Edit order #73tlme' })).toBeInTheDocument()
      expect(screen.queryByText(FULL_ID)).not.toBeInTheDocument()
      expect(screen.queryByText('Edit Delivery')).not.toBeInTheDocument()
      enRender.unmount()

      render(
        <I18nextProvider i18n={createI18n('el')}>
          <EditDeliveryDialog delivery={makeDelivery()} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )
      expect(screen.getByRole('heading', { name: 'Αλλαγή παραγγελίας #73tlme' })).toBeInTheDocument()
      expect(screen.queryByText(FULL_ID)).not.toBeInTheDocument()
    })
  })

  describe('Clause 3: reference box label, hiding quote ids, and untouched=undefined', () => {
    it('opens empty when only a quote id or cuid is stored, and leaving it untouched sends undefined', async () => {
      render(
        <I18nextProvider i18n={createI18n('en')}>
          <EditDeliveryDialog
            delivery={makeDelivery({ orderReference: QUOTE_CUID, quoteId: QUOTE_CUID })}
            onClose={onClose}
            onSaved={onSaved}
          />
        </I18nextProvider>,
      )

      const refInput = screen.getByLabelText('Your reference') as HTMLInputElement
      expect(refInput.value).toBe('')

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(1))

      // Untouched box does NOT send '' to clear the stored quote id
      expect(mockUpdateDelivery.mock.calls[0][0].orderReference).toBeUndefined()
    })

    it('opens empty for a leg carrying another leg\'s cuid, and shows the typed part of "typed#cuid"', () => {
      expect(referenceShown(makeDelivery({ orderReference: OTHER_LEG_CUID }))).toBe('')
      expect(referenceShown(makeDelivery({ orderReference: 'dq-77' }))).toBe('')
      expect(referenceShown(makeDelivery({ orderReference: `ORD-55#${QUOTE_CUID}` }))).toBe('ORD-55')
      expect(referenceShown(makeDelivery({ orderReference: 'ORD-12345' }))).toBe('ORD-12345')
    })

    it('uses the Greek label "Δικός σας αριθμός" (not "Κωδικός παραγγελίας") and sends a typed reference', async () => {
      render(
        <I18nextProvider i18n={createI18n('el')}>
          <EditDeliveryDialog
            delivery={makeDelivery({ orderReference: QUOTE_CUID })}
            onClose={onClose}
            onSaved={onSaved}
          />
        </I18nextProvider>,
      )

      const refInput = screen.getByLabelText('Δικός σας αριθμός') as HTMLInputElement
      expect(screen.queryByLabelText('Κωδικός παραγγελίας')).not.toBeInTheDocument()
      expect(refInput.value).toBe('')

      fireEvent.change(refInput, { target: { value: 'ORD-777' } })
      fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

      await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(1))
      expect(mockUpdateDelivery.mock.calls[0][0].orderReference).toBe('ORD-777')
    })
  })

  describe('Clause 5: drop off note stripping, composeAdminNote on save, maxLength and LimitCounter', () => {
    it('opens showing only the restaurant note without the Floor/Doorbell line, and untouched sends undefined', async () => {
      render(
        <I18nextProvider i18n={createI18n('en')}>
          <EditDeliveryDialog delivery={makeDelivery()} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )

      const noteBox = document.querySelector('#edit-dropoff-notes') as HTMLTextAreaElement
      expect(noteBox.value).toBe('Ring twice')

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
      await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(1))

      // Row 178: untouched note box sends undefined even though Floor/Doorbell was stripped for display
      expect(mockUpdateDelivery.mock.calls[0][0].dropoffNotes).toBeUndefined()
    })

    it('sends composeAdminNote(floor, doorbell, note) when the note box is edited so admin keeps its floor line', async () => {
      render(
        <I18nextProvider i18n={createI18n('en')}>
          <EditDeliveryDialog delivery={makeDelivery()} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )

      const noteBox = document.querySelector('#edit-dropoff-notes') as HTMLTextAreaElement
      fireEvent.change(noteBox, { target: { value: 'Call on arrival' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => expect(mockUpdateDelivery).toHaveBeenCalledTimes(1))
      expect(mockUpdateDelivery.mock.calls[0][0].dropoffNotes).toBe(
        composeAdminNote('3', 'Papadopoulou', 'Call on arrival'),
      )
      expect(mockUpdateDelivery.mock.calls[0][0].dropoffNotes).toBe(
        'Floor: 3 · Doorbell: Papadopoulou\nCall on arrival',
      )
    })

    it('clearing a note sends the floor/doorbell line alone, or "" when there is no floor or doorbell', () => {
      const withFloor = makeDelivery()
      expect(dropoffNoteToSend('', withFloor)).toBe('Floor: 3 · Doorbell: Papadopoulou')

      const withoutFloor = makeDelivery({
        dropoff: makeDropoff({ dropoffFloor: null, dropoffDoorbell: null, dropoffNotes: 'Ring twice' }),
      })
      expect(dropoffNoteToSend('', withoutFloor)).toBe('')
      expect(dropoffNoteToSend('Ring twice', withoutFloor)).toBeUndefined()
    })

    it('keeps a non-matching stored dropoffNotes whole in the box', () => {
      const mismatched = makeDelivery({
        dropoff: makeDropoff({
          dropoffFloor: '3',
          dropoffDoorbell: 'Papadopoulou',
          dropoffNotes: 'Floor: 9 · Doorbell: Other\nKeep whole',
        }),
      })
      expect(dropoffNoteShown(mismatched)).toBe('Floor: 9 · Doorbell: Other\nKeep whole')
    })

    it('sets maxLength to adminNoteRoom(floor, doorbell) and renders LimitCounter at 80% of the room', () => {
      // Floor "3" + Doorbell "Papadopoulou" -> "Floor: 3 · Doorbell: Papadopoulou" (33 chars) + "\n" => room = 221
      const expectedRoom = adminNoteRoom('3', 'Papadopoulou')
      expect(expectedRoom).toBe(221)

      render(
        <I18nextProvider i18n={createI18n('en')}>
          <EditDeliveryDialog delivery={makeDelivery()} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )

      const noteBox = document.querySelector('#edit-dropoff-notes') as HTMLTextAreaElement
      expect(noteBox).toHaveAttribute('maxLength', String(expectedRoom))

      // Below 80% (Math.ceil(221 * 0.8) = 177): LimitCounter stays hidden
      fireEvent.change(noteBox, { target: { value: 'a'.repeat(176) } })
      expect(screen.queryByText(`176 / ${expectedRoom}`)).not.toBeInTheDocument()

      // At 80% (177 chars): LimitCounter shows "177 / 221"
      fireEvent.change(noteBox, { target: { value: 'a'.repeat(177) } })
      expect(screen.getByText(`177 / ${expectedRoom}`)).toBeInTheDocument()

      // At full room (221 chars): LimitCounter shows "221 / 221"
      fireEvent.change(noteBox, { target: { value: 'a'.repeat(221) } })
      expect(screen.getByText(`221 / ${expectedRoom}`)).toBeInTheDocument()
    })

    it('uses maxLength 255 when order has no floor or doorbell, and counts emoji by character', () => {
      const noFloorRender = render(
        <I18nextProvider i18n={createI18n('en')}>
          <EditDeliveryDialog
            delivery={makeDelivery({
              dropoff: makeDropoff({ dropoffFloor: null, dropoffDoorbell: null, dropoffNotes: '' }),
            })}
            onClose={onClose}
            onSaved={onSaved}
          />
        </I18nextProvider>,
      )
      expect(document.querySelector('#edit-dropoff-notes')).toHaveAttribute('maxLength', '255')
      noFloorRender.unmount()

      // Doorbell "🏠" -> "Doorbell: 🏠" (11 chars) + "\n" => 243
      render(
        <I18nextProvider i18n={createI18n('en')}>
          <EditDeliveryDialog
            delivery={makeDelivery({
              dropoff: makeDropoff({ dropoffFloor: null, dropoffDoorbell: '🏠', dropoffNotes: '' }),
            })}
            onClose={onClose}
            onSaved={onSaved}
          />
        </I18nextProvider>,
      )
      expect(document.querySelector('#edit-dropoff-notes')).toHaveAttribute('maxLength', '243')
    })

    it('after a refusal reload, refills reference and dropoff note boxes cleanly without quote id or floor line', async () => {
      mockUpdateDelivery.mockRejectedValueOnce({
        statusCode: 409,
        code: 'PARTNER_EDIT_CHANGED',
        message: 'This order just changed. Look again before you save.',
      })
      mockFetchPartnerDelivery.mockResolvedValueOnce(
        makeDelivery({
          orderReference: OTHER_LEG_CUID,
          dropoff: makeDropoff({
            dropoffFloor: '5',
            dropoffDoorbell: 'Kostas',
            dropoffNotes: 'Floor: 5 · Doorbell: Kostas\nUpdated note',
          }),
        }),
      )

      render(
        <I18nextProvider i18n={createI18n('en')}>
          <EditDeliveryDialog delivery={makeDelivery()} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => expect(mockFetchPartnerDelivery).toHaveBeenCalledWith(FULL_ID))

      const refInput = screen.getByLabelText('Your reference') as HTMLInputElement
      const noteBox = document.querySelector('#edit-dropoff-notes') as HTMLTextAreaElement
      expect(refInput.value).toBe('')
      expect(noteBox.value).toBe('Updated note')
      // maxLength updated to the reloaded order's floor/doorbell room ("Floor: 5 · Doorbell: Kostas" = 27 + 1 => 227)
      expect(noteBox).toHaveAttribute('maxLength', String(adminNoteRoom('5', 'Kostas')))
    })
  })

  // Row 281: the pickup note had no limit in the box, so a long one was typed in full and then failed on the server.
  describe('Row 281: the pickup note stops at 255 characters, with the same counter as the drop off note', () => {
    const renderDialog = (language: 'en' | 'el', delivery = makeDelivery()) =>
      render(
        <I18nextProvider i18n={createI18n(language)}>
          <EditDeliveryDialog delivery={delivery} onClose={onClose} onSaved={onSaved} />
        </I18nextProvider>,
      )
    const pickupBox = () => document.querySelector('#edit-pickup-notes') as HTMLTextAreaElement
    const dropoffBox = () => document.querySelector('#edit-dropoff-notes') as HTMLTextAreaElement
    // Looked for beside its own box only, so one note's counter is never taken for the other's.
    const counterOf = (box: HTMLTextAreaElement) =>
      Array.from(box.parentElement?.querySelectorAll('p') ?? []).find(p => /^\d+ \/ \d+$/.test(p.textContent ?? ''))

    it('the box holds at most 255 characters and counts from 204 (80% of 255)', () => {
      renderDialog('en')
      // The browser enforces maxLength while typing. jsdom's change event does not, so the attribute is what we check.
      expect(pickupBox()).toHaveAttribute('maxLength', '255')
      expect(counterOf(pickupBox())).toBeUndefined()

      fireEvent.change(pickupBox(), { target: { value: 'a'.repeat(203) } })
      expect(counterOf(pickupBox())).toBeUndefined()

      fireEvent.change(pickupBox(), { target: { value: 'a'.repeat(204) } })
      expect(counterOf(pickupBox())).toHaveTextContent('204 / 255')

      fireEvent.change(pickupBox(), { target: { value: 'a'.repeat(255) } })
      expect(counterOf(pickupBox())).toHaveTextContent('255 / 255')
    })

    it('the counter looks the same as the drop off one when both notes have the same room', () => {
      // No floor or doorbell, so the drop off note has all 255 characters too.
      const dropoff = makeDropoff({ dropoffFloor: null, dropoffDoorbell: null, dropoffNotes: 'b'.repeat(230) })
      renderDialog('en', makeDelivery({ pickup: makePickup({ pickupNotes: 'a'.repeat(230) }), dropoff }))

      expect(counterOf(pickupBox())).toHaveTextContent('230 / 255')
      expect(counterOf(pickupBox())?.outerHTML).toBe(counterOf(dropoffBox())?.outerHTML)
    })

    it('a pickup note of exactly 255 characters is sent whole', async () => {
      // The last character differs, so a note cut by even one character is seen.
      const note = `${'α'.repeat(254)}Ω`
      renderDialog('en')

      fireEvent.change(pickupBox(), { target: { value: note } })
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

      await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
      expect(mockUpdateDelivery.mock.calls[0][0].pickupNotes).toBe(note)
    })

    // A longer note can still reach the server, for example from an old open tab. The refusal is then read in Greek,
    // and the typed note stays in the box so the restaurant can shorten it.
    it.each([
      ['PICKUP_NOTE_LENGTH', 'Γράψτε τη σημείωση παραλαβής σε έως 255 χαρακτήρες.', pickupBox],
      ['DROPOFF_NOTE_LENGTH', 'Γράψτε τη σημείωση παράδοσης σε έως 255 χαρακτήρες.', dropoffBox],
    ])('shows the refusal %s in Greek and keeps what was typed', async (code, sentence, box) => {
      mockUpdateDelivery.mockRejectedValueOnce({ statusCode: 400, code, message: 'raw backend English' })
      renderDialog('el')

      fireEvent.change(box(), { target: { value: 'Καινούρια σημείωση' } })
      fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση αλλαγών' }))

      expect(await screen.findByText(sentence)).toBeInTheDocument()
      expect(screen.queryByText('raw backend English')).not.toBeInTheDocument()
      expect(box().value).toBe('Καινούρια σημείωση')
      // The order is not read again: that would put the stored note back over the typed one.
      expect(mockFetchPartnerDelivery).not.toHaveBeenCalled()
      expect(onSaved).not.toHaveBeenCalled()
    })
  })
})
