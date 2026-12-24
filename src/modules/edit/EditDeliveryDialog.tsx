import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Textarea,
} from '../../admin-web-components'
import { fetchPartnerDelivery, useUpdateManualRequestDeliveryMutation } from '../../api/manualRequestApi'
import { PartnerDeliveryDto } from '../manual-request/types'
import { serverMessage } from '../../i18n/serverText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '../../i18n/shownMessage'
import {
  adminNoteRoom,
  composeAdminNote,
  DELIVERY_NOTE_COLUMN_MAX,
  ORDER_REFERENCE_MAX_LENGTH,
  restaurantNoteOf,
} from '../manual-request/utils/orderForm'
import { dropoffAskedAt, orderEnded } from '../manual-request/utils/orderTimes'
import { LimitCounter } from '../manual-request/components/LimitCounter'
import { restaurantReferenceOf } from '../manual-request/utils/orderWords'
import { orderCodeOf } from '../../utils/orderCode'
import { useReturnFocus } from '../portal/useReturnFocus'

// Row 165: the server's three refusals of an edit that mean the order is not what this dialog shows (row 152's two,
// row 161's). Only these read the order again: a timeout, a validation 400 or any other failure says nothing about
// the order, so the restaurant's typed values stay (Fable review of row 165, major).
const ORDER_MOVED_ON_CODES = ['PARTNER_EDIT_ORDER_ENDED', 'PARTNER_EDIT_POINT_HELD', 'PARTNER_EDIT_CHANGED']

// The orders page's Edit dialog, moved out of src/pages (every file there is a route) so it can be tested.

interface EditDeliveryDialogProps {
  delivery: PartnerDeliveryDto
  onClose: () => void
  onSaved: () => void
}

