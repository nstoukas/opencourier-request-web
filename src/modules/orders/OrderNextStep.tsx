import { useTranslation } from 'react-i18next'
import { useFormat } from '../../i18n/useFormat'
import { orderCodeOf } from '../../utils/orderCode'
import { CancelOutcome } from '../cancel/CancelOutcome'
import { splitChargeNote, splitOutcomeLine } from '../legs/splitOutcome'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { isBeforePickup, nextSentenceKey } from '../manual-request/utils/orderSteps'
import { estimateShown } from '../manual-request/utils/orderTimes'

/** What happens next, in one sentence, and what explains it (spec 0096, AC-12). */
export function OrderNextStep({ order }: { order: PartnerDeliveryDto }) {
  const { t } = useTranslation()
  const format = useFormat()
  const sentenceKey = nextSentenceKey(order.status, order.foodLeftShop, Boolean(order.foodReadyAt))
  // Spec 0047: split at pickup, or left because it didn't fit one box.
  const splitLine = splitOutcomeLine(order, t)
  // Decision 11.10: what the split costs the restaurant, and why a leg the split made reads cost 0.
  const splitNoteKey = splitChargeNote(order)
  const riderReport = order.undeliverableReason?.trim()

  return (
    <div className="space-y-2 break-words">
      {/* The box stays when there is no sentence: a screen reader reads out only a change inside a box it already knew. */}
      <div role="status">
        {sentenceKey ? (
          <p className="text-xl font-semibold" data-testid="next-sentence">
            {t(sentenceKey, { code: orderCodeOf(order.id) })}
          </p>
        ) : null}
      </div>
      {isBeforePickup(order.status) && !order.foodLeftShop ? <p>{t('orderSteps.writeCode')}</p> : null}

      {/* Row 243: who asked for the cancel, and any charge with its reason. At any status, because an admin can move a
          cancelled order to Failed and the charge stays. */}
      <CancelOutcome delivery={order} className="space-y-1" />
      {/* A rider can report a problem at any status, so this does not say the order was not delivered. */}
      {riderReport ? <p data-testid="rider-report">{t('orderPage.riderReport', { reason: riderReport })}</p> : null}

      {splitLine ? (
        <p className="font-medium" data-testid="split-outcome">
          {splitLine}
        </p>
      ) : null}
      {splitNoteKey ? (
        <p className="text-sm text-muted-foreground" data-testid="split-charge-note">
          {t(splitNoteKey)}
        </p>
      ) : null}

      {estimateShown(order.status) && order.dropoffEta ? (
        <p className="text-muted-foreground">{t('orders.eta', { time: format.dateTime(order.dropoffEta) })}</p>
      ) : null}
    </div>
  )
}
