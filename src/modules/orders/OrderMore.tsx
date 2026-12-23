import { useTranslation } from 'react-i18next'
import { CaretDown } from '@phosphor-icons/react'
import { DetailList, type DetailListItem } from '../../admin-web-components'
import { useFormat } from '../../i18n/useFormat'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { formatLocationAddress } from '../manual-request/utils/address'
import { dropoffAskedAt } from '../manual-request/utils/orderTimes'
import { deliverableActionText, undeliverableActionText } from '../manual-request/utils/orderWords'

/** What a person looks up rarely (spec 0096, AC-20). `<details>` is the browser's own box that opens with a tap. */
export function OrderMore({ order }: { order: PartnerDeliveryDto }) {
  const { t } = useTranslation()
  const format = useFormat()
  const pickup = order.pickup
  const contact = [pickup?.pickupName, pickup?.pickupPhoneNumber].filter(Boolean).join(', ')
  // Row 241 (test round F8): the address only. The map point's coordinates are for the system.
  const address = formatLocationAddress(pickup)
  // A dash stands for "no address stored".
  const pickupPlace = [pickup?.pickupBusinessName, address === '—' ? null : address].filter(Boolean).join(', ')
  // The pickup note is erased with the customer: it can name them.
  const pickupNote = pickup ? (order.customerErasedAt ? t('orderPage.customerErased') : pickup.pickupNotes?.trim()) : ''
  // Row 242: once delivered, this field holds the delivery moment, which the steps show.
  const timeAsked = dropoffAskedAt(order.status, order.dropoffReadyAt)

  // A line whose value is empty is left out.
  const optional: DetailListItem[] = [
    { label: t('orderPage.pickup'), value: pickupPlace },
    { label: t('orderPage.pickupContact'), value: contact },
    { label: t('orderPage.pickupNote'), value: pickupNote },
    { label: t('orderPage.pickupDeadline'), value: order.pickupDeadlineAt && format.dateTime(order.pickupDeadlineAt) },
    { label: t('orderPage.dropoffAsked'), value: timeAsked && format.dateTime(timeAsked) },
    { label: t('orderPage.dropoffDeadline'), value: order.dropoffDeadlineAt && format.dateTime(order.dropoffDeadlineAt) },
    // Row 241 (test round F5): the backend's codes ("RETURN") in words.
    {
      label: t('orderPage.undeliverableAction'),
      value: order.undeliverableAction && undeliverableActionText(order.undeliverableAction, t),
    },
    // Nothing in the co-op sets these two. An order a restaurant's own system sent through the API can.
    {
      label: t('orderPage.deliverableAction'),
      value:
        order.deliverableAction && order.deliverableAction !== 'MEET_AT_DOOR'
          ? deliverableActionText(order.deliverableAction, t)
          : '',
    },
    { label: t('orderPage.requiresId'), value: order.requiresId ? t('orderPage.yes') : '' },
  ]
  // These notes come from a restaurant's own system through the API. Only text is shown, never raw data.
  const ownNotes = (order.customerNotes ?? []).filter(
    (note): note is string => typeof note === 'string' && note.trim() !== '',
  )

  return (
    // `group` lets the arrow below turn when the box is open (`group-open:`).
    <details className="group min-w-0 break-words border-y" data-testid="order-more">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-md font-semibold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        {t('orderPage.more')}
        <CaretDown className="size-5 shrink-0 group-open:rotate-180" />
      </summary>
      <div className="space-y-4 pb-4 pt-2">
        <DetailList
          className="text-base"
          items={[
            { label: t('orderPage.placed'), value: format.dateTime(order.createdAt) },
            { label: t('orderPage.fee'), value: format.money(order.fee ?? null, order.currencyCode) },
            {
              label: t('orderPage.courierCompensation'),
              value: format.money(order.totalCompensation ?? null, order.currencyCode),
            },
            ...optional.filter((line) => line.value),
          ]}
        />
        {ownNotes.length > 0 ? (
          <div className="space-y-1">
            <h3 className="font-semibold">{t('orderPage.customerNotes')}</h3>
            <ul className="space-y-1" data-testid="customer-notes">
              {ownNotes.map((note, index) => (
                <li key={`${index}-${note}`}>{note}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </details>
  )
}
