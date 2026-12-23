import { useTranslation } from 'react-i18next'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { riderLine } from '../manual-request/utils/riderLine'
import { OrderSection } from './OrderSection'
import { PhoneLink } from './PhoneLink'

/** Who carries the order (spec 0096, AC-17). No vehicle: all are mopeds. */
export function OrderRider({ order }: { order: PartnerDeliveryDto }) {
  const { t } = useTranslation()
  const rider = order.courier
  return (
    <OrderSection title={t('orderPage.rider')}>
      {rider ? (
        <>
          <p className="font-medium">{riderLine(order, t)}</p>
          {rider.phoneNumber ? <PhoneLink number={rider.phoneNumber} /> : null}
        </>
      ) : (
        <p className="text-muted-foreground">{riderLine(order, t)}</p>
      )}
    </OrderSection>
  )
}
