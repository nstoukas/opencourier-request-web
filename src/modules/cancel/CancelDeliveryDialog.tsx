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
import { useCancelManualRequestDeliveryMutation, type PartnerCancelledBy } from '../../api/manualRequestApi'
import { serverMessage } from '../../i18n/serverText'
import { useReturnFocus } from '../portal/useReturnFocus'
import { WhoCancels } from './WhoCancels'

interface CancelDeliveryDialogProps {
  deliveryId: string
  onClose: () => void
  // Called once the backend has cancelled it.
  onCancelled: () => void
}

/**
 * Asks first, and asks who wanted the cancellation (spec 0015, AC-5): a restaurant's own cancellation
 * after a rider accepted is charged to it; the rider who took the job is paid either way.
 */
export function CancelDeliveryDialog({ deliveryId, onClose, onCancelled }: CancelDeliveryDialogProps) {
  const { t, i18n } = useTranslation()
  const [cancelledBy, setCancelledBy] = useState<PartnerCancelledBy>('RESTAURANT')
  const [error, setError] = useState<string | null>(null)
  const [cancelDelivery, { isLoading }] = useCancelManualRequestDeliveryMutation()
  const returnFocus = useReturnFocus()

  const confirm = async () => {
    setError(null)
    try {
      await cancelDelivery({ deliveryId, cancelledBy })
      onCancelled()
    } catch (err: any) {
      setError(serverMessage(err, i18n) ?? t('cancel.failed'))
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => !open && !isLoading && onClose()}>
      {/* Never higher than the screen: on a small phone the dialog scrolls inside. */}
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto" onCloseAutoFocus={returnFocus}>
        <AlertDialogHeader className="text-left">
          <AlertDialogTitle>{t('cancel.title')}</AlertDialogTitle>
          <AlertDialogDescription className="text-base">{t('cancel.description')}</AlertDialogDescription>
        </AlertDialogHeader>
        <WhoCancels value={cancelledBy} onChange={setCancelledBy} disabled={isLoading} />
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : null}
        <div className="grid gap-2">
          {/* A plain Button, not AlertDialogAction, so the dialog stays open until the cancel is done. */}
          <Button type="button" variant="destructive" size="xl" onClick={confirm} disabled={isLoading}>
            {isLoading ? <Spinner className="mr-2" label={t('cancelLegs.cancelling')} /> : null}
            {t('cancel.confirm')}
          </Button>
          <AlertDialogCancel className="h-12 text-base font-semibold" disabled={isLoading}>
            {t('cancel.keepIt')}
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
