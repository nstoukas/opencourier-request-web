import React from 'react'
import { formatDistanceToNow } from 'date-fns'
// date-fns' own Greek and British English words for "3 days ago".
import { el as dateFnsGreek, enGB as dateFnsEnglish } from 'date-fns/locale'
import { useTranslation } from 'react-i18next'
import { PencilSimple, Trash } from '@phosphor-icons/react'
import { Button } from '../../../admin-web-components'
import type { SavedCustomer } from '../types'
import { customerStreet } from '../utils/fields'
import { useFormat } from '../../../i18n/useFormat'

interface CustomerCardProps {
  customer: SavedCustomer
  onEdit: (customer: SavedCustomer) => void
  onDelete: (customer: SavedCustomer) => void
}

/** One row of the Customers page (spec 0096, AC-26): name, phone, street and when an order last used the customer. */
export function CustomerCard({ customer, onEdit, onDelete }: CustomerCardProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const locale = format.language === 'el' ? dateFnsGreek : dateFnsEnglish

  return (
    <div className="flex items-center gap-2 py-3">
      {/* min-w-0 lets this side be narrower than its longest word, so a long name or street breaks onto a new line. */}
      <div className="min-w-0 flex-1 break-words">
        <h2 className="font-semibold">{customer.name}</h2>
        <p>
          {/* inline-block: the phone moves to the next line whole, and only one wider than the row breaks. */}
          <span className="inline-block max-w-full">{customer.phone}</span>
          {' · '}
          <span>{customerStreet(customer)}</span>
        </p>
        <p className="text-muted-foreground">
          {/* Row 245: lastUsedAt is null until an order uses the customer, so one added by hand
              reads "not used yet" instead of "used less than a minute ago". */}
          {customer.lastUsedAt === null ? (
            <span>{t('customers.notUsedYet')}</span>
          ) : (
            // <time> gives the exact moment to assistive tech and tools; the text is the friendly form.
            <time dateTime={customer.lastUsedAt}>
              {t('customers.usedAgo', {
                ago: formatDistanceToNow(new Date(customer.lastUsedAt), { addSuffix: true, locale }),
              })}
            </time>
          )}
        </p>
        {customer.pinMovedByRiderAt ? (
          // Row 99: a rider stood at the door and moved the pin there (spec 0016). The restaurant sees
          // it, and setting a different point itself clears it.
          <p className="text-sm text-muted-foreground" data-testid="pin-moved-by-rider">
            {t('customers.pinMovedByRider')}{' '}
            <time dateTime={customer.pinMovedByRiderAt}>{format.dateTime(customer.pinMovedByRiderAt)}</time>
          </p>
        ) : null}
      </div>
      {/* Two 48 px buttons with an icon each: the aria-label is the name a screen reader says, and says whose. */}
      <div className="flex shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-xl"
          onClick={() => onEdit(customer)}
          aria-label={t('customers.editNamed', { name: customer.name })}
        >
          <PencilSimple className="size-5" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xl"
          onClick={() => onDelete(customer)}
          aria-label={t('customers.deleteNamed', { name: customer.name })}
        >
          <Trash className="size-5 text-destructive" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
