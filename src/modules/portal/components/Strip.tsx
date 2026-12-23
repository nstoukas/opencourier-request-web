import type { ReactNode } from 'react'
import type { Icon } from '@phosphor-icons/react'
import { cn } from '../../../ui-shared-utils'

const GROUND = {
  yellow: 'bg-warning text-warning-foreground',
  red: 'bg-destructive-soft',
  blue: 'bg-info-soft',
} as const

interface StripProps {
  tone: keyof typeof GROUND
  icon: Icon
  title: string
  // The sentence under the title; none when nothing was sent.
  line?: string | null
  // What went wrong with the strip's own button. It stands beside the status and not inside it, so it is read out once.
  error?: string | null
  children?: ReactNode
  testId: string
}

/** One line across the page under the header (spec 0095, AC-4): something that stops or changes new orders. */
export function Strip({ tone, icon: StripIcon, title, line, error, children, testId }: StripProps) {
  return (
    <div className={cn('border-b px-4 py-3 md:px-6', GROUND[tone])} data-testid={testId}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="status" className="flex min-w-0 flex-[1_1_200px] items-center gap-3">
          <StripIcon className="size-6 shrink-0" />
          <div className="min-w-0 break-words">
            <p className="font-semibold">{title}</p>
            {line ? <p>{line}</p> : null}
          </div>
        </div>
        {children}
      </div>
      {error ? (
        <p role="alert" className="mt-2 font-medium">
          {error}
        </p>
      ) : null}
    </div>
  )
}
