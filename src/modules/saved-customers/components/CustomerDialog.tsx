import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { WarningCircle } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { serverMessage } from '../../../i18n/serverText'
import { isMessageKey, keyMessage, showMessage, textMessage, type ShownMessage } from '../../../i18n/shownMessage'
import type { TFunction } from 'i18next'
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Spinner,
  Textarea,
} from '../../../admin-web-components'
import { AddressSection } from '../../manual-request/components/AddressSection'
import { PinMap } from '../../manual-request/components/PinMap'
import { LimitCounter } from '../../manual-request/components/LimitCounter'
import {
  addressPinKey,
  hasValidCoordinates,
  isFallbackPointMessage,
  lookUpPinForAddress,
} from '../../manual-request/utils/geocode'
import { NUMBER_NOT_ON_MAP, searchBoxText } from '../../manual-request/utils/address'
import {
  ConfirmedPin,
  CUSTOMER_NAME_MAX,
  DOORBELL_MAX,
  FLOOR_MAX,
  GeoPoint,
  isPinConfirmed,
  VOLOS_CENTRE,
} from '../../manual-request/utils/orderForm'
import { addSavedCustomer, listSavedCustomers, updateSavedCustomer } from '../../../api/savedCustomersApi'
import type { SavedCustomer, SavedCustomerError, SavedCustomerFields } from '../types'
import { DEFAULT_COUNTRY_CODE, phoneSearchDigits } from '../utils/fields'
import { isTooManyRequests } from '../../../i18n/serverText'
import { useReturnFocus } from '../../portal/useReturnFocus'

// The dialog's own small form. The address uses the order form's field names (`dropoffAddress`,
// `dropoffLatitude`, `dropoffLongitude`) so AddressSection can be reused unchanged in its compact mode.
// Built from `t`, so its refusals read in the reader's language (row 47).
const buildDialogSchema = (t: TFunction) => z.object({
  // Row 249: the backend's limit on a customer's name, said here before saving.
  name: z
    .string()
    .trim()
    .min(1, t('customerDialog.nameRequired'))
    .max(CUSTOMER_NAME_MAX, t('form.keepTo', { max: CUSTOMER_NAME_MAX })),
  phone: z.string().trim().min(1, t('customerDialog.phoneRequired')),
  notes: z.string().optional(),
  // Spec 0016: the floor and the name on the doorbell, the backend's column sizes.
  floor: z.string().max(FLOOR_MAX, t('form.keepTo', { max: FLOOR_MAX })).optional(),
  doorbell: z.string().max(DOORBELL_MAX, t('form.keepTo', { max: DOORBELL_MAX })).optional(),
  dropoffAddress: z.object({
    streetAddress: z.array(z.string().trim().min(1, t('customerDialog.streetRequired'))).min(1),
    houseNumber: z.string().optional(),
    city: z.string().trim().min(1, t('customerDialog.cityRequired')),
    state: z.string().optional(),
    zipCode: z.string().optional(),
    countryCode: z.string().optional(),
    formattedAddress: z.string().optional(),
  }),
  dropoffLatitude: z.number(),
  dropoffLongitude: z.number(),
})
type DialogValues = z.infer<ReturnType<typeof buildDialogSchema>>

function initialValues(customer: SavedCustomer | null): DialogValues {
  return {
    name: customer?.name ?? '',
    phone: customer?.phone ?? '',
    notes: customer?.notes ?? '',
    floor: customer?.floor ?? '',
    doorbell: customer?.doorbell ?? '',
    dropoffAddress: {
      streetAddress: [customer?.addressLine1 ?? ''],
      houseNumber: '',
      city: customer?.city ?? '',
      state: '',
      zipCode: customer?.zipCode ?? '',
      countryCode: DEFAULT_COUNTRY_CODE,
      formattedAddress: customer?.formattedAddress ?? '',
    },
    dropoffLatitude: customer?.latitude ?? 0,
    dropoffLongitude: customer?.longitude ?? 0,
  }
}

// Where the map point came from: see addressPinKey.
const pinKey = (values: Pick<DialogValues, 'dropoffAddress'>) => addressPinKey(values.dropoffAddress)

// Translation keys of the dialog's two pin sentences; `pinMessage` below holds keys too (geocode's
// sentences are keys), translated where they are shown.
export const CONFIRM_PIN_MESSAGE = 'form.confirmPin'
export const MOVE_FALLBACK_FIRST = 'customerDialog.moveFallbackFirst'

