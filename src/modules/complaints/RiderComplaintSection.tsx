import React, { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Textarea } from '../../admin-web-components'
import {
  PartnerComplaint,
  RIDER_COMPLAINT_CATEGORIES,
  RiderComplaintCategory,
  fetchOrderComplaints,
  fileRiderComplaint,
} from '../../api/complaintsApi'
import { useTranslation } from 'react-i18next'
import { useFormat } from '../../i18n/useFormat'
import { restaurantErrorText } from '../../utils/restaurantError'
import { COMPLAINT_TEXT, complaintCategoryLabel, complaintDecisionHeading, complaintWords } from './complaintText'
import { ChoicePills } from '../manual-request/components/ChoicePills'
import { useFormFocus } from '../orders/useFormFocus'

// The backend keeps a complaint to 1000 characters.
export const COMPLAINT_TEXT_MAX_LENGTH = 1000

// AC-3: a restaurant complains about the rider once the order is delivered or cancelled.
const FILING_STATUSES = new Set(['DROPPED_OFF', 'CANCELED'])

type Props = {
  deliveryId: string
  status: string
  hadRider?: boolean
}

// How a complaint ended: the co-op's words when there are some, and when.
function ComplaintEnd({ words, at }: { words: string | null; at: string | null }) {
  const format = useFormat()
  return (
    <div className="border-l-2 pl-3">
      {words ? <p className="whitespace-pre-wrap">{words}</p> : null}
      <p className="text-sm text-muted-foreground">{format.dateTime(at)}</p>
    </div>
  )
}

// One complaint the restaurant filed, with its finding and note once decided (AC-7, spec 0075). Never the rider's
// reply and never who decided: the server does not send them.
function ComplaintLine({ complaint }: { complaint: PartnerComplaint }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { text, outcome, withdrawnReason } = complaintWords(complaint, t(COMPLAINT_TEXT.textErased))
  return (
    <li className="space-y-2 rounded-md border p-3" data-testid="order-complaint">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{t(complaintCategoryLabel(complaint.category))}</p>
        {complaint.status === 'OPEN' ? (
          <Badge variant="secondary" className="text-sm">
            {t(COMPLAINT_TEXT.statusOpen)}
          </Badge>
        ) : null}
        {complaint.status === 'DECIDED' ? (
          // Spec 0075: the finding's word in place of "Outcome", with the note below when there is one.
          <Badge variant="secondary" className="text-sm">
            {t(complaintDecisionHeading(complaint.finding))}
          </Badge>
        ) : null}
        {complaint.status === 'WITHDRAWN' ? (
          <Badge variant="outline" className="text-sm">
            {t(COMPLAINT_TEXT.statusWithdrawn)}
          </Badge>
        ) : null}
      </div>
      <p className="whitespace-pre-wrap">{text}</p>
      <p className="text-sm text-muted-foreground">
        {t(COMPLAINT_TEXT.filedOn)} {format.dateTime(complaint.createdAt)}
      </p>
      {complaint.status === 'OPEN' ? <p className="text-muted-foreground">{t(COMPLAINT_TEXT.openNote)}</p> : null}
      {complaint.status === 'DECIDED' ? <ComplaintEnd words={outcome} at={complaint.decidedAt} /> : null}
      {complaint.status === 'WITHDRAWN' ? <ComplaintEnd words={withdrawnReason} at={complaint.withdrawnAt} /> : null}
    </li>
  )
}

