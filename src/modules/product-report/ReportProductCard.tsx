import React, { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Textarea } from '../../admin-web-components'
import { reportDeliveryProduct } from '../../api/manualRequestApi'
import { PartnerDeliveryOrderItemDto } from '../manual-request/types'
import { serverMessage } from '../../i18n/serverText'
import { ChoicePills } from '../manual-request/components/ChoicePills'

type Kind = 'WRONG_ITEM' | 'MISSING_ITEM'

const SOMETHING_ELSE = '__other__'

// Row 247: an item's pill value. The prefix keeps an item that happens to be named "__other__" apart from
// "Something else".
const itemValue = (name: string) => `item:${name}`

type Props = {
  deliveryId: string
  orderItems: PartnerDeliveryOrderItemDto[]
}

// Spec 0032 (AC-9): a delivered order's "Report a product". The server decides whether it may be
// reported, so a refusal shows its own sentence.
export function ReportProductCard({ deliveryId, orderItems }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<Kind>('WRONG_ITEM')
  const [item, setItem] = useState<string>(orderItems[0]?.name ?? SOMETHING_ELSE)
  // useId: a stable id that is the same on the server and in the browser, to tie Send to its reason.
  const needsId = useId()
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  // role="status": a screen reader reads the thanks out when it replaces the form (row 247).
  if (sent)
    return (
      <p role="status" className="text-sm font-medium">
        {t('productReport.thanks')}
      </p>
    )
  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t('productReport.open')}
      </Button>
    )
  }

  // The server refuses a report with neither item nor note; this says so before sending.
  const canSend = item !== SOMETHING_ELSE || note.trim() !== ''

  const send = async () => {
    setSending(true)
    setError('')
    try {
      await reportDeliveryProduct(deliveryId, {
        kind,
        itemName: item === SOMETHING_ELSE ? undefined : item,
        note: note.trim() || undefined,
      })
      setSent(true)
    } catch (err: any) {
      setError(serverMessage(err, i18n) || t('productReport.sendFailed'))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-3" data-testid="report-product">
      {/* Row 247 (test round F13): each choice is the order form's radio group, under a visible label, so a
          screen reader says which one is chosen. */}
      <ChoicePills
        label={t('productReport.kindLabel')}
        options={[
          { value: 'WRONG_ITEM', label: t('productReport.wrongItem') },
          { value: 'MISSING_ITEM', label: t('productReport.missingItem') },
        ]}
        value={kind}
        onValueChange={(value) => setKind(value as Kind)}
      />
      <ChoicePills
        label={t('productReport.itemLabel')}
        options={[
          // Only the name is sent, so two lines with the same name are one choice.
          ...Array.from(new Set(orderItems.map((orderItem) => orderItem.name))).map((name) => ({
            value: itemValue(name),
            label: name,
          })),
          { value: SOMETHING_ELSE, label: t('productReport.somethingElse') },
        ]}
        value={item === SOMETHING_ELSE ? SOMETHING_ELSE : itemValue(item)}
        onValueChange={(value) => setItem(value === SOMETHING_ELSE ? SOMETHING_ELSE : value.slice('item:'.length))}
      />
      <Textarea
        aria-label={t('productReport.note')}
        placeholder={t('productReport.notePlaceholder')}
        value={note}
        maxLength={500}
        onChange={(event) => setNote(event.target.value)}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {/* Row 247: Send says why it is greyed. An order that lists no items can only be reported with a note. */}
      {canSend ? null : (
        <p id={needsId} className="text-sm text-muted-foreground">
          {orderItems.length === 0 ? t('productReport.needsNoteNoItems') : t('productReport.needsItemOrNote')}
        </p>
      )}
      <Button
        type="button"
        size="sm"
        disabled={sending || !canSend}
        aria-describedby={canSend ? undefined : needsId}
        onClick={send}
      >
        {t('productReport.send')}
      </Button>
    </div>
  )
}
