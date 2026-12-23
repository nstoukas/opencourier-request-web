import type { TFunction } from 'i18next'
import type { PartnerDeliveryDto } from '../types'
import { estimateShown } from './orderTimes'

/** The rider's name, "Assigned" for a rider with no name on file, or whether one may still come. Never the internal id. */
export function riderLine(order: Pick<PartnerDeliveryDto, 'courier' | 'status'>, t: TFunction): string {
  if (!order.courier) return estimateShown(order.status) ? t('orderLegs.noRiderYet') : t('orderPage.noRider')
  const name = [order.courier.firstName, order.courier.lastName].filter(Boolean).join(' ').trim()
  return name || t('orderPage.assigned')
}
