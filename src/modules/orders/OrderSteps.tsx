import { useTranslation } from 'react-i18next'
import { Check, X } from '@phosphor-icons/react'
import { useFormat } from '../../i18n/useFormat'
import { cn } from '../../ui-shared-utils'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { orderSteps, type OrderStepState } from '../manual-request/utils/orderSteps'
import { OrderSection } from './OrderSection'

// What a screen reader hears after a step's name. A step still to come says nothing more.
const STATE_WORDS: Partial<Record<OrderStepState, { labelKey: string }>> = {
  done: { labelKey: 'orderSteps.stateDone' },
  current: { labelKey: 'orderSteps.stateNow' },
  failed: { labelKey: 'orderSteps.stateFailed' },
}

const MARKER_LOOK: Record<OrderStepState, string> = {
  done: 'border-primary bg-primary text-primary-foreground',
  current: 'border-primary',
  todo: 'border-border-strong',
  failed: 'border-destructive bg-destructive text-destructive-foreground',
}

function StepMarker({ state }: { state: OrderStepState }) {
  return (
    <span
      aria-hidden="true"
      className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border-2', MARKER_LOOK[state])}
    >
      {state === 'done' ? <Check weight="bold" className="size-4" /> : null}
      {state === 'failed' ? <X weight="bold" className="size-4" /> : null}
      {state === 'current' ? <span className="size-2 rounded-full bg-primary" /> : null}
    </span>
  )
}

/** How far the order has come (spec 0096, AC-13). Nothing for a status this page does not know. */
export function OrderSteps({ order }: { order: PartnerDeliveryDto }) {
  const { t } = useTranslation()
  const format = useFormat()
  const steps = orderSteps(order)
  // Today's steps show the time alone; one of another day also names its day, or an old order would not say when it ended.
  const today = format.date(new Date().toISOString())
  const when = (iso: string) => (format.date(iso) === today ? format.time(iso) : format.dateTime(iso))
  if (steps.length === 0) return null

  return (
    <OrderSection title={t('orderSteps.title')}>
      <ol data-testid="order-steps">
        {steps.map((step, index) => {
          const words = STATE_WORDS[step.state]
          return (
            <li
              key={step.labelKey}
              data-state={step.state}
              aria-current={step.state === 'current' ? 'step' : undefined}
              className="flex gap-3"
            >
              {/* The marker, and under it the line to the next step. */}
              <div className="flex flex-col items-center">
                <StepMarker state={step.state} />
                {index < steps.length - 1 ? <span aria-hidden="true" className="w-0.5 flex-1 bg-border-strong" /> : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3 pb-4">
                <span
                  className={cn(
                    'min-w-0',
                    step.state === 'current' && 'font-semibold',
                    step.state === 'todo' && 'text-muted-foreground',
                    step.state === 'failed' && 'font-semibold text-destructive',
                  )}
                >
                  {t(step.labelKey)}
                  {words ? <span className="sr-only">, {t(words.labelKey)}</span> : null}
                </span>
                {step.time ? <span className="tabular-nums text-muted-foreground">{when(step.time)}</span> : null}
              </div>
            </li>
          )
        })}
      </ol>
    </OrderSection>
  )
}
