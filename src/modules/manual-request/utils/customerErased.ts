import type { TFunction } from 'i18next'
import type { PartnerDeliveryDto } from '../types'
import { formatLocationAddress } from './address'

// Spec 0078 (AC-5): who an order is for, in one line: the customer's name, or "Customer details erased" once the co-op's
// period has passed (the name is then an empty text). `Pick` takes only the two fields this reads. An older server does
// not send `customerErasedAt`, and then the name shows as before.
export function customerLine(order: Pick<PartnerDeliveryDto, 'customerErasedAt' | 'dropoff'>, t: TFunction): string {
  if (order.customerErasedAt) return t('orderPage.customerErased')
  return order.dropoff?.dropoffName ?? ''
}

// The address beside that name in the two lists, or null for "draw nothing". Of an erased order only the town is left,
// and with no town a dash would read as "none was given".
export function placeLine(order: Pick<PartnerDeliveryDto, 'customerErasedAt' | 'dropoff'>): string | null {
  if (!order.dropoff) return null
  // Row 325: the order page's own words. Most orders are stored with an empty `formattedAddress`, so reading that field
  // alone drew nothing.
  const address = formatLocationAddress(order.dropoff)
  return order.customerErasedAt && address === '—' ? null : address
}
