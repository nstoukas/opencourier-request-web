import { useTranslation } from 'react-i18next'
import { Badge, StatusBadge } from '../../admin-web-components'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { foodLeftEarlier } from '../manual-request/utils/orderSteps'

/** An order's status badge. Row 348: "Changing rider", not "Rider coming", when another rider takes over food that already left. */
export function OrderStatusBadge({ order }: { order: Pick<PartnerDeliveryDto, 'status' | 'foodLeftShop'> }) {
  const { t } = useTranslation()
  if (!foodLeftEarlier(order.status, order.foodLeftShop)) return <StatusBadge status={order.status} />
  return (
    // The same look as StatusBadge gives an order under way.
    <Badge variant="secondary" className="shrink-0 whitespace-nowrap text-sm" data-status={order.status}>
      {t('status.changingRider')}
    </Badge>
  )
}
