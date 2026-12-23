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
} from '../../../admin-web-components'
import { deleteSavedCustomer } from '../../../api/savedCustomersApi'
import type { SavedCustomer, SavedCustomerError } from '../types'
import { isTooManyRequests } from '../../../i18n/serverText'
import { useReturnFocus } from '../../portal/useReturnFocus'

interface DeleteCustomerDialogProps {
  customer: SavedCustomer
  onClose: () => void
  // Called once the customer is gone (deleted now, or already deleted elsewhere: a 404).
  onDeleted: (id: string) => void
}

/** Asks first, naming the customer, then deletes for good (spec 0005, AC-2). */
export function DeleteCustomerDialog({ customer, onClose, onDeleted }: DeleteCustomerDialogProps) {
  const { t } = useTranslation()
  const [isDeleting, setIsDeleting] = useState(false)
  // The error's translation key, translated where it is shown (row 47 review, finding 3).
  const [errorKey, setErrorKey] = useState<string | null>(null)

  // After a delete the row and its button are gone, and the page has already moved the focus to the list.
  const returnFocus = useReturnFocus(() => undefined)

  const confirm = async () => {
    setIsDeleting(true)
    setErrorKey(null)
    try {
      await deleteSavedCustomer(customer.id)
      onDeleted(customer.id)
    } catch (err) {
      if ((err as SavedCustomerError).statusCode === 404) {
        onDeleted(customer.id)
        return
      }
      setErrorKey(isTooManyRequests(err) ? 'common.tooManyRequests' : 'customers.deleteFailed')
      setIsDeleting(false)
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => !open && !isDeleting && onClose()}>
      <AlertDialogContent onCloseAutoFocus={returnFocus}>
        <AlertDialogHeader className="min-w-0 text-left">
          <AlertDialogTitle className="break-words text-xl">{t('customers.deleteTitle', { name: customer.name })}</AlertDialogTitle>
          <AlertDialogDescription className="text-base">{t('customers.deleteDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        {errorKey ? (
          <p role="alert" className="font-medium text-destructive">
            {t(errorKey)}
          </p>
        ) : null}
        {/* Spec 0096 (AC-32): full width, one under the other, the action first. The focus still starts on Cancel
            (Radix does that for an alert dialog), so Enter alone never deletes. */}
        <div className="grid gap-2">
          {/* A plain Button, not AlertDialogAction, so the dialog stays open until the delete is done. */}
          <Button type="button" variant="destructive" size="xl" onClick={confirm} disabled={isDeleting}>
            {isDeleting ? <Spinner className="mr-2" label={t('customers.deleting')} /> : null}
            {t('customers.delete')}
          </Button>
          <AlertDialogCancel className="h-12 text-base font-semibold" disabled={isDeleting}>
            {t('common.cancel')}
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
