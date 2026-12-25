import { useTranslation } from 'react-i18next'
import { useFormat } from '../../i18n/useFormat'
import { serverNow } from '../../utils/serverClock'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { cancelCharge, cancelChargeKey, cancelledByKey, returnedFoodKey, takenBackCharge } from './cancelOutcome'

/**
 * Row 243: who asked for a cancel and, when there was one, the charge with its reason. Between them, what happened to
 * food a rider had already picked up (row 386). Renders nothing for an order that was not cancelled, and no charge line
 * when `partnerCharge` is null or absent. A charge the co-op took back says so in its place (spec 0110, AC-16).
 */
export function CancelOutcome({
  delivery,
  className,
}: {
  delivery: Pick<
    PartnerDeliveryDto,
    | 'cancelledBy'
    | 'splitOutcome'
    | 'partnerCharge'
    | 'waivedCharge'
    | 'cancelledFromStatus'
    | 'cancelledAt'
    | 'foodOutcome'
  >
  className?: string
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const whoKey = cancelledByKey(delivery)
  const charge = cancelCharge(delivery)
  const takenBack = takenBackCharge(delivery)
  const foodKey = returnedFoodKey(delivery, serverNow())
  if (!whoKey && !charge && !takenBack && !foodKey) return null
  return (
    <div className={className} data-testid="cancel-outcome">
      {whoKey ? (
        <p className="font-medium" data-testid="cancelled-by">
          {t(whoKey)}
        </p>
      ) : null}
      {/* role="status": a screen reader says the new sentence when the page reads the answer by itself. */}
      {foodKey ? (
        <p role="status" data-testid="returned-food">
          {t(foodKey)}
        </p>
      ) : null}
      {charge ? (
        <p className="text-sm text-muted-foreground" data-testid="cancel-charge">
          {t(cancelChargeKey(charge), { amount: format.money(charge.amount, charge.currencyCode) })}
        </p>
      ) : null}
      {takenBack ? (
        <p className="text-sm text-muted-foreground" data-testid="cancel-charge-taken-back">
          {t('cancelOutcome.takenBack', { amount: format.money(takenBack.amount, takenBack.currencyCode) })}
        </p>
      ) : null}
    </div>
  )
}
