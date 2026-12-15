import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Textarea } from '../../admin-web-components'
import { fetchDeliveryProductReports, reportDeliveryProduct } from '../../api/manualRequestApi'
import { PartnerDeliveryOrderItemDto, PartnerProductReportDto } from '../manual-request/types'
import { useFormat } from '../../i18n/useFormat'
import { serverMessage } from '../../i18n/serverText'
import { ChoicePills } from '../manual-request/components/ChoicePills'

type Kind = 'WRONG_ITEM' | 'MISSING_ITEM'

const SOMETHING_ELSE = '__other__'

// Row 247: an item's pill value. The prefix keeps an item that happens to be named "__other__" apart from
// "Something else", so the form keeps this value in state, never the bare name.
const itemValue = (name: string) => `item:${name}`
// The first item's pill value, or "Something else" on an order that lists no items.
const firstChoice = (orderItems: Props['orderItems']) =>
  orderItems[0] ? itemValue(orderItems[0].name) : SOMETHING_ELSE

type Props = {
  deliveryId: string
  orderItems: PartnerDeliveryOrderItemDto[]
  // Spec 0078 (AC-5): false once the customer's details are erased, the items with them: the reports already sent still
  // show, and no new one is offered.
  canReport?: boolean
}

// Row 247: the reports this restaurant already sent on this order, so a reload still shows one was sent.
// Kind, item, when it was sent and whether the co-op resolved it; never the note's answer (the server sends none).
function SentReports({ reports }: { reports: PartnerProductReportDto[] }) {
  const { t } = useTranslation()
  const format = useFormat()
  const headingId = useId()
  return (
    <div className="space-y-2">
      <h3 id={headingId} className="text-sm font-medium">
        {t('productReport.sentListLabel')}
      </h3>
      <ul aria-labelledby={headingId} className="space-y-1">
        {reports.map((report) => (
          <li key={report.id} className="text-sm" data-testid="sent-product-report">
            {report.kind === 'MISSING_ITEM' ? t('productReport.missingItem') : t('productReport.wrongItem')}
            {report.itemName ? ` · ${report.itemName}` : null}
            <span className="text-muted-foreground">
              {' · '}
              {t('productReport.sentOn', { time: format.dateTime(report.createdAt) })}
            </span>
            {report.resolved ? (
              <span className="text-muted-foreground">
                {' · '}
                {t('productReport.resolved')}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

// Spec 0032 (AC-9): a delivered order's "Report a product". The server decides whether it may be
// reported, so a refusal shows its own sentence.
export function ReportProductCard({ deliveryId, orderItems, canReport = true }: Props) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<Kind>('WRONG_ITEM')
  // The chosen pill's value: SOMETHING_ELSE, or itemValue(name) for an item.
  const [item, setItem] = useState<string>(firstChoice(orderItems))
  // useId: a stable id that is the same on the server and in the browser, to tie Send to its reason.
  const needsId = useId()
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  // Row 247: the reports already sent on this order. A failed read leaves the list as it was (empty at
  // first), so it never blocks the form.
  const [reports, setReports] = useState<PartnerProductReportDto[]>([])
  // useRef: a value kept between renders that does not redraw the page when it changes. Here it numbers
  // the reads, so an older answer arriving after a newer one is dropped.
  const latestRead = useRef(0)

  const loadReports = useCallback(async () => {
    const readNumber = ++latestRead.current
    try {
      const answer = await fetchDeliveryProductReports(deliveryId)
      if (readNumber === latestRead.current) setReports(Array.isArray(answer) ? answer : [])
    } catch {
      // Nothing shown: the list is a reminder, and the form works without it.
    }
  }, [deliveryId])

  useEffect(() => {
    // Another order on the same page: never show the last order's reports while this one loads.
    setReports([])
    void loadReports()
  }, [loadReports])

  const list = reports.length > 0 ? <SentReports reports={reports} /> : null

  if (!canReport) return list

  if (!open) {
    return (
      <div className="space-y-3">
        {list}
        {/* role="status": a screen reader reads the thanks out when it replaces the form (row 247). */}
        {sent ? (
          <p role="status" className="text-sm font-medium">
            {t('productReport.thanks')}
          </p>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setSent(false)
            setOpen(true)
          }}
        >
          {t('productReport.open')}
        </Button>
      </div>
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
        itemName: item === SOMETHING_ELSE ? undefined : item.slice('item:'.length),
        note: note.trim() || undefined,
      })
      // Row 247: the form closes and starts afresh, so another report can be sent; the list shows this one.
      setSent(true)
      setOpen(false)
      setKind('WRONG_ITEM')
      setItem(firstChoice(orderItems))
      setNote('')
    } catch (err: any) {
      setError(serverMessage(err, i18n) || t('productReport.sendFailed'))
    } finally {
      setSending(false)
    }
    // Read again either way: a send that timed out may still have been saved, and then it shows.
    void loadReports()
  }

  return (
    <div className="space-y-3" data-testid="report-product">
      {list}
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
        value={item}
        onValueChange={setItem}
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
