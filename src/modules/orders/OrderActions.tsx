import { useTranslation } from 'react-i18next'
import { ChatCircle } from '@phosphor-icons/react'
import { Button } from '../../admin-web-components'
import { useDispatchChat } from '../chat/dispatchChat'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { legLabel } from '../manual-request/utils/legs'
import { estimateShown } from '../manual-request/utils/orderTimes'
import { ReadyControls } from '../ready/ReadyControls'
import { useFocusAfterAction } from './useFocusAfterAction'

interface OrderActionsProps {
  order: PartnerDeliveryDto
  // Spec 0046 (cross check 9): the order's other open legs, so Food ready and "+ minutes" apply to all of them.
  otherLegs: PartnerDeliveryDto[]
  // False on a leg's page until its order's legs were read once: a tap before then would move this leg
  // alone (agy's review of row 10). Always true for a single delivery.
  legsLoaded: boolean
  // Called after a ready tap was answered, so the page reads the order again.
  onChanged: () => void
  onEdit: () => void
  onCancel: () => void
  focus: ReturnType<typeof useFocusAfterAction>
}

/** The buttons that fit the moment (spec 0096, AC-14). */
export function OrderActions({ order, otherLegs, legsLoaded, onChanged, onEdit, onCancel, focus }: OrderActionsProps) {
  const { t } = useTranslation()
  const chat = useDispatchChat()
  const isOpen = estimateShown(order.status)
  // The server refuses a new reference on a leg, and the legs share their notes, so a leg has no Edit.
  const isLeg = Boolean(order.legCount)

  return (
    <div className="space-y-4" onClickCapture={focus.onClickCapture} data-testid="order-actions">
      {/* Spec 0023 (AC-8): the ready promise and its buttons. */}
      {legsLoaded ? (
        <ReadyControls
          deliveryId={order.id}
          order={{
            status: order.status,
            readyAt: order.readyAt,
            foodReadyAt: order.foodReadyAt,
            createdAt: order.createdAt,
            foodLeftShop: order.foodLeftShop,
          }}
          onChanged={() => {
            focus.onActed()
            onChanged()
          }}
          otherLegs={otherLegs.map((leg) => ({
            id: leg.id,
            readyAt: leg.readyAt,
            legLabel: legLabel(leg.legNumber ?? 0, leg.legCount ?? 0, t),
          }))}
        />
      ) : (
        <p className="text-muted-foreground" data-testid="ready-waiting-for-legs">
          {t('orderPage.readyWaitsForLegs')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {isOpen && !isLeg ? (
          <Button type="button" variant="outline" size="xl" className="px-4" onClick={onEdit}>
            {t('orders.edit')}
          </Button>
        ) : null}
        {isOpen ? (
          <Button type="button" variant="outline" size="xl" className="px-4" onClick={onCancel}>
            {t('cancel.confirm')}
          </Button>
        ) : null}
        {/* Spec 0096 (AC-15): the chat panel opens with this order attached. */}
        <Button
          type="button"
          variant="outline"
          size="xl"
          className="px-4"
          onClick={() => chat.open({ deliveryId: order.id })}
        >
          <ChatCircle className="mr-2" />
          {t('orderPage.messageDispatch')}
        </Button>
      </div>
    </div>
  )
}
