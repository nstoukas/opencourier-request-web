import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Spinner,
} from '../../admin-web-components'
import { showMessage, type ShownMessage } from '../../i18n/shownMessage'
import { ChoicePills, type ChoicePillOption } from '../manual-request/components/ChoicePills'

interface ChoiceDialogProps {
  open: boolean
  title: string
  line: string
  pillsLabel: string
  options: ChoicePillOption[]
  action: string
  // Sends the chosen length. Answers what went wrong, or null when it worked; the parent then closes the dialog.
  onAct: (value: string) => Promise<ShownMessage | null>
  onClose: () => void
  // Where the focus goes once the dialog has gone.
  onClosed: () => void
}

/** Pause and Busy ask how long before they do anything (spec 0095, AC-10). */
export function ChoiceDialog({ open, onClose, onClosed, ...rest }: ChoiceDialogProps) {
  const [sending, setSending] = useState(false)
  return (
    // While it sends, Escape, a click outside and the cross do nothing.
    <Dialog open={open} onOpenChange={(next) => (next || sending ? undefined : onClose())}>
      <DialogContent
        className="max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          setSending(false)
          onClosed()
        }}
      >
        {/* Inside the content, which goes when the dialog closes: each opening starts on the first choice again. */}
        <ChoiceBody {...rest} sending={sending} setSending={setSending} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function ChoiceBody({
  title,
  line,
  pillsLabel,
  options,
  action,
  onAct,
  onClose,
  sending,
  setSending,
}: Omit<ChoiceDialogProps, 'open' | 'onClosed'> & { sending: boolean; setSending: (sending: boolean) => void }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(options[0]?.value ?? '')
  const [failure, setFailure] = useState<ShownMessage | null>(null)

  const act = async () => {
    setSending(true)
    setFailure(null)
    const problem = await onAct(value)
    // After a yes the buttons stay off: the dialog is still there while it fades, and a second tap would send again.
    if (!problem) return
    setSending(false)
    setFailure(problem)
  }

  return (
    <>
      <DialogHeader className="pr-8 text-left">
        <DialogTitle className="text-xl">{title}</DialogTitle>
        <DialogDescription className="text-base">{line}</DialogDescription>
      </DialogHeader>
      <ChoicePills label={pillsLabel} options={options} value={value} onValueChange={setValue} disabled={sending} />
      {failure ? (
        <p role="alert" className="font-medium text-destructive">
          {showMessage(failure, t)}
        </p>
      ) : null}
      <div className="grid gap-2">
        <Button type="button" size="xl" disabled={sending} onClick={act}>
          {sending ? <Spinner className="mr-2" /> : null}
          {action}
        </Button>
        <Button type="button" variant="outline" size="xl" disabled={sending} onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </div>
    </>
  )
}