// Spec 0052 (AC-3, AC-7; cross check 10): on the order page, the restaurant's complaints about this
// order's rider and their outcomes, and the form to file one. An order that never had a rider offers no form
// (row 387). The server still decides whether one may be filed, so a refusal shows its sentence.
export function RiderComplaintSection({ deliveryId, status, hadRider }: Props) {
  const { t, i18n } = useTranslation()
  const [complaints, setComplaints] = useState<PartnerComplaint[] | null>(null)
  const [listError, setListError] = useState('')
  const [open, setOpen] = useState(false)
  const [category, setCategory] = useState<RiderComplaintCategory | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const { openButton, firstField, sentLine } = useFormFocus(open, sent)

  const load = useCallback(async () => {
    try {
      setComplaints(await fetchOrderComplaints(deliveryId))
      setListError('')
    } catch (err) {
      // A refusal's own sentence, else a plain one: never a timeout's or a 5xx's words (row 83 review).
      setListError(restaurantErrorText(err, t(COMPLAINT_TEXT.listFailed), i18n))
    }
    // `t` and `i18n` too: a refusal read after a language switch is worded in the new language (row 129 review).
  }, [deliveryId, t, i18n])

  useEffect(() => {
    void load()
  }, [load])

  // Row 387: nobody to complain about when no rider ever took the order. Undefined (an older server) still offers it.
  const canFileNow = FILING_STATUSES.has(status) && hadRider !== false
  const hasOpen = (complaints ?? []).some((complaint) => complaint.status === 'OPEN')
  // Nothing to show on an order still running, or one no rider took, with no complaint: the section stays out of the way.
  if (!canFileNow && (complaints ?? []).length === 0) return null

  const trimmed = text.trim()
  const canSend = category !== null && trimmed.length > 0 && !sending

  const send = async () => {
    if (!category) return
    setSending(true)
    setError('')
    try {
      await fileRiderComplaint({ deliveryId, category, text: trimmed })
      setSent(true)
      setOpen(false)
      setCategory(null)
      setText('')
      await load()
    } catch (err) {
      setError(restaurantErrorText(err, t(COMPLAINT_TEXT.sendFailed), i18n))
      // Row 83 review: the complaint may have been saved even so (a timeout after the server stored it,
      // or a 409 for one already open), so read the list again; an open one then hides the form.
      await load()
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="min-w-0 space-y-3 break-words" data-testid="rider-complaint">
      <h2 className="text-lg font-semibold">{t(COMPLAINT_TEXT.sectionTitle)}</h2>
      {listError ? <p className="text-muted-foreground">{listError}</p> : null}
      {complaints && complaints.length > 0 ? (
        <ul className="space-y-2">
          {complaints.map((complaint) => (
            <ComplaintLine key={complaint.id} complaint={complaint} />
          ))}
        </ul>
      ) : null}
      {sent ? (
        <p ref={sentLine} tabIndex={-1} role="status" className="font-medium outline-none">
          {t(COMPLAINT_TEXT.sent)}
        </p>
      ) : null}
      {canFileNow && !hasOpen && !open ? (
        <div className="space-y-2">
          <p className="text-muted-foreground">{t(COMPLAINT_TEXT.intro)}</p>
          <Button
            ref={openButton}
            type="button"
            variant="outline"
            size="xl"
            className="px-4"
            onClick={() => {
              setOpen(true)
              setSent(false)
            }}
          >
            {t(COMPLAINT_TEXT.open)}
          </Button>
        </div>
      ) : null}
      {open ? (
        <div className="space-y-3">
          {/* The order form's radio group (arrow keys move between choices, one tab stop), rather than
              buttons that only claimed the radio role (row 83 review). */}
          <ChoicePills
            ref={firstField}
            label={t(COMPLAINT_TEXT.whatHappened)}
            options={RIDER_COMPLAINT_CATEGORIES.map((value) => ({ value, label: t(complaintCategoryLabel(value)) }))}
            value={category ?? ''}
            onValueChange={(value) => setCategory(value as RiderComplaintCategory)}
          />
          <Textarea
            aria-label={t(COMPLAINT_TEXT.textLabel)}
            placeholder={t(COMPLAINT_TEXT.textPlaceholder)}
            className="min-h-24 md:text-base"
            value={text}
            maxLength={COMPLAINT_TEXT_MAX_LENGTH}
            onChange={(event) => setText(event.target.value)}
          />
          <p className="text-right text-sm tabular-nums text-muted-foreground">
            {text.length}/{COMPLAINT_TEXT_MAX_LENGTH}
          </p>
          {error ? (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="xl" className="px-4" disabled={!canSend} onClick={send}>
              {t(COMPLAINT_TEXT.send)}
            </Button>
            <Button
              type="button"
              size="xl"
              variant="outline"
              className="px-4"
              disabled={sending}
              onClick={() => {
                setOpen(false)
                setError('')
              }}
            >
              {t(COMPLAINT_TEXT.cancel)}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
