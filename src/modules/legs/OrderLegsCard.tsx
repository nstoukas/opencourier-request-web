import React from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Button, Card } from '../../admin-web-components'
import { HistoryItem, absentLegNumbers, legLabel, legsToCancel } from '../manual-request/utils/legs'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { customerLine, placeLine } from '../manual-request/utils/customerErased'
import { useFormat } from '../../i18n/useFormat'
import { ReadyControls } from '../ready/ReadyControls'
import { OrderStatusBadge } from '../orders/OrderStatusBadge'
import { CancelOutcome } from '../cancel/CancelOutcome'
import { LEFT_UNSPLIT_TEXT, SPLIT_CHARGE_NOTE, splitOutcomeLine } from './splitOutcome'
import { orderCodeOf } from '../../utils/orderCode'

const ENDED = new Set(['DROPPED_OFF', 'CANCELED', 'FAILED'])

// Who the order is for and where, the same on every leg. Spec 0078 (AC-5): each leg is erased on its own night, so one
// erased leg is enough to say so. A server from before row 325 sends no drop off, so it is said even without one.
function LegsCustomer({ legs }: { legs: PartnerDeliveryDto[] }) {
  const { t } = useTranslation()
  const leg = legs.find((each) => each.customerErasedAt) ?? legs[0]
  if (!leg.dropoff && !leg.customerErasedAt) return null
  const place = placeLine(leg)
  return (
    <div>
      <p className="font-medium">{customerLine(leg, t)}</p>
      {place ? <p className="text-muted-foreground">{place}</p> : null}
    </div>
  )
}

/**
 * Spec 0046 (AC-6): one order sent as legs, as one card in the order history. Each leg with its status and a
 * link to its page; a leg this page does not hold says so and points to the order page, which knows whether
 * it was never sent (it may only be on another page of the list) and offers Retry there (cross check 4);
 * the ready buttons apply to every open leg (cross check 9); Cancel all cancels each leg. Both only when
 * every leg is here; otherwise the order page offers them.
 */
