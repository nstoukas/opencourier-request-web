import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import type { PartnerDeliveryState } from '../manual-request/types'
import { cn } from '../../ui-shared-utils'

const LIST = '/manual-request/deliveries'

/** The address of each tab (spec 0097, AC-9). In progress is the bare one, so every older link lands there. */
export const TAB_HREF: Record<PartnerDeliveryState, string> = {
  open: LIST,
  ended: `${LIST}?show=finished`,
}

const TABS: { state: PartnerDeliveryState; labelKey: string }[] = [
  { state: 'open', labelKey: 'orders.tabOpen' },
  { state: 'ended', labelKey: 'orders.tabEnded' },
]

interface OrderTabsProps {
  current: PartnerDeliveryState
  // How many orders a search finds in each tab. Null while there is no search, or its answer is on the way.
  counts: Record<PartnerDeliveryState, number> | null
}

/** In progress and Finished. Links and not buttons: each tab has an address, so reload and the browser's Back keep it. */
export function OrderTabs({ current, counts }: OrderTabsProps) {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('orders.tabsLabel')} className="flex w-full rounded-lg bg-muted p-1 md:w-auto">
      {TABS.map(({ state, labelKey }) => (
        <Link
          key={state}
          href={TAB_HREF[state]}
          // Only the list changes: no jump to the top, and nothing for the server to prepare again.
          scroll={false}
          shallow
          aria-current={state === current ? 'page' : undefined}
          className={cn(
            'flex min-h-12 min-w-0 flex-1 flex-wrap items-center justify-center rounded-md px-2 text-center sm:px-4 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:flex-none',
            state === current ? 'bg-background font-semibold shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {t(labelKey)}
          {counts ? <span className="tabular-nums">&nbsp;({counts[state]})</span> : null}
        </Link>
      ))}
    </nav>
  )
}
