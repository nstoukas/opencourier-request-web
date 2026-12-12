import { useTranslation } from 'react-i18next'
import { useFormat } from '../../i18n/useFormat'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { cancelCharge, cancelChargeKey, cancelledByKey } from './cancelOutcome'

/**
 * Row 243: who asked for a cancel and, when there was one, the charge with its reason. Renders nothing for an order
 * that was not cancelled, and no charge line when `partnerCharge` is null or absent.
 */
export function CancelOutcome({
  delivery,
  className,
}: {
  delivery: Pick<PartnerDeliveryDto, 'cancelledBy' | 'splitOutcome' | 'partnerCharge'>
  className?: string
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const whoKey = cancelledByKey(delivery)
  const charge = cancelCharge(delivery)
  if (!whoKey && !charge) return null
  return (
    <div className={className} data-testid="cancel-outcome">
      {whoKey ? (
        <p className="text-sm font-medium" data-testid="cancelled-by">
          {t(whoKey)}
        </p>
      ) : null}
      {charge ? (
        <p className="text-sm text-muted-foreground" data-testid="cancel-charge">
          {t(cancelChargeKey(charge), { amount: format.money(charge.amount, charge.currencyCode) })}
        </p>
      ) : null}
    </div>
  )
}
