import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Spinner,
} from '../../admin-web-components'
import { cancelDelivery, type PartnerCancelledBy } from '../../api/manualRequestApi'
import { PartnerDeliveryDto } from '../manual-request/types'
import { legLabel } from '../manual-request/utils/legs'
import { serverMessage } from '../../i18n/serverText'
import { WhoCancels } from '../cancel/WhoCancels'
import { useReturnFocus } from '../portal/useReturnFocus'

type Props = {
  // The legs still to cancel (legsToCancel: one delivered, cancelled or failed is left out).
  legs: PartnerDeliveryDto[]
  onClose: () => void
  // Called after every call has answered, whatever each answered.
  onDone: () => void
}

/**
 * Spec 0046 (AC-5, cross check 8): cancels a multi leg order. One question for who wanted it, then one cancel
 * per leg through the usual cancellation (each leg's own pay rules apply: a rider who accepted is paid, and
 * a restaurant's own cancellation is charged per accepted leg). Each leg's answer is shown.
 */
export function CancelOrderLegsDialog({ legs, onClose, onDone }: Props) {
  const { t, i18n } = useTranslation()
  const [cancelledBy, setCancelledBy] = useState<PartnerCancelledBy>('RESTAURANT')
  // The legs as the dialog opened: the page reads the legs again after the cancels (row 10 review).
  const [openedWith] = useState(legs)
  const [running, setRunning] = useState(false)
  const returnFocus = useReturnFocus()
  const [results, setResults] = useState<{ label: string; ok: boolean; message: string }[] | null>(null)

  const confirm = async () => {
    setRunning(true)
    const answers: { label: string; ok: boolean; message: string }[] = []
    for (const leg of openedWith) {
      const label = legLabel(leg.legNumber ?? 0, leg.legCount ?? 0, t)
      try {
        await cancelDelivery(leg.id, cancelledBy)
        answers.push({ label, ok: true, message: t('cancelLegs.cancelled') })
      } catch (err: any) {
        answers.push({ label, ok: false, message: serverMessage(err, i18n) ?? t('cancelLegs.failed') })
      }
    }
    setResults(answers)
    setRunning(false)
    onDone()
  }

  return (
    <AlertDialog open onOpenChange={(open) => !open && !running && onClose()}>
      {/* Never higher than the screen: on a small phone the dialog scrolls inside. */}
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" onCloseAutoFocus={returnFocus}>
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{t('cancelLegs.title', { count: openedWith.length })}</AlertDialogTitle>
          <AlertDialogDescription className="text-base">{t('cancelLegs.description')}</AlertDialogDescription>
        </AlertDialogHeader>
        {results ? (
          // The role stands on a box around the list: on the <ul> itself it would hide that this is a list.
          <div role="status">
            <ul className="space-y-1" data-testid="cancel-results">
              {results.map((result) => (
                <li key={result.label} className={result.ok ? '' : 'text-destructive'}>
                  {result.label}: {result.message}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <WhoCancels value={cancelledBy} onChange={setCancelledBy} disabled={running} />
        )}
        <div className="grid gap-2">
          {results ? (
            <Button type="button" size="xl" onClick={onClose}>
              {t('common.close')}
            </Button>
          ) : (
            <>
              {/* A plain Button, so the dialog stays open until every leg has answered. */}
              <Button type="button" variant="destructive" size="xl" onClick={confirm} disabled={running}>
                {running ? <Spinner className="mr-2" label={t('cancelLegs.cancelling')} /> : null}
                {t('orderLegs.cancelAll')}
              </Button>
              <AlertDialogCancel className="h-12 text-base font-semibold" disabled={running}>
                {t('cancelLegs.keepThem')}
              </AlertDialogCancel>
            </>
          )}
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
