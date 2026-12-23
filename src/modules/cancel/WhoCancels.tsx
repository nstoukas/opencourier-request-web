import { useTranslation } from 'react-i18next'
import type { PartnerCancelledBy } from '../../api/manualRequestApi'
import { cn } from '../../ui-shared-utils'

// Who wants to cancel, each with its label's translation key.
const CHOICES: { value: PartnerCancelledBy; labelKey: string }[] = [
  { value: 'RESTAURANT', labelKey: 'cancel.byRestaurant' },
  { value: 'CUSTOMER', labelKey: 'cancel.byCustomer' },
]

interface WhoCancelsProps {
  value: PartnerCancelledBy
  onChange: (value: PartnerCancelledBy) => void
  // True while the cancel is on its way: the answer sent can no longer change.
  disabled: boolean
}

/** The one question of both cancel dialogs, as two rows. Each row is the radio's own label, so a tap anywhere picks it. */
export function WhoCancels({ value, onChange, disabled }: WhoCancelsProps) {
  const { t } = useTranslation()
  return (
    // A disabled <fieldset> switches off every control inside it.
    <fieldset disabled={disabled} className="min-w-0 space-y-2">
      <legend className="mb-2 font-medium">{t('cancel.whoWants')}</legend>
      {CHOICES.map((choice) => (
        <label
          key={choice.value}
          className={cn(
            'flex min-h-12 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 hover:bg-accent',
            value === choice.value ? 'border-primary' : 'border-input',
          )}
        >
          <input
            type="radio"
            name="cancelledBy"
            value={choice.value}
            checked={value === choice.value}
            onChange={() => onChange(choice.value)}
            className="size-5 shrink-0 accent-primary"
          />
          <span className="min-w-0">{t(choice.labelKey)}</span>
        </label>
      ))}
    </fieldset>
  )
}