export function OrderLegsCard({
  order,
  onChanged,
  onCancelAll,
}: {
  order: Extract<HistoryItem, { kind: 'order' }>
  onChanged: () => void
  // The page asks who wants the cancel: its dialog shows each box's answer after this card has left the list (spec 0097).
  onCancelAll: (legs: PartnerDeliveryDto[]) => void
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const first = order.legs[0]
  const open = order.legs.filter((leg) => !ENDED.has(leg.status))
  // Row 348: the ready buttons are for the boxes still in the shop. With none left there, the line only says when it was ready.
  const inShop = open.filter((leg) => !leg.foodLeftShop)
  const readyLegs = inShop.length > 0 ? inShop : open
  const toCancel = legsToCancel(order.legs)
  const total = order.legs.reduce((sum, leg) => sum + (leg.totalCost ?? 0), 0)
  const missing = absentLegNumbers(order.legCount, order.legs)
  // Spec 0047 (AC-10): an order a rider found too big for one box, split by dispatch at pickup.
  const splitLine = order.legs.some((leg) => leg.splitOutcome === 'SPLIT')
    ? splitOutcomeLine({ splitOutcome: 'SPLIT', legCount: order.legCount }, t)
    : null

  return (
    // The same shape as OrderCard; its codes stand on the legs, one per box.
    <Card data-testid="order-legs-card" className="flex min-w-0 flex-col gap-3 break-words p-4">
      <h2 className="text-xl font-semibold">{t('orderLegs.cardTitle', { count: order.legCount })}</h2>
      <LegsCustomer legs={order.legs} />
      {splitLine ? (
        <>
          <p className="font-medium" data-testid="split-outcome">
            {splitLine}
          </p>
          {/* Decision 11.10: what the split costs the restaurant (the order's cost below leaves it out). */}
          <p className="text-sm text-muted-foreground" data-testid="split-charge-note">
            {t(SPLIT_CHARGE_NOTE)}
          </p>
        </>
      ) : null}
      <ul className="divide-y border-y">
        {order.legs.map((leg) => (
          <li key={leg.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
            {/* Row 241: each leg is its own delivery with its own code, the one its rider shows (spec 0021). */}
            <div>
              <span className="block font-mono text-lg font-bold tracking-wide" data-testid="leg-order-code">
                #{orderCodeOf(leg.id)}
              </span>
              <span className="text-sm text-muted-foreground">{legLabel(leg.legNumber ?? 0, order.legCount, t)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3">
              <OrderStatusBadge order={leg} />
              <Link href={`/manual-request/${leg.id}/status`} className="inline-flex min-h-12 items-center underline">
                {t('orders.view')}
                <span className="sr-only"> #{orderCodeOf(leg.id)}</span>
              </Link>
            </div>
            {/* Row 11 review: a leg the rider left because it didn't fit one box says so on its own line. */}
            {leg.splitOutcome === 'LEFT' ? (
              <span className="basis-full text-muted-foreground" data-testid="split-outcome-left">
                {t(LEFT_UNSPLIT_TEXT)}
              </span>
            ) : null}
            {/* Row 243: a cancelled leg says who asked, and its own charge if it had one. */}
            <CancelOutcome delivery={leg} className="basis-full space-y-1" />
          </li>
        ))}
        {missing.map((legNumber) => (
          <li key={`missing-${legNumber}`} className="flex flex-wrap items-center gap-x-2 py-2 text-muted-foreground">
            {t('orderLegs.notInList', { leg: legLabel(legNumber, order.legCount, t) })}{' '}
            <Link href={`/manual-request/${first.id}/status`} className="inline-flex min-h-12 items-center underline">
              {t('orderLegs.openTheOrder')}
            </Link>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span>{t('orders.cost', { amount: format.money(total, first.currencyCode) })}</span>
        <span>{t('orders.created', { time: format.dateTime(first.createdAt) })}</span>
      </div>

      {/* agy's review of row 10: with a leg missing from this list (it may be on another page of it), the
          ready buttons and Cancel all would act on the legs here only, and a live leg left out would still
          be dispatched, paying its rider and charging the restaurant for an order it meant to cancel. The
          order page reads every leg, so both are offered there instead. */}
      {missing.length > 0 && (open.length > 0 || toCancel.length > 0) ? (
        <p data-testid="order-legs-open-order">
          {/* Trans drops the text of a Next Link (seen in row 47's tests), so the sentence is split at the [link] marker:
              the words before and after come from the translation, the link label is its own key. */}
          {(() => {
            const [before, after = ''] = t('orderLegs.openOrderToChange').split('[link]')
            return (
              <>
                {before}
                <Link href={`/manual-request/${first.id}/status`} className="underline">
                  {t('orderLegs.openOrderLink')}
                </Link>
                {after}
              </>
            )
          })()}
        </p>
      ) : null}

      {missing.length === 0 && open.length > 0 ? (
        <ReadyControls
          deliveryId={readyLegs[0].id}
          order={{
            status: readyLegs[0].status,
            readyAt: readyLegs[0].readyAt,
            foodReadyAt: readyLegs[0].foodReadyAt,
            createdAt: readyLegs[0].createdAt,
            foodLeftShop: readyLegs[0].foodLeftShop,
          }}
          onChanged={onChanged}
          keepsFocus
          otherLegs={readyLegs.slice(1).map((leg) => ({
            id: leg.id,
            readyAt: leg.readyAt,
            legLabel: legLabel(leg.legNumber ?? 0, order.legCount, t),
          }))}
        />
      ) : null}

      {missing.length === 0 && toCancel.length > 0 ? (
        <div className="mt-auto pt-1">
          <Button type="button" variant="outline" size="xl" className="px-4" onClick={() => onCancelAll(toCancel)}>
            {t('orderLegs.cancelAll')}
          </Button>
        </div>
      ) : null}
    </Card>
  )
}
