import { useTranslation } from 'react-i18next'
import { StatusBadge } from '../../admin-web-components'
import { orderCodeOf } from '../../utils/orderCode'
import { legLabel } from '../manual-request/utils/legs'
import type { PartnerDeliveryDto } from '../manual-request/types'

/**
 * The page's h1 (spec 0096, AC-11): "Order #CODE", the code large enough to match the bag at a glance (spec 0021, AC-10).
 * It shows from the address alone, so it is there while the order loads. The full internal id is never shown (row 241).
 */
export function OrderHeading({ deliveryId, order }: { deliveryId: string; order: PartnerDeliveryDto | undefined }) {
  const { t } = useTranslation()
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        {/* tabIndex -1: it can take the focus from code when the button that held it is gone (focusPageHeading). */}
        <h1 tabIndex={-1} className="outline-none">
          <span className="block text-muted-foreground">{t('orderPage.order')}</span>{' '}
          {deliveryId ? (
            <span className="block font-mono text-5xl font-bold tracking-wide" data-testid="order-code">
              #{orderCodeOf(deliveryId)}
            </span>
          ) : null}
        </h1>
        {order ? <StatusBadge status={order.status} /> : null}
      </div>
      {/* Spec 0046 (AC-6): which leg this is. */}
      {order?.legNumber && order.legCount ? (
        <p className="font-medium" data-testid="leg-label">
          {legLabel(order.legNumber, order.legCount, t)}
        </p>
      ) : null}
    </div>
  )
}
