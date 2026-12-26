// Spec 0095 (AC-4 to AC-6): what stops or changes new orders, right under the header on every page. All that hold are
// shown, the most serious first: "paused by you" and "stopped by the storm" are two facts, and each ends by itself.
import { useEffect, useState, type MouseEvent } from 'react'
import { ClockCountdown, CloudWarning, Fire, Pause, Prohibit, StopCircle } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../admin-web-components'
import {
  clearPartnerBusy,
  resumePartner,
  useDispatchStateQuery,
  type DispatchState,
  type DispatchStopView,
} from '../../../api/manualRequestApi'
import { codedSentenceText, serverMessage } from '../../../i18n/serverText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '../../../i18n/shownMessage'
import { serverNow } from '../../../utils/serverClock'
import type { PartnerAvailability } from '../../manual-request/types'
import { focusPageHeading } from '../focusHeading'
import { usePortalProfile } from '../portalProfile'
import { Strip } from './Strip'

export function RestaurantStrips() {
  const { availability } = usePortalProfile()
  // One question for the stop and the harsh weather supplement: they come in the same answer.
  const { data: dispatch } = useDispatchStateQuery()
  return (
    <>
      {availability ? <AvailabilityStrips availability={availability} /> : null}
      <DispatchStrip data={dispatch} />
      {availability && availability.disabledAt === null && availability.busyExtraMinutes !== null ? (
        <BusyStrip minutes={availability.busyExtraMinutes} />
      ) : null}
      <HarshWeatherStrip data={dispatch} />
    </>
  )
}

// Disabled by the co-op, else paused by the restaurant (spec 0029). The sentence is the server's own, the one a refused
// order gets, worded from its code in the reader's language.
function AvailabilityStrips({ availability }: { availability: PartnerAvailability }) {
  const { t, i18n } = useTranslation()
  const line = availability.notAcceptingReason
    ? codedSentenceText(
        i18n,
        'error',
        availability.notAcceptingCode,
        availability.notAcceptingParams,
        availability.notAcceptingReason,
      )
    : null

  if (availability.disabledAt !== null) {
    return <Strip tone="red" icon={Prohibit} title={t('availability.disabled')} line={line} testId="strip-disabled" />
  }
  return availability.pausedUntil === null ? null : <PausedStrip line={line} />
}

// Its own component, so a Resume that failed is forgotten with the strip and does not come back with the next pause.
function PausedStrip({ line }: { line: string | null }) {
  const { t } = useTranslation()
  const resume = useStripAction(resumePartner)
  return (
    <Strip
      tone="yellow"
      icon={Pause}
      title={t('availability.paused')}
      line={line}
      error={resume.error}
      testId="strip-paused"
    >
      <Button type="button" variant="outline" size="xl" disabled={resume.sending} onClick={resume.run}>
        {t('availability.resume')}
      </Button>
    </Strip>
  )
}

// Spec 0014 (AC-6): dispatch is stopped for heat or a storm, or a stop starts within 12 hours. The sentence comes from
// the server by code; the admin's written reason follows it when there is one (row 263).
function DispatchStrip({ data }: { data: DispatchState | undefined }) {
  const { t, i18n } = useTranslation()
  const sentence = (stop: DispatchStopView) =>
    codedSentenceText(i18n, 'notice', stop.messageCode, stop.messageParams, stop.message)

  if (data?.current) {
    return (
      <Strip
        tone="red"
        icon={StopCircle}
        title={t('dispatch.stoppedTitle')}
        line={sentence(data.current)}
        testId="strip-dispatch-stopped"
      />
    )
  }
  if (data?.next) {
    return (
      <Strip
        tone="blue"
        icon={ClockCountdown}
        title={t('dispatch.stopsSoonTitle')}
        line={sentence(data.next)}
        testId="strip-dispatch-soon"
      />
    )
  }
  return null
}

// The longest wait a browser timer can hold, about 24 days; a longer one would fire at once.
const LONGEST_TIMER_MS = 2 ** 31 - 1

// Spec 0112 (AC-19): why prices are higher now, "Harsh weather supplement is on (rain), until 17:00." It goes at its end
// time without waiting for the server's next answer.
function HarshWeatherStrip({ data }: { data: DispatchState | undefined }) {
  const { i18n } = useTranslation()
  const on = data?.weatherSupplement ?? null
  const endsAt = on?.endsAt ? Date.parse(on.endsAt) : null
  // Draws once more at the end time; the comparison below then says it is over.
  const [, redraw] = useState(0)
  useEffect(() => {
    // The server's clock, so a computer with a wrong one shows it right.
    const wait = endsAt === null ? 0 : endsAt - serverNow()
    if (wait <= 0) return
    const timer = setTimeout(() => redraw((count) => count + 1), Math.min(wait, LONGEST_TIMER_MS))
    return () => clearTimeout(timer)
  }, [endsAt])

  if (!on || (endsAt !== null && endsAt <= serverNow())) return null
  return (
    <Strip
      tone="blue"
      icon={CloudWarning}
      title={codedSentenceText(i18n, 'notice', on.messageCode, on.messageParams, on.message)}
      testId="strip-harsh-weather"
    />
  )
}

function BusyStrip({ minutes }: { minutes: number }) {
  const { t } = useTranslation()
  const stop = useStripAction(clearPartnerBusy)
  return (
    <Strip
      tone="blue"
      icon={Fire}
      title={t('availability.busyOn', { minutes })}
      error={stop.error}
      testId="strip-busy"
    >
      <Button type="button" variant="outline" size="xl" disabled={stop.sending} onClick={stop.run}>
        {t('availability.stopBusy')}
      </Button>
    </Strip>
  )
}

// A strip's own button: one request at a time. Its answer is the new state, which takes the strip away; the button that
// held the focus goes with it, so the focus moves to the page's heading first.
function useStripAction(request: () => Promise<PartnerAvailability>) {
  const { t, i18n } = useTranslation()
  const { applyAvailability } = usePortalProfile()
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<ShownMessage | null>(null)

  const run = async (event: MouseEvent<HTMLButtonElement>) => {
    const button = event.currentTarget
    setSending(true)
    setFailure(null)
    try {
      const availability = await request()
      // Only when the focus is still on the button (or nowhere: some browsers drop it when a button goes off). A
      // restaurant that went on typing in the form keeps its field.
      if (document.activeElement === button || document.activeElement === document.body) focusPageHeading()
      applyAvailability(availability)
    } catch (error) {
      setFailure(availabilityFailure(error, i18n))
    } finally {
      setSending(false)
    }
  }

  return { run, sending, error: failure ? showMessage(failure, t) : null }
}

// The server's own words for a refused change, else ours. Kept as a message, so it follows a switch of language.
export function availabilityFailure(error: unknown, i18n: Parameters<typeof serverMessage>[1]): ShownMessage {
  const words = serverMessage(error as Error, i18n)
  return words ? textMessage(words) : keyMessage('availability.changeFailed')
}
