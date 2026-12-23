import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { MagnifyingGlass, X } from '@phosphor-icons/react'
import { Button, Input } from '../../admin-web-components'

// The server refuses a longer text.
const MAX_LENGTH = 100

interface OrderSearchProps {
  text: string
  onChange: (text: string) => void
  onClear: () => void
  // The field itself, so the page can put the focus in it.
  fieldRef: RefObject<HTMLInputElement>
}

/** The search box of My Orders (spec 0097, AC-11). The page decides when to ask. */
export function OrderSearch({ text, onChange, onClear, fieldRef }: OrderSearchProps) {
  const { t } = useTranslation()
  return (
    <div className="relative w-full md:max-w-sm">
      <MagnifyingGlass
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
      />
      {/* Not type="search": Chrome would draw a second clear cross beside ours. */}
      <Input
        ref={fieldRef}
        type="text"
        inputMode="search"
        autoComplete="off"
        maxLength={MAX_LENGTH}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t('orders.searchPlaceholder')}
        aria-label={t('orders.searchLabel')}
        className="h-12 pl-10 pr-12 text-base md:text-base"
      />
      {text ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xl"
          className="absolute right-0 top-0"
          aria-label={t('orders.clearSearch')}
          title={t('orders.clearSearch')}
          onClick={onClear}
        >
          <X className="size-5" />
        </Button>
      ) : null}
    </div>
  )
}
