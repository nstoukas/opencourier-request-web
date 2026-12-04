import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Spinner,
} from '../../../admin-web-components'
import { deleteSavedCustomer } from '../../../api/savedCustomersApi'
import type { SavedCustomer, SavedCustomerError } from '../types'
import { isTooManyRequests } from '../../../i18n/serverText'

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
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('customers.deleteTitle', { name: customer.name })}</AlertDialogTitle>
          <AlertDialogDescription>{t('customers.deleteDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        {errorKey ? (
          <p role="alert" className="text-sm text-destructive">
            {t(errorKey)}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{t('common.cancel')}</AlertDialogCancel>
          {/* A plain Button, not AlertDialogAction, so the dialog stays open until the delete is done. */}
          <Button variant="destructive" onClick={confirm} disabled={isDeleting}>
            {isDeleting ? <Spinner className="mr-2" label={t('customers.deleting')} /> : null}
            {t('customers.delete')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