// A customer as loaded counts as confirmed (spec 0016, AC-6): its point was confirmed when it was saved,
// or moved there by a rider. A new customer starts with nothing confirmed.
function loadedPin(customer: SavedCustomer | null): ConfirmedPin | null {
  if (!customer) return null
  return { latitude: customer.latitude, longitude: customer.longitude, pinKey: pinKey(initialValues(customer)) }
}

// 48 px high and 16 px text at every width (spec 0096, AC-1), as on the order form.
const CONTROL_48 = 'h-12 text-base md:text-base'

function optional(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

interface CustomerDialogProps {
  // Null adds a customer; a customer edits it.
  customer: SavedCustomer | null
  onClose: () => void
  onSaved: (customer: SavedCustomer) => void
  // An edit answered 404: the customer was deleted elsewhere.
  onGone: (id: string) => void
}

/**
 * Add or edit a saved customer on the Customers page (spec 0005, AC-2 and AC-4). Refusals are shown
 * in the dialog and keep what was typed; a phone another saved customer has names that customer.
 */
export function CustomerDialog({ customer, onClose, onSaved, onGone }: CustomerDialogProps) {
  const { t, i18n } = useTranslation()
  const isEdit = customer !== null
  // The schema in the reader's language; the resolver reads the latest through the ref (see the order form).
  const dialogSchema = useMemo(() => buildDialogSchema(t), [t])
  const dialogSchemaRef = useRef(dialogSchema)
  dialogSchemaRef.current = dialogSchema
  const form = useForm<DialogValues>({
    resolver: (values, context, options) => zodResolver(dialogSchemaRef.current)(values, context, options),
    defaultValues: initialValues(customer),
  })
  const returnFocus = useReturnFocus()
  const [isSaving, setIsSaving] = useState(false)
  // The dialog's refusal, already in words (a server sentence or a translated one).
  // A key or the server's words, translated where the alert shows it (src/i18n/shownMessage.ts).
  const [error, setError] = useState<ShownMessage | null>(null)

  // The pin (spec 0016, AC-6): confirmed only while the form holds exactly the confirmed point and address.
  const latitude = form.watch('dropoffLatitude')
  const longitude = form.watch('dropoffLongitude')
  const currentPinKey = addressPinKey(form.watch('dropoffAddress'))
  const [confirmedPin, setConfirmedPin] = useState<ConfirmedPin | null>(() => loadedPin(customer))
  const pinConfirmed = isPinConfirmed(confirmedPin, latitude, longitude, currentPinKey)
  const [pinMessage, setPinMessage] = useState<string | null>(null)
  const [isLocating, setIsLocating] = useState(false)
  // The map was opened at Volos centre (address not found, or search not answering) and not moved yet: refused as a pin.
  const [fallbackUnmoved, setFallbackUnmoved] = useState(false)

  // Which address the current point belongs to: the customer as loaded, then each pick or lookup. A ref,
  // set in the same pass of effects as the check below, so a search pick never reads as an edit.
  const pointPinKeyRef = useRef(pinKey(initialValues(customer)))
  useEffect(() => {
    pointPinKeyRef.current = pinKey(form.getValues())
  }, [latitude, longitude, form])
  // The street or city changed after the point was set: the point belonged to the old address.
  useEffect(() => {
    if (currentPinKey === pointPinKeyRef.current) return
    if (!hasValidCoordinates(form.getValues('dropoffLatitude'), form.getValues('dropoffLongitude'))) return
    form.setValue('dropoffLatitude', 0)
    form.setValue('dropoffLongitude', 0)
    // The old point's full address text goes with it, so the old street is never saved beside a new one.
    form.setValue('dropoffAddress.formattedAddress', '')
    setPinMessage(null)
    setFallbackUnmoved(false)
  }, [currentPinKey, form])

  // Spec 0071: a pick's point belongs to the address it filled, even when equal to the one before (AC-6); a kept typed
  // number asks to check the pin (AC-2).
  const handleAddressPick = ({ pinKey: picked, numberFromTyping }: { pinKey: string; numberFromTyping: boolean }) => {
    pointPinKeyRef.current = picked
    setFallbackUnmoved(false)
    setPinMessage(numberFromTyping ? NUMBER_NOT_ON_MAP : null)
  }
  // AC-2: the check the pin line belongs to a map; with no point left, it goes.
  useEffect(() => {
    if (pinMessage === NUMBER_NOT_ON_MAP && !hasValidCoordinates(latitude, longitude)) setPinMessage(null)
  }, [pinMessage, latitude, longitude])

  // "Show on map" for a typed address: the lookup; not found, or no answer from the address service (row 283), the map
  // opens at Volos centre and has to be moved. Too many requests or a lost session opens no map.
  const showOnMap = async () => {
    const valid = await form.trigger(['dropoffAddress.streetAddress.0', 'dropoffAddress.city'])
    if (!valid) return
    setIsLocating(true)
    setPinMessage(null)
    const keyAtStart = pinKey(form.getValues())
    try {
      const result = await lookUpPinForAddress(form.getValues('dropoffAddress'), VOLOS_CENTRE)
      // The street was edited while the lookup ran: its answer is for the old address.
      if (pinKey(form.getValues()) !== keyAtStart) return
      if ('error' in result) {
        setPinMessage(result.error)
        return
      }
      if (result.formattedAddress) form.setValue('dropoffAddress.formattedAddress', result.formattedAddress)
      form.setValue('dropoffLatitude', result.point.latitude)
      form.setValue('dropoffLongitude', result.point.longitude)
      setPinMessage(result.message)
      setFallbackUnmoved(isFallbackPointMessage(result.message))
    } finally {
      setIsLocating(false)
    }
  }

  const movePin = (center: GeoPoint) => {
    form.setValue('dropoffLatitude', center.latitude)
    form.setValue('dropoffLongitude', center.longitude)
    setFallbackUnmoved(false)
    // Spec 0071 (AC-2): moving the pin is the check the line asked for.
    setPinMessage((message) => (message === NUMBER_NOT_ON_MAP ? null : message))
  }

  const confirmPin = () => {
    if (fallbackUnmoved) {
      setPinMessage(MOVE_FALLBACK_FIRST)
      return
    }
    setConfirmedPin({ latitude, longitude, pinKey: currentPinKey })
    setPinMessage(null)
    if (isMessageKey(error, CONFIRM_PIN_MESSAGE)) setError(null)
  }

  // Spec 0071 (AC-5): "street number, town" as typed, else the stored full text.
  const initialQuery = useMemo(
    () =>
      customer
        ? searchBoxText({
            streetAddress: [customer.addressLine1 ?? ''],
            city: customer.city ?? '',
            formattedAddress: customer.formattedAddress ?? '',
          })
        : '',
    [customer],
  )

  const save = async (values: DialogValues) => {
    // No save for a pin nobody checked on the map (spec 0016, AC-6). Save never looks an address up.
    if (!pinConfirmed) {
      setError(keyMessage(CONFIRM_PIN_MESSAGE))
      return
    }
    setError(null)
    setIsSaving(true)
    try {
      const fields: SavedCustomerFields = {
        name: values.name.trim(),
        phone: values.phone.trim(),
        notes: optional(values.notes),
        addressLine1: values.dropoffAddress.streetAddress[0].trim(),
        floor: optional(values.floor),
        doorbell: optional(values.doorbell),
        city: values.dropoffAddress.city.trim(),
        zipCode: optional(values.dropoffAddress.zipCode),
        latitude: values.dropoffLatitude,
        longitude: values.dropoffLongitude,
        formattedAddress: optional(values.dropoffAddress.formattedAddress),
      }
      const saved = isEdit ? await updateSavedCustomer(customer.id, fields) : await addSavedCustomer(fields)
      onSaved(saved)
    } catch (err) {
      const failure = err as SavedCustomerError
      if (isEdit && failure.statusCode === 404) {
        onGone(customer.id)
        return
      }
      if (failure.statusCode === 409) {
        setError(await clashMessage(values.phone, failure.conflictingCustomerId))
        return
      }
      // Too many requests in a minute (spec 0065): said as such, the form keeps what was typed.
      if (isTooManyRequests(failure)) {
        setError(keyMessage('common.tooManyRequests'))
        return
      }
      // A 422's message is a plain sentence written for the restaurant; anything else gets a general one.
      const refusal = failure.statusCode === 422 ? serverMessage(failure, i18n) : undefined
      setError(refusal ? textMessage(refusal) : keyMessage('customerDialog.saveFailed'))
    } finally {
      setIsSaving(false)
    }
  }

  return (
    // onOpenChange(false) is Radix closing the dialog (Escape, the X, a click outside).
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      {/* Less padding on a phone, so the fields keep their room. */}
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto p-4 sm:p-6" onCloseAutoFocus={returnFocus}>
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="text-xl">{isEdit ? t('customerDialog.editTitle') : t('customerDialog.addTitle')}</DialogTitle>
          <DialogDescription className="text-base">{t('customerDialog.description')}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(save)} className="min-w-0 space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('customerDialog.name')}</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" className={CONTROL_48} {...field} />
                  </FormControl>
                  <LimitCounter length={field.value?.trim().length ?? 0} limit={CUSTOMER_NAME_MAX} />
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('form.phone')}</FormLabel>
                  <FormControl>
                    <Input
                      type="tel"
                      autoComplete="off"
                      placeholder={t('form.phonePlaceholder')}
                      className={CONTROL_48}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <AddressSection
              control={form.control}
              prefix="dropoff"
              label={t('form.address')}
              compact
              initialQuery={initialQuery}
              onPick={handleAddressPick}
              pinMessageKey={pinMessage}
            />

            {hasValidCoordinates(latitude, longitude) ? (
              <PinMap
                center={{ latitude, longitude }}
                confirmed={pinConfirmed}
                onMove={movePin}
                onConfirm={confirmPin}
                message={pinMessage ? t(pinMessage) : null}
                large
              />
            ) : (
              <div className="space-y-2">
                {pinMessage ? (
                  <p role="alert" className="text-destructive">
                    {t(pinMessage)}
                  </p>
                ) : null}
                <Button type="button" variant="outline" size="xl" className="w-full" onClick={showOnMap} disabled={isLocating}>
                  {isLocating ? t('form.findingAddress') : t('form.showOnMap')}
                </Button>
              </div>
            )}

            {/* Row 250: the two fields share their rows (CSS subgrid), so the boxes line up even when one label wraps
                onto two lines ("Όροφος (προαιρετικό)" in a narrow column). Each field spans four rows: label, box,
                counter, message; a row nobody uses is 0 px high. */}
            <div className="grid grid-cols-3 gap-x-3">
              <FormField
                control={form.control}
                name="floor"
                render={({ field }) => (
                  <FormItem className="col-span-1 row-span-4 grid grid-rows-subgrid">
                    <FormLabel className="self-end">
                      {t('form.floor')} <span className="font-normal text-muted-foreground">{t('common.optional')}</span>
                    </FormLabel>
                    <FormControl>
                      <Input autoComplete="off" placeholder={t('form.floorPlaceholder')} className={CONTROL_48} {...field} />
                    </FormControl>
                    <LimitCounter length={field.value?.length ?? 0} limit={FLOOR_MAX} />
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="doorbell"
                render={({ field }) => (
                  <FormItem className="col-span-2 row-span-4 grid grid-rows-subgrid">
                    <FormLabel className="self-end">
                      {t('form.doorbell')} <span className="font-normal text-muted-foreground">{t('common.optional')}</span>
                    </FormLabel>
                    <FormControl>
                      <Input autoComplete="off" placeholder={t('form.doorbellPlaceholder')} className={CONTROL_48} {...field} />
                    </FormControl>
                    <LimitCounter length={field.value?.length ?? 0} limit={DOORBELL_MAX} />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {t('customerDialog.riderNotes')} <span className="font-normal text-muted-foreground">{t('common.optional')}</span>
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      rows={2}
                      className="resize-none md:text-base"
                      placeholder={t('customerDialog.riderNotesPlaceholder')}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {error ? (
              <Alert variant="destructive">
                <WarningCircle className="size-5" aria-hidden="true" />
                <AlertDescription className="text-base">{showMessage(error, t)}</AlertDescription>
              </Alert>
            ) : null}

            {/* Spec 0096 (AC-32): full width, one under the other, the action first. */}
            <div className="grid gap-2">
              <Button type="submit" size="xl" disabled={isSaving}>
                {isSaving ? <Spinner className="mr-2" label={t('common.saving')} /> : null}
                {isSaving ? t('common.saving') : t('common.save')}
              </Button>
              <Button type="button" variant="outline" size="xl" onClick={onClose} disabled={isSaving}>
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

// The 409's sentence: the other customer by name and phone when the list can find them (spec 0005).
async function clashMessage(typedPhone: string, conflictingCustomerId: string | undefined): Promise<ShownMessage> {
  const plain = keyMessage('customerDialog.phoneClash')
  const digits = phoneSearchDigits(typedPhone)
  if (!conflictingCustomerId || digits.length < 2) return plain
  try {
    const result = await listSavedCustomers({ q: digits, perPage: 50 })
    const other = result.items.find((item) => item.id === conflictingCustomerId)
    return other ? keyMessage('customerDialog.phoneClashNamed', { name: other.name, phone: other.phone }) : plain
  } catch {
    return plain
  }
}