// Row 168: a stored time (UTC text) as a date box's value, "2026-11-25T14:05", in the browser's own time, which is
// how the box reads what is typed. Cutting the UTC text instead showed 12:05 for 14:05 in Athens, and the save then
// moved the time by the offset.
export function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  // padStart(2, '0'): 5 becomes "05", as the box expects.
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`
}

// A box's value (browser time) as UTC text for the server; an empty box is no time.
function fromDatetimeLocal(value: string): string | null {
  if (!value) return null
  return new Date(value).toISOString()
}

// Row 168: what a time box sends. A box the restaurant left as it was filled sends nothing (undefined: the field is
// left out of the request, and the server keeps the stored time), so a save that changes only the notes changes no
// time, and the rider is not told the times changed (row 164). Sending the stored text back instead would undo a
// time the server moved meanwhile, such as the ready time at pickup (decision 168.2). A changed box sends the time
// typed, and an emptied one sends null.
export function timeToSend(box: string, stored: string | null | undefined): string | null | undefined {
  if (box === toDatetimeLocal(stored)) return undefined
  return fromDatetimeLocal(box)
}

// Row 178: what a text box (the order reference or a note) sends. A box the restaurant left as it opened sends nothing
// (undefined: the field is left out, and the server keeps the stored value), so a value the restaurant's own system
// changed through the API while the dialog was open is not undone by a save that did not touch it. A changed box
// sends what it holds, an emptied one ''. A stored null shows as an empty box, so an empty box over null is untouched.
export function textToSend(box: string, stored: string | null | undefined): string | undefined {
  if (box === (stored ?? '')) return undefined
  return box
}

// Row 241 (test round F5, F6): the order reference as the restaurant knows it. A reference the system filled in (the
// quote's id) shows as an empty box, so the restaurant can type its own.
export function referenceShown(d: PartnerDeliveryDto): string {
  return restaurantReferenceOf(d.orderReference, [d.quoteId, d.deliveryQuoteId])
}

// Row 241 (test round F5): the drop off note as the restaurant wrote it, without the "Floor: · Doorbell:" line the
// stored note keeps for admin (restaurantNoteOf).
export function dropoffNoteShown(d: PartnerDeliveryDto): string {
  return restaurantNoteOf(d.dropoff?.dropoffNotes, d.dropoff?.dropoffFloor, d.dropoff?.dropoffDoorbell)
}

// Row 241: what the drop off note box sends. Untouched, nothing (row 178). Changed, the stored note made again the way
// the order form makes it (composeAdminNote): this order's floor and doorbell line first, then the new note, so admin
// keeps the line and the restaurant never has to see or retype it.
export function dropoffNoteToSend(box: string, d: PartnerDeliveryDto): string | undefined {
  if (textToSend(box, dropoffNoteShown(d)) === undefined) return undefined
  return composeAdminNote(d.dropoff?.dropoffFloor ?? undefined, d.dropoff?.dropoffDoorbell ?? undefined, box)
}

interface TimeFieldProps {
  id: string
  label: string
  value: string
  onChange: (input: HTMLInputElement) => void
}

// One time the order already carries. It can be changed or emptied.
function TimeField({ id, label, value, onChange }: TimeFieldProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-base">
        {label}
      </Label>
      <Input
        id={id}
        type="datetime-local"
        className="h-12 text-base md:text-base"
        value={value}
        onChange={(e) => onChange(e.target)}
      />
    </div>
  )
}

export function EditDeliveryDialog({ delivery, onClose, onSaved }: EditDeliveryDialogProps) {
  const { t, i18n } = useTranslation()
  // The order as the dialog last read it: the one it opened with, or the one read again after a refusal (row 165).
  const [current, setCurrent] = useState(delivery)
  const [orderReference, setOrderReference] = useState(referenceShown(delivery))
  const [pickupNotes, setPickupNotes] = useState(delivery.pickup?.pickupNotes ?? '')
  // The ready time moves only by the audited buttons on the order (spec 0023, decision 21.9), so the edit leaves it
  // out (decision 168.2: a left out time stays as stored).
  const [pickupDeadlineAt, setPickupDeadlineAt] = useState(toDatetimeLocal(delivery.pickupDeadlineAt))
  const [dropoffNotes, setDropoffNotes] = useState(dropoffNoteShown(delivery))
  // Row 241 review: how long the note can be behind this order's floor and doorbell line (adminNoteRoom).
  const noteRoom = adminNoteRoom(current.dropoff?.dropoffFloor, current.dropoff?.dropoffDoorbell)
  const [dropoffReadyAt, setDropoffReadyAt] = useState(toDatetimeLocal(delivery.dropoffReadyAt))
  const [dropoffDeadlineAt, setDropoffDeadlineAt] = useState(toDatetimeLocal(delivery.dropoffDeadlineAt))
  // A key or the server's words, translated where it is shown (src/i18n/shownMessage.ts).
  const [error, setError] = useState<ShownMessage | null>(null)
  // True once the boxes show the order as it is now, after the server refused a save (row 165).
  const [reloaded, setReloaded] = useState(false)
  // True while the order is read again, so Save waits for the boxes to show it (Fable review, minor 1).
  const [rereading, setRereading] = useState(false)
  // Row 168 (Fable review, minor 1): the time boxes holding a half typed time. Such a box reports '' as its value,
  // which would read as "no time" and clear the stored one, so the save is refused until it is finished or cleared.
  const [unfinishedTimes, setUnfinishedTimes] = useState<Record<string, boolean>>({})
  // `validity.badInput` is the browser's own "this box holds something that is not a time yet".
  const noteUnfinished = (box: string, input: HTMLInputElement) =>
    setUnfinishedTimes(before => ({ ...before, [box]: input.validity.badInput }))

  // Puts the order's values into every box, the same way the dialog fills them when it opens.
  const fillFrom = (d: PartnerDeliveryDto) => {
    setCurrent(d)
    // Every time box is refilled, so none holds a half typed time any more.
    setUnfinishedTimes({})
    setOrderReference(referenceShown(d))
    setPickupNotes(d.pickup?.pickupNotes ?? '')
    setPickupDeadlineAt(toDatetimeLocal(d.pickupDeadlineAt))
    setDropoffNotes(dropoffNoteShown(d))
    setDropoffReadyAt(toDatetimeLocal(d.dropoffReadyAt))
    setDropoffDeadlineAt(toDatetimeLocal(d.dropoffDeadlineAt))
  }

  const ended = orderEnded(current.status)
  const returnFocus = useReturnFocus()
  const [updateDelivery, { isLoading }] = useUpdateManualRequestDeliveryMutation()

  const handleSave = async () => {
    // Save stays focusable while it is off (aria-disabled), so a second press is stopped here.
    if (isLoading || rereading) return
    setError(null)
    setReloaded(false)
    if (Object.values(unfinishedTimes).some(Boolean)) {
      setError(keyMessage('orders.editTimeUnfinished'))
      return
    }
    try {
      // Row 178: only what the restaurant changed in the dialog is sent; everything else is left out and kept as stored.
      // The drop off point is never sent (the dialog cannot move it), so an order with no point can be edited too.
      await updateDelivery({
        deliveryId: current.id,
        // Row 241: compared with what the box opened with, so a quote id the box never showed is not cleared.
        orderReference: textToSend(orderReference, referenceShown(current)),
        pickupNotes: textToSend(pickupNotes, current.pickup?.pickupNotes),
        // Row 168: each time as stored unless its box was changed (an empty one stays empty: no invented deadline).
        pickupDeadlineAt: timeToSend(pickupDeadlineAt, current.pickupDeadlineAt),
        dropoffNotes: dropoffNoteToSend(dropoffNotes, current),
        dropoffReadyAt: timeToSend(dropoffReadyAt, current.dropoffReadyAt),
        dropoffDeadlineAt: timeToSend(dropoffDeadlineAt, current.dropoffDeadlineAt),
      })
      onSaved()
    } catch (err: any) {
      const refusal = serverMessage(err, i18n)
      setError(refusal ? textMessage(refusal) : keyMessage('orders.editFailed'))
      // Row 165: the server said no because the order is not what this dialog shows (it ended, a rider took it,
      // or it changed under the save). Read it again and show it as it is now, so a second save does not send
      // the same stale values. Only on those three refusals (see ORDER_MOVED_ON_CODES).
      if (ORDER_MOVED_ON_CODES.includes(err?.code)) {
        setRereading(true)
        try {
          fillFrom(await fetchPartnerDelivery(current.id))
          setReloaded(true)
        } catch {
          // The order could not be read again: the boxes keep the restaurant's values, and the refusal still shows.
        } finally {
          setRereading(false)
        }
      }
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      {/* Row 250: the title says it all, so the dialog has no description line. `aria-describedby={undefined}` tells
          Radix that is on purpose (without it, Radix warns that a description is missing). */}
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto"
        aria-describedby={undefined}
        onCloseAutoFocus={returnFocus}
      >
        <DialogHeader className="pr-8 text-left">
          {/* Row 241: the order named by its code, the one the rider shows (spec 0021). */}
          <DialogTitle className="text-xl">{t('orders.editTitle', { code: orderCodeOf(current.id) })}</DialogTitle>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-order-ref" className="text-base">
              {t('orders.editOrderReference')}
            </Label>
            <Input
              id="edit-order-ref"
              className="h-12 text-base md:text-base"
              value={orderReference}
              onChange={(e) => setOrderReference(e.target.value)}
              placeholder={t('orders.editOrderReferencePlaceholder')}
              maxLength={ORDER_REFERENCE_MAX_LENGTH}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-pickup-notes" className="text-base">
              {t('orders.editPickupNotes')}
            </Label>
            <Textarea
              id="edit-pickup-notes"
              className="md:text-base"
              value={pickupNotes}
              onChange={(e) => setPickupNotes(e.target.value)}
              placeholder={t('orders.editPickupNotesPlaceholder')}
              rows={2}
              // Row 281: the box stops at what the stored note holds; the server refuses a longer one.
              maxLength={DELIVERY_NOTE_COLUMN_MAX}
            />
            <LimitCounter length={pickupNotes.length} limit={DELIVERY_NOTE_COLUMN_MAX} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-dropoff-notes" className="text-base">
              {t('orders.editDropoffNotes')}
            </Label>
            <Textarea
              id="edit-dropoff-notes"
              className="md:text-base"
              value={dropoffNotes}
              onChange={(e) => setDropoffNotes(e.target.value)}
              placeholder={t('orders.editDropoffNotesPlaceholder')}
              rows={2}
              // Row 241 review: the box stops where the stored note would be cut (255 less this order's floor and
              // doorbell line), so nothing typed is lost after "updated".
              maxLength={noteRoom}
            />
            {/* The same counter as the order form's note: shown from 80 % of the room. */}
            <LimitCounter length={dropoffNotes.length} limit={noteRoom} />
          </div>

          {/* Spec 0096 (AC-23): a time shows only when the order carries it (an order from the API). The order form never
              sets one, and a box left out here sends nothing, because it still holds what it opened with. It follows the
              stored time and not the box, so a time being emptied does not take its own box away. */}
          {current.pickupDeadlineAt ? (
            <TimeField
              id="edit-pickup-deadline"
              label={t('orderPage.pickupDeadline')}
              value={pickupDeadlineAt}
              onChange={(input) => {
                setPickupDeadlineAt(input.value)
                noteUnfinished('edit-pickup-deadline', input)
              }}
            />
          ) : null}
          {/* Not "ready at": this time never moves the ready promise. Row 401: a delivered order holds its delivery moment
              in this field, not a time anybody asked for, so its box goes. */}
          {dropoffAskedAt(current.status, current.dropoffReadyAt) ? (
            <TimeField
              id="edit-dropoff-ready"
              label={t('orderPage.dropoffAsked')}
              value={dropoffReadyAt}
              onChange={(input) => {
                setDropoffReadyAt(input.value)
                noteUnfinished('edit-dropoff-ready', input)
              }}
            />
          ) : null}
          {current.dropoffDeadlineAt ? (
            <TimeField
              id="edit-dropoff-deadline"
              label={t('orderPage.dropoffDeadline')}
              value={dropoffDeadlineAt}
              onChange={(input) => {
                setDropoffDeadlineAt(input.value)
                noteUnfinished('edit-dropoff-deadline', input)
              }}
            />
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="text-destructive">
            {showMessage(error, t)}
          </p>
        ) : null}
        {reloaded ? (
          <p role="status" className="text-muted-foreground">
            {t('orders.editReloaded')}
          </p>
        ) : null}

        <div className="grid gap-2">
          {/* Row 401: an order that has ended takes no more changes, so only Close is left.
              aria-disabled, not disabled: a button that is off loses the keyboard focus (as on OrderCard). */}
          {ended ? null : (
            <Button
              type="button"
              size="xl"
              className="aria-disabled:opacity-50"
              onClick={handleSave}
              aria-disabled={isLoading || rereading}
            >
              {isLoading ? t('common.saving') : t('orders.saveChanges')}
            </Button>
          )}
          <Button type="button" variant="outline" size="xl" onClick={onClose} disabled={isLoading}>
            {ended ? t('common.close') : t('common.cancel')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
