import { useTranslation } from 'react-i18next'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { estimateShown } from '../manual-request/utils/orderTimes'
import { OrderSection } from './OrderSection'
import { PhoneLink } from './PhoneLink'

/** Who carries the order (spec 0096, AC-17). No vehicle: all are mopeds. */
export function OrderRider({ order }: { order: PartnerDeliveryDto }) {
  const { t } = useTranslation()
  const rider = order.courier
  const name = [rider?.firstName, rider?.lastName].filter(Boolean).join(' ').trim()
  return (
    <OrderSection title={t('orderPage.rider')}>
      {rider ? (
        <>
          {/* Row 241 (test round F8): never the rider's internal id. A rider with no name on file reads "Assigned". */}
          <p className="font-medium">{name || t('orderPage.assigned')}</p>
          {rider.phoneNumber ? <PhoneLink number={rider.phoneNumber} /> : null}
        </>
      ) : (
        <p className="text-muted-foreground">
          {estimateShown(order.status) ? t('orderLegs.noRiderYet') : t('orderPage.noRider')}
        </p>
      )}
    </OrderSection>
  )
}
