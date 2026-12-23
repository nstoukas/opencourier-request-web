// Spec 0096 (AC-3): loading, empty, failed and not refreshed look the same on every page.
import type { ReactNode } from 'react'
import { CloudSlash, WarningCircle, type Icon } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, Button, Skeleton } from '../../../admin-web-components'
import { cn } from '../../../ui-shared-utils'

/**
 * Grey blocks while the first answer is on its way. A screen reader hears "Loading" once, not one word per block. `silent`
 * is for a page that says its result itself.
 */
export function PageLoading({
  blocks = 3,
  className,
  silent = false,
}: {
  blocks?: number
  className?: string
  silent?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div data-testid="page-loading">
      {silent ? null : (
        <p role="status" className="sr-only">
          {t('common.loadingLabel')}
        </p>
      )}
      <div aria-hidden="true" className={cn('grid gap-4', className)}>
        {/* Array.from({ length: n }) makes a list of n empty places, one block each. */}
        {Array.from({ length: blocks }, (_unused, index) => (
          <Skeleton key={index} className="h-32 rounded-xl" />
        ))}
      </div>
    </div>
  )
}

interface PageMessageProps {
  icon: Icon
  title: string
  // What to do about it, in a sentence.
  line?: string | null
  // The button or link that does it.
  children?: ReactNode
  // "alert" for something that went wrong, so it is read out at once.
  role?: 'alert'
}

/** An icon, a title and what to do: an empty list, or a page that did not load. */
export function PageMessage({ icon: MessageIcon, title, line, children, role }: PageMessageProps) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-12 text-center">
      <MessageIcon className="size-10 text-muted-foreground" />
      <div role={role} className="max-w-md space-y-1">
        <p className="text-xl font-semibold">{title}</p>
        {line ? <p className="text-muted-foreground">{line}</p> : null}
      </div>
      {children}
    </div>
  )
}

/** The first load failed: what did not load, the server's sentence when there is one, and Try again. */
export function PageFailed({ title, line, onRetry }: { title: string; line: string | null; onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <PageMessage icon={WarningCircle} title={title} line={line} role="alert">
      <Button type="button" variant="outline" size="xl" onClick={onRetry}>
        {t('common.tryAgain')}
      </Button>
    </PageMessage>
  )
}

/**
 * A later read failed: the page stays, and this says that what it shows is from before. Always on the page, with no text
 * while all is well: a screen reader reads out only a change inside a box it already knew. `onRetry` is for a page that
 * does not read again by itself.
 */
export function PageStale({ text, onRetry }: { text: string | null; onRetry?: () => void }) {
  const { t } = useTranslation()
  return (
    // sr-only while empty, so the empty box takes no room.
    <div className={text ? 'space-y-2' : 'sr-only'}>
      <div role="status">
        {text ? (
          <Alert role="presentation" variant="warning">
            <CloudSlash className="size-5" />
            <AlertDescription className="text-base">{text}</AlertDescription>
          </Alert>
        ) : null}
      </div>
      {text && onRetry ? (
        <Button type="button" variant="outline" size="xl" onClick={onRetry}>
          {t('common.tryAgain')}
        </Button>
      ) : null}
    </div>
  )
}
