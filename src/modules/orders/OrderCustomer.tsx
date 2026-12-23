import { useTranslation } from 'react-i18next'
import { DetailList } from '../../admin-web-components'
import type { PartnerDeliveryDropoffDto, PartnerDeliveryDto } from '../manual-request/types'
import { customerLine, placeLine } from '../manual-request/utils/customerErased'
import { noteChangedSinceSent, restaurantNoteOf } from '../manual-request/utils/orderForm'
import { OrderSection } from './OrderSection'
import { PhoneLink } from './PhoneLink'

// Everything held about the customer. A field with nothing in it is left out (spec 0096, AC-18).
function CustomerDetails({ dropoff, place }: { dropoff: PartnerDeliveryDropoffDto; place: string | null }) {
  const { t } = useTranslation()
  const name = dropoff.dropoffName?.trim()
  const business = dropoff.dropoffBusinessName?.trim()
  // Row 241 (test round F5): the note as the restaurant wrote it, without the "Floor: · Doorbell:" line the stored
  // note keeps for admin (floor and doorbell have their own rows).
  const note = restaurantNoteOf(dropoff.dropoffNotes, dropoff.dropoffFloor, dropoff.dropoffDoorbell).trim()
  const firstNote = dropoff.dropoffSellerNotes?.trim() ?? ''
  // Row 241 review: the first note is shown again only when an edit changed the note, not when sending only cut it
  // to fit behind the floor line. The rider also sees the first one, so the restaurant sees both notes the rider has.
  const noteEdited = noteChangedSinceSent(
    dropoff.dropoffNotes,
    firstNote,
    dropoff.dropoffFloor,
    dropoff.dropoffDoorbell,
  )
  const details = [
    { label: t('orderPage.floor'), value: dropoff.dropoffFloor?.trim() },
    { label: t('orderPage.doorbell'), value: dropoff.dropoffDoorbell?.trim() },
    { label: t('orderPage.note'), value: note },
    { label: t('orderPage.sellerNotes'), value: noteEdited ? firstNote : '' },
  ].filter((detail) => detail.value)

  return (
    <>
      <div>
        {/* Before row 140 this app copied the customer's name into the business name. Such a copy is not shown twice. */}
        {business && business !== name ? <p className="font-medium">{business}</p> : null}
        {name ? <p className="font-medium">{name}</p> : null}
        {place ? <p>{place}</p> : null}
      </div>
      {dropoff.dropoffPhoneNumber ? <PhoneLink number={dropoff.dropoffPhoneNumber} /> : null}
      {details.length > 0 ? <DetailList className="text-base" items={details} /> : null}
    </>
  )
}

/** Who the order is for. */
export function OrderCustomer({ order }: { order: PartnerDeliveryDto }) {
  const { t } = useTranslation()
  const address = placeLine(order)
  // A dash stands for "no address stored", and an empty field is left out here.
  const place = address === '—' ? null : address
  return (
    <OrderSection title={t('orderPage.customer')}>
      {order.customerErasedAt ? (
        // Spec 0078 (AC-5): one line says the details were erased, and only the town is left of the address.
        <>
          <p className="font-medium">{customerLine(order, t)}</p>
          {place ? <p>{place}</p> : null}
        </>
      ) : order.dropoff ? (
        <CustomerDetails dropoff={order.dropoff} place={place} />
      ) : (
        <p className="text-muted-foreground">{t('orderPage.noDropoff')}</p>
      )}
    </OrderSection>
  )
}
