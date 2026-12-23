import React, { useId, useImperativeHandle, useRef } from 'react'
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group'
import { Bag, Package, PintGlass, type Icon } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { ManualRequestPackageSize } from '../types'
import type { ChoicePillsHandle } from './ChoicePills'

// The three sizes of a moped's box, in the co-op's own words (spec 0043): fixed words, not co-op settings.
export const BOX_SIZES: { size: ManualRequestPackageSize; icon: Icon; labelKey: string; hintKey: string }[] = [
  { size: ManualRequestPackageSize.SMALL, icon: PintGlass, labelKey: 'form.sizeSmall', hintKey: 'form.sizeSmallHint' },
  { size: ManualRequestPackageSize.MEDIUM, icon: Bag, labelKey: 'form.sizeMedium', hintKey: 'form.sizeMediumHint' },
  { size: ManualRequestPackageSize.LARGE, icon: Package, labelKey: 'form.sizeLarge', hintKey: 'form.sizeLargeHint' },
]

interface BoxSizeCardsProps
  extends Omit<React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Root>, 'value' | 'onValueChange' | 'defaultValue'> {
  label: string
  // undefined while nothing is chosen: the size is the restaurant's choice every time (spec 0043, AC-4).
  value: ManualRequestPackageSize | undefined
  onValueChange: (value: ManualRequestPackageSize) => void
}

/**
 * One box's size as three cards (spec 0095, AC-17). A radio group like ChoicePills, so the arrow keys move between them.
 * On a phone the icon stands beside the words, to keep the three short; from 640 px it stands over them.
 */
export const BoxSizeCards = React.forwardRef<ChoicePillsHandle, BoxSizeCardsProps>(function BoxSizeCards(
  { label, value, onValueChange, ...rootProps },
  ref,
) {
  const { t } = useTranslation()
  const labelId = useId()
  const hintId = useId()
  const rootRef = useRef<HTMLDivElement>(null)

  // What the form's error focus calls (spec 0006, AC-13): the chosen card, or the first.
  useImperativeHandle(ref, () => ({
    focus: () => {
      const root = rootRef.current
      const card =
        root?.querySelector<HTMLButtonElement>('button[data-state="checked"]') ??
        root?.querySelector<HTMLButtonElement>('button[role="radio"]')
      card?.focus()
    },
  }))

  return (
    <div className="space-y-2">
      <p id={labelId} className="text-base font-medium leading-snug">
        {label}
      </p>
      <RadioGroupPrimitive.Root
        ref={rootRef}
        aria-labelledby={labelId}
        // '' and not undefined: Radix would otherwise keep the choice to itself.
        value={value ?? ''}
        onValueChange={(next) => onValueChange(next as ManualRequestPackageSize)}
        className="grid gap-2 sm:grid-cols-3 sm:gap-3"
        {...rootProps}
      >
        {BOX_SIZES.map(({ size, icon: SizeIcon, labelKey, hintKey }) => (
          <RadioGroupPrimitive.Item
            key={size}
            value={size}
            // The name is the size alone; what fits in it is read after it.
            aria-labelledby={`${hintId}-${size}-name`}
            aria-describedby={`${hintId}-${size}-hint`}
            // `group` lets the dot below follow this card's state (`group-data-[state=checked]:`).
            className="group flex items-center gap-3 rounded-lg border border-input bg-card p-3 text-left text-base transition hover:bg-accent focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=checked]:border-primary data-[state=checked]:shadow-[inset_0_0_0_1px_hsl(var(--primary))] sm:grid sm:grid-cols-[1fr_auto] sm:content-start sm:gap-1 sm:p-4"
          >
            <SizeIcon className="size-6 shrink-0" />
            <span className="min-w-0 flex-1 sm:order-last sm:col-span-2 sm:mt-1">
              <span id={`${hintId}-${size}-name`} className="block font-semibold">
                {t(labelKey)}
              </span>
              <span id={`${hintId}-${size}-hint`} className="block text-muted-foreground">
                {t(hintKey)}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-full border border-input group-data-[state=checked]:border-primary"
            >
              <span className="size-3 rounded-full bg-primary opacity-0 group-data-[state=checked]:opacity-100" />
            </span>
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroupPrimitive.Root>
    </div>
  )
})
