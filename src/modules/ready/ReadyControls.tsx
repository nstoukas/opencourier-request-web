import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../admin-web-components'
import { delayDeliveryReady, markDeliveryFoodReady } from '../../api/manualRequestApi'
import { useFormat } from '../../i18n/useFormat'
import { serverMessage } from '../../i18n/serverText'
import {
  MAX_READY_AFTER_CREATION_MINUTES,
  READY_DELAY_OPTIONS,
  ReadyFields,
  allowedDelays,
  nextDelayCutMs,
  readyView,
} from './readyState'
import { serverNow } from '../../utils/serverClock'

// setTimeout's longest wait (about 24.8 days); a longer one fires at once.
const LONGEST_TIMER_MS = 2_147_483_647

type Props = {
  deliveryId: string
  order: ReadyFields
  // Called after a change went through, so the page can fetch its list again.
  onChanged?: () => void
  // Spec 0046 (cross check 9): the other legs of a multi leg order. A tap applies to every one of them too,
  // one call per leg, each with its own ready time. Absent for a single delivery.
  otherLegs?: { id: string; readyAt: string | null; legLabel: string }[]
  // My Orders: when the pressed button goes with its own answer, the focus moves to this card's ready line, not to the
  // page's top.
  keepsFocus?: boolean
}

type ReadyAction = (deliveryId: string, readyAt: string | null) => Promise<ReadyFields>

