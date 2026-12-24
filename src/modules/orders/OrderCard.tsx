import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Button, Card } from '../../admin-web-components'
import { useFormat } from '../../i18n/useFormat'
import { orderCodeOf } from '../../utils/orderCode'
import { CancelOutcome } from '../cancel/CancelOutcome'
import { splitChargeNote, splitOutcomeLine } from '../legs/splitOutcome'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { customerLine, placeLine } from '../manual-request/utils/customerErased'
import { estimateShown } from '../manual-request/utils/orderTimes'
import { restaurantReferenceOf } from '../manual-request/utils/orderWords'
import { ReadyControls } from '../ready/ReadyControls'
import { OrderStatusBadge } from './OrderStatusBadge'

interface OrderCardProps {
  delivery: PartnerDeliveryDto
  // True while Edit fetches the whole order.
  editLoading: boolean
  // Why Edit could not open, until the next try.
  editError: string | null
  onEdit: () => void
  onCancel: () => void
  // Called after a ready tap went through, so the list is read again.
  onChanged: () => void
}

/** One order in My Orders (spec 0096, AC-5 and AC-6): the code, who it is for, what happened, and what can be done. */
export function OrderCard({ delivery, editLoading, editError, onEdit, onCancel, onChanged }: OrderCardProps) {
  const { t } = useTranslation()
  const format = useFormat()
  // An open order still has an estimate; an ended one can no longer be changed.
  const isOpen = estimateShown(delivery.status)
  const code = orderCodeOf(delivery.id)
  // Row 241 (test round F6): the restaurant's own reference; a quote id the system filled in is not shown.
  const reference = restaurantReferenceOf(delivery.orderReference, [delivery.quoteId, delivery.deliveryQuoteId])
  // Spec 0047 (AC-8): split at pickup, or left at the restaurant because it didn't fit one box.
  const splitLine = splitOutcomeLine(delivery, t)
  // Decision 11.10: what the split costs the restaurant, and why a cost reads 0.
  const splitNoteKey = splitLine ? splitChargeNote(delivery) : null
  const place = placeLine(delivery)

  return (
    // min-w-0 on a grid's child lets it be narrower than its longest word, so a long name breaks instead of widening the page.
    <Card className="flex min-w-0 flex-col gap-3 break-words p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Row 241 (test round F7): the order code the rider shows (spec 0021), not the full internal id. */}
        <h2 className="text-2xl font-bold">
          <span className="sr-only">{t('orderPage.orderCode')} </span>
          <span className="font-mono tracking-wide" data-testid="order-code">
            #{code}
          </span>
        </h2>
        <OrderStatusBadge order={delivery} />
      </div>

      {/* An erased order says so even without a drop off, which a server from before row 325 doesn't send (spec 0078). */}
      {delivery.dropoff || delivery.customerErasedAt ? (
        <div>
          <p className="font-medium">{customerLine(delivery, t)}</p>
          {place ? <p className="text-muted-foreground">{place}</p> : null}
        </div>
      ) : null}
      {reference ? <p className="break-all">{t('orders.referenceLine', { reference })}</p> : null}

      {splitLine ? (
        <div>
          <p className="font-medium" data-testid="split-outcome">
            {splitLine}
          </p>
          {splitNoteKey ? (
            <p className="text-sm text-muted-foreground" data-testid="split-charge-note">
              {t(splitNoteKey)}
            </p>
          ) : null}
        </div>
      ) : null}
      {/* Row 243 (test round F9): who asked for the cancel, and any charge with its reason. */}
      <CancelOutcome delivery={delivery} className="space-y-1" />

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span>{t('orders.cost', { amount: format.money(delivery.totalCost, delivery.currencyCode) })}</span>
        {isOpen && delivery.dropoffEta ? (
          <span>{t('orders.eta', { time: format.dateTime(delivery.dropoffEta) })}</span>
        ) : null}
        <span>{t('orders.created', { time: format.dateTime(delivery.createdAt) })}</span>
      </div>

      <ReadyControls
        deliveryId={delivery.id}
        order={{
          status: delivery.status,
          readyAt: delivery.readyAt,
          foodReadyAt: delivery.foodReadyAt,
          createdAt: delivery.createdAt,
          foodLeftShop: delivery.foodLeftShop,
        }}
        onChanged={onChanged}
        keepsFocus
      />

      {/* mt-auto keeps these at the card's bottom, so they line up in a row of cards. */}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        {/* asChild: the Button's look on the Link itself, so it stays one real link. */}
        <Button asChild variant="outline" size="xl" className="px-4">
          <Link href={`/manual-request/${delivery.id}/status`}>
            {t('orders.view')}
            {/* Twenty links called "View" say nothing in a screen reader's list of links; the code tells them apart. */}
            <span className="sr-only"> #{code}</span>
          </Link>
        </Button>
        {isOpen ? (
          <>
            {/* aria-disabled, not disabled, while the order loads: a button that is off loses the keyboard focus, and the
                dialog gives the focus back to the button that had it. */}
            <Button
              type="button"
              variant="outline"
              size="xl"
              className="px-4 aria-disabled:opacity-50"
              onClick={editLoading ? undefined : onEdit}
              aria-disabled={editLoading}
            >
              {editLoading ? t('common.loading') : t('orders.edit')}
            </Button>
            <Button type="button" variant="outline" size="xl" className="px-4" onClick={onCancel}>
              {t('orders.cancel')}
            </Button>
          </>
        ) : null}
      </div>
      {editError ? (
        <p role="alert" className="text-destructive">
          {editError}
        </p>
      ) : null}
    </Card>
  )
}
