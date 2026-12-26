import { useTranslation } from 'react-i18next'
import { Badge, DetailList } from '../../admin-web-components'
import { useFormat } from '../../i18n/useFormat'
import { cancelCharge, takenBackCharge } from '../cancel/cancelOutcome'
import type { PartnerDeliveryDto, PartnerDeliveryOrderItemDto } from '../manual-request/types'
import { harshWeatherLine } from '../manual-request/utils/harshWeather'
import { isPlaceholderOnly } from '../manual-request/utils/orderItems'
import { restaurantReferenceOf } from '../manual-request/utils/orderWords'
import { OrderSection } from './OrderSection'

// An item's box size in the reader's language (the order form's words). An unknown code shows as it is.
const SIZE_KEYS: Record<string, string> = { SMALL: 'form.sizeSmall', MEDIUM: 'form.sizeMedium', LARGE: 'form.sizeLarge' }

function ItemList({ items }: { items: PartnerDeliveryOrderItemDto[] }) {
  const { t } = useTranslation()
  // Row 243 (test round F9): an order sent with no items carries the API's English placeholder. It reads as "No items
  // listed" in the reader's language, keeping the size.
  const noItemsListed = isPlaceholderOnly(items)
  return (
    <ul className="divide-y border-y">
      {items.map((item, index) => {
        const size = item.size ? (SIZE_KEYS[item.size] ? t(SIZE_KEYS[item.size]) : item.size) : null
        const facts = [noItemsListed ? null : `×${item.quantity}`, size].filter(Boolean).join(' · ')
        return (
          <li key={`${item.name}-${index}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className={noItemsListed ? 'text-muted-foreground' : 'min-w-0 font-medium'}>
                {noItemsListed ? t('items.noneListed') : item.name}
              </span>
              {/* Spec 0028: the restaurant's mark, so it sees what the rider will see first. */}
              {item.kind === 'DRINK' || item.kind === 'SIDE' ? (
                <Badge className="text-sm">{item.kind === 'DRINK' ? t('items.drink') : t('items.side')}</Badge>
              ) : null}
            </div>
            <span className="text-muted-foreground">{facts}</span>
          </li>
        )
      })}
    </ul>
  )
}

// Spec 0112 (AC-11, AC-19): "all of it to the rider" is only said when it is true. The rider of a cancelled order gets the
// supplement only when the restaurant was charged the whole price, also when that charge was taken back later.
// This holds while a cancelled job is paid in full; if the co-op lowers that share, the server has to say it instead.
function riderGetsSupplement(order: PartnerDeliveryDto): boolean {
  if (order.status !== 'CANCELED' && order.status !== 'FAILED') return true
  const charge = cancelCharge(order) ?? takenBackCharge(order)
  return charge !== null && charge.amount === order.totalCost
}

/** What was ordered and what it costs (spec 0096, AC-19). */
export function OrderContents({ order }: { order: PartnerDeliveryDto }) {
  const { t } = useTranslation()
  const format = useFormat()
  const items = order.orderItems ?? []
  // Row 241 (test round F6, F8): the restaurant's own reference, under its own label. A quote id the system filled in is
  // not shown, nor any other id of the system's: the restaurant names an order by its code or its reference.
  const reference = restaurantReferenceOf(order.orderReference, [order.quoteId, order.deliveryQuoteId])
  const cost = format.money(order.totalCost, order.currencyCode)
  const weatherLine = riderGetsSupplement(order)
    ? harshWeatherLine(order.weatherFee, order.currencyCode, t, format)
    : null
  return (
    <OrderSection title={t('orderPage.order')}>
      {order.customerErasedAt ? (
        // The items are erased with the customer: a restaurant can write a name in them.
        <p className="text-muted-foreground">{t('orderPage.customerErased')}</p>
      ) : items.length > 0 ? (
        <ItemList items={items} />
      ) : null}
      <DetailList
        className="text-base"
        items={[
          { label: t('orderPage.orderTotal'), value: format.money(order.orderTotalValue ?? null, order.currencyCode) },
          // The list keeps line breaks, so the harsh weather part stands under the cost (spec 0112, AC-19).
          { label: t('orderPage.deliveryCost'), value: weatherLine ? `${cost}\n${weatherLine}` : cost },
          // `...(cond ? [item] : [])` adds the line only when the condition holds, and nothing otherwise.
          ...(reference ? [{ label: t('orderPage.orderReference'), value: reference }] : []),
        ]}
      />
    </OrderSection>
  )
}