// Spec 0023 (AC-8): the ready time with "+5", "+10", "+15" and "Food ready". The answer of a tap is
// shown at once, not at the next 30 s poll; a newer order from the page (a poll) replaces it.
export function ReadyControls({ deliveryId, order, onChanged, otherLegs = [], keepsFocus = false }: Props) {
  const { t, i18n } = useTranslation()
  const format = useFormat()
  const [shown, setShown] = useState<ReadyFields>(order)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  // Row 248: bumped when a delay button's timer fires, so the component draws again and hides it. The timer's
  // effect below follows it too, so a timer that fired a little early is set again (review of 248).
  const [cutTick, setCutTick] = useState(0)
  // agy's review of row 10: each other leg's ready time as our last tap left it, with the time the page
  // showed for that leg then. Until the page reads the legs again, the next tap sends the answer, not the
  // old time (which the backend refuses, so the legs' times drift apart and a leg rider waits, charged to
  // the restaurant as wait pay). A `Record<string, X>` is an object keyed by the leg's id.
  const [legAnswers, setLegAnswers] = useState<Record<string, { pageHad: string | null; readyAt: string | null }>>({})

  // The time to send for a leg: our own last answer while the page still shows what it showed at that tap
  // (a reread that has not landed, or a slow poll that started before it); the page's time once it moved.
  const readyAtToSend = (leg: { id: string; readyAt: string | null }): string | null => {
    const answer = legAnswers[leg.id]
    return answer && answer.pageHad === leg.readyAt ? answer.readyAt : leg.readyAt
  }

  // The page's own copy moved on (a poll, another tab): show that. The effect follows the three fields, not
  // the `order` object, which every page builds anew on each render: following the object would put the
  // page's copy back over a tap's answer at every render (row 133). Taking the fields out first
  // (destructuring) lets lint see that they are all the effect reads.
  const { status, readyAt, foodReadyAt } = order
  useEffect(() => {
    setShown({ status, readyAt, foodReadyAt })
  }, [status, readyAt, foodReadyAt])

  // Row 392: a useRef value survives re-renders without causing one. These hold the ready line and the last pressed button.
  const readyLine = useRef<HTMLParagraphElement>(null)
  const pressed = useRef<HTMLButtonElement | null>(null)

  const run = async (action: ReadyAction) => {
    // The buttons stay focusable while a tap is sent (aria-disabled), so a second tap is stopped here.
    if (sending) return
    setSending(true)
    setError('')
    // The backend's own sentence ("The ready time just changed. Look again.") when this delivery refuses.
    let ownError = ''
    try {
      const updated = await action(deliveryId, shown.readyAt)
      setShown({ status: updated.status, readyAt: updated.readyAt, foodReadyAt: updated.foodReadyAt })
    } catch (err: any) {
      ownError = serverMessage(err, i18n) || t('ready.changeFailed')
    }
    // Spec 0046: then each other leg, so the whole order moves together, even when the first refused (row 10
    // review). A leg that refuses (already picked up, say) is named; the others still go.
    const refused: string[] = []
    const answers: Record<string, { pageHad: string | null; readyAt: string | null }> = {}
    for (const leg of otherLegs) {
      try {
        const updated = await action(leg.id, readyAtToSend(leg))
        answers[leg.id] = { pageHad: leg.readyAt, readyAt: updated.readyAt }
      } catch (legError: any) {
        refused.push(`${leg.legLabel}: ${serverMessage(legError, i18n) || t('ready.notChanged')}`)
      }
    }
    // `{ ...a, ...b }` copies both objects into a new one, b's entries winning.
    setLegAnswers((before) => ({ ...before, ...answers }))
    setError([ownError, ...refused].filter(Boolean).join(' · '))
    // A fresh copy at once, so "look again" shows the current time rather than waiting for the next poll.
    onChanged?.()
    setSending(false)
  }

  // From the page's copy: a ready tap never changes it.
  const view = readyView({ ...shown, foodLeftShop: order.foodLeftShop })
  // Row 248 (F14): only the delays the backend would still take, by its rule and on its clock. The placed time
  // comes from the page's copy: it never changes, and a tap's answer is not needed for it.
  const timing: ReadyFields = { ...shown, createdAt: order.createdAt }
  const delays = allowedDelays(timing, serverNow())
  const cutAtMs = view === 'actions' ? nextDelayCutMs(timing, serverNow()) : null

  // A timer for the moment the next shown delay would start being refused, so it goes away then rather than
  // at the next poll. One millisecond past the cut, as the backend still takes a delay landing exactly on it.
  // The wait is worked out on the clock difference known now; a later answer can move that difference, so the
  // timer may fire while the cut is still ahead. Then the redraw gives the same `cutAtMs`, and only `cutTick`
  // changing runs this effect again, so it waits again for what is left, until the cut has passed.
  useEffect(() => {
    if (cutAtMs === null) return
    const waitMs = Math.min(Math.max(cutAtMs - serverNow() + 1, 0), LONGEST_TIMER_MS)
    const timer = setTimeout(() => setCutTick((tick) => tick + 1), waitMs)
    return () => clearTimeout(timer)
  }, [cutAtMs, cutTick])

  // After every render: the button can go with the tap's answer or with the next read (as in useFocusAfterAction).
  useEffect(() => {
    if (!keepsFocus || !pressed.current || pressed.current.isConnected) return
    pressed.current = null
    // Only when the focus was lost with the button. preventScroll: the list stays where it is.
    if (document.activeElement === document.body) readyLine.current?.focus({ preventScroll: true })
  })
  // Below the effect above, so that one sees the answer first: once it is drawn, a button that goes later (the rider took
  // the food) moves nothing.
  useEffect(() => {
    pressed.current = null
  }, [status, readyAt, foodReadyAt])

  if (view === 'none' && !shown.readyAt) return null

  return (
    <div className="space-y-2" data-testid="ready-controls">
      <p ref={readyLine} tabIndex={-1} className="font-medium outline-none">
        {view === 'ready'
          ? t('ready.foodReadyAt', { atTime: format.atTime(shown.foodReadyAt) })
          : t('ready.readyAt', { atTime: format.atTime(shown.readyAt) })}
      </p>
      {view === 'actions' ? (
        <div className="flex flex-wrap gap-2">
          {/* aria-disabled, not disabled: a button that is off loses the keyboard focus (as on OrderCard). */}
          {delays.map((minutes) => (
            <Button
              key={minutes}
              type="button"
              variant="outline"
              size="xl"
              className="px-4 aria-disabled:opacity-50"
              aria-disabled={sending}
              onClick={(event) => {
                pressed.current = event.currentTarget
                void run((id, readyAt) => delayDeliveryReady(id, minutes, readyAt))
              }}
            >
              +{minutes}
            </Button>
          ))}
          <Button
            type="button"
            size="xl"
            className="px-4 aria-disabled:opacity-50"
            aria-disabled={sending}
            onClick={(event) => {
              pressed.current = event.currentTarget
              void run((id) => markDeliveryFoodReady(id))
            }}
          >
            {t('ready.foodReady')}
          </Button>
        </div>
      ) : null}
      {/* Row 248: a delay that would be refused is not shown, and this says why, beside the buttons. */}
      {view === 'actions' && delays.length < READY_DELAY_OPTIONS.length ? (
        <p className="text-sm text-muted-foreground" data-testid="ready-delay-limit">
          {t('ready.delayLimit', { count: MAX_READY_AFTER_CREATION_MINUTES / 60 })}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
