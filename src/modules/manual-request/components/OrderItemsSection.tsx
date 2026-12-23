import React, { useRef, useState } from 'react'
import { useFieldArray, useWatch, type UseFormReturn } from 'react-hook-form'
import { Minus, Plus, Trash } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Button, FormControl, FormField, FormItem, FormLabel, FormMessage, Input } from '../../../admin-web-components'
import { cn } from '../../../ui-shared-utils'
import { LimitCounter } from './LimitCounter'
import { ITEM_LINES_MAX, ITEM_NAME_MAX, ITEM_QUANTITY_MAX, OrderItemKind, emptyItemLine } from '../utils/orderItems'
import type { CreateDeliveryFormValues } from './CreateDeliveryForm'

// The two marks, each with its label's translation key.
const KINDS: { value: OrderItemKind; labelKey: string }[] = [
  { value: 'DRINK', labelKey: 'items.drink' },
  { value: 'SIDE', labelKey: 'items.side' },
]

// Spec 0028 (row 103): the order's items, optional and collapsed, so the fast path (spec 0006) gains no
// field and no focus stop. Each line: a name, a quantity stepper, and Drink and Side as two toggles (a tap
// marks, a tap on the marked one clears, a tap on the other switches). They are buttons with
// aria-pressed, not a radio group: a radio cannot be cleared by tapping it again.
export function OrderItemsSection({ form }: { form: UseFormReturn<CreateDeliveryFormValues> }) {
  const { t } = useTranslation()
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'items' })
  const [open, setOpen] = useState(fields.length > 0)
  const addRef = useRef<HTMLButtonElement>(null)

  // The bin goes with its line, and the focus with it: on to the line that took its place, or to Add after the last.
  const removeLine = (index: number) => {
    const isLast = index === fields.length - 1
    remove(index)
    // After the page has drawn without the line (Add comes back only then, when the list was full).
    setTimeout(() => (isLast ? addRef.current?.focus() : form.setFocus(`items.${index}.name`)))
  }

  if (!open) {
    return (
      <Button
        type="button"
        variant="outline"
        className="h-12 w-full text-base"
        onClick={() => {
          setOpen(true)
          if (fields.length === 0) append(emptyItemLine())
        }}
      >
        <Plus aria-hidden="true" className="mr-2 h-5 w-5" />
        {t('items.add')}
      </Button>
    )
  }

  return (
    <fieldset className="space-y-3">
      <legend className="text-base font-medium">{t('items.legend')}</legend>
      {fields.map((line, index) => (
        <div key={line.id} className="space-y-2" data-testid={`item-line-${index}`}>
          {/* The name over the count on a phone, all in one row from 640 px, where the 32 px push the buttons
              down past the label, level with the field (a refusal under the field leaves them there). */}
          <div className="flex flex-wrap items-start gap-2">
            <FormField
              control={form.control}
              name={`items.${index}.name`}
              render={({ field }) => (
                <FormItem className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                  <FormLabel>{t('items.nameLabel', { number: index + 1 })}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t('items.namePlaceholder')}
                      autoComplete="off"
                      className="h-12 text-base md:text-base"
                      {...field}
                    />
                  </FormControl>
                  <LimitCounter length={field.value?.length ?? 0} limit={ITEM_NAME_MAX} />
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name={`items.${index}.quantity`}
              render={({ field }) => (
                <div
                  className="flex items-center gap-1 sm:mt-8"
                  role="group"
                  aria-label={t('items.quantityLabel', { number: index + 1 })}
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-xl"
                    aria-label={t('items.oneLess')}
                    disabled={field.value <= 1}
                    onClick={() => field.onChange(Math.max(1, field.value - 1))}
                  >
                    <Minus aria-hidden="true" className="size-5" />
                  </Button>
                  <span className="w-8 text-center text-base font-semibold tabular-nums" aria-live="polite">
                    {field.value}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-xl"
                    aria-label={t('items.oneMore')}
                    disabled={field.value >= ITEM_QUANTITY_MAX}
                    onClick={() => field.onChange(Math.min(ITEM_QUANTITY_MAX, field.value + 1))}
                  >
                    <Plus aria-hidden="true" className="size-5" />
                  </Button>
                </div>
              )}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-xl"
              className="ml-auto shrink-0 sm:ml-0 sm:mt-8"
              aria-label={t('items.remove', { number: index + 1 })}
              onClick={() => removeLine(index)}
            >
              <Trash aria-hidden="true" className="size-5" />
            </Button>
          </div>
          <FormField
            control={form.control}
            name={`items.${index}.kind`}
            render={({ field }) => (
              <KindGroup form={form} index={index}>
                {KINDS.map((kind) => {
                  const pressed = field.value === kind.value
                  return (
                    <button
                      key={kind.value}
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => field.onChange(pressed ? null : kind.value)}
                      className={cn(
                        'h-12 rounded-md border px-4 text-base font-medium transition focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                        pressed ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background',
                      )}
                    >
                      {t(kind.labelKey)}
                    </button>
                  )
                })}
              </KindGroup>
            )}
          />
        </div>
      ))}
      {fields.length < ITEM_LINES_MAX ? (
        <Button
          ref={addRef}
          type="button"
          variant="outline"
          className="h-12 w-full text-base"
          onClick={() => append(emptyItemLine())}
        >
          <Plus aria-hidden="true" className="mr-2 h-5 w-5" />
          {t('items.addAnother')}
        </Button>
      ) : null}
    </fieldset>
  )
}

// The Drink and Side group, labelled with the line's name as it is typed (useWatch redraws it on each
// keystroke of that name), so a screen reader hears "Kind of Cola" (row 103 review).
function KindGroup({
  form,
  index,
  children,
}: {
  form: UseFormReturn<CreateDeliveryFormValues>
  index: number
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  const name = useWatch({ control: form.control, name: `items.${index}.name` })
  return (
    <div
      className="flex gap-2"
      role="group"
      aria-label={t('items.kindOf', { name: name?.trim() || t('items.itemNumber', { number: index + 1 }) })}
    >
      {children}
    </div>
  )
}
