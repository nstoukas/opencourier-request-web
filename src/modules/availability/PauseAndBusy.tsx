// Spec 0095 (AC-9, AC-10): the two buttons beside the heading of New order and My Orders. What they turn on shows as a
// strip under the header, and is ended there.
import { useEffect, useRef, useState } from 'react'
import { Fire, Pause } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../admin-web-components'
import { pausePartner, setPartnerBusy } from '../../api/manualRequestApi'
import type { ShownMessage } from '../../i18n/shownMessage'
import type { PartnerAvailability } from '../manual-request/types'
import { availabilityFailure } from '../portal/components/RestaurantStrips'
import { focusPageHeading } from '../portal/focusHeading'
import { usePortalProfile } from '../portal/portalProfile'
import { ChoiceDialog } from './ChoiceDialog'

// The lengths the server takes (spec 0029), each pause with its label's translation key and the number it shows.
const BUSY_OPTIONS = [5, 10, 15, 20, 30]
const PAUSE_OPTIONS = [
  { minutes: 15, labelKey: 'availability.pauseMinutes', count: 15 },
  { minutes: 30, labelKey: 'availability.pauseMinutes', count: 30 },
  { minutes: 60, labelKey: 'availability.pauseHours', count: 1 },
  { minutes: 120, labelKey: 'availability.pauseHours', count: 2 },
]

export function PauseAndBusy() {
  const { t, i18n } = useTranslation()
  const { availability, applyAvailability } = usePortalProfile()
  const [asking, setAsking] = useState<'pause' | 'busy' | null>(null)
  const pauseRef = useRef<HTMLButtonElement>(null)
  const busyRef = useRef<HTMLButtonElement>(null)

  const enabled = availability !== undefined && availability.disabledAt === null
  const canPause = enabled && availability.pausedUntil === null
  const canBusy = enabled && availability.busyExtraMinutes === null

  // Paused, busy or disabled meanwhile, from another tab or by the co-op: the question has no meaning any more, and the
  // strip that appeared says why. `asking` itself is cleared too, or the dialog would open again when that state ends.
  const pauseOpen = asking === 'pause' && canPause
  const busyOpen = asking === 'busy' && canBusy
  const moot = asking !== null && !pauseOpen && !busyOpen
  useEffect(() => {
    if (moot) setAsking(null)
  }, [moot])

  const act = async (request: () => Promise<PartnerAvailability>): Promise<ShownMessage | null> => {
    try {
      applyAvailability(await request())
      setAsking(null)
      return null
    } catch (error) {
      return availabilityFailure(error, i18n)
    }
  }

  // The button is gone after a yes; then the page's heading takes the focus.
  const giveFocusBack = (button: HTMLButtonElement | null) => (button ? button.focus() : focusPageHeading())

  return (
    <>
      {canPause ? (
        <Button ref={pauseRef} type="button" variant="outline" size="xl" onClick={() => setAsking('pause')}>
          <Pause className="mr-2 size-5" />
          {t('availability.pause')}
        </Button>
      ) : null}
      {canBusy ? (
        <Button ref={busyRef} type="button" variant="outline" size="xl" onClick={() => setAsking('busy')}>
          <Fire className="mr-2 size-5" />
          {t('availability.busy')}
        </Button>
      ) : null}
      <ChoiceDialog
        open={pauseOpen}
        title={t('availability.pauseTitle')}
        line={t('availability.pauseLine')}
        pillsLabel={t('availability.pauseFor')}
        options={PAUSE_OPTIONS.map((option) => ({
          value: String(option.minutes),
          label: t(option.labelKey, { count: option.count }),
        }))}
        action={t('availability.pause')}
        onAct={(minutes) => act(() => pausePartner(Number(minutes)))}
        onClose={() => setAsking(null)}
        onClosed={() => giveFocusBack(pauseRef.current)}
      />
      <ChoiceDialog
        open={busyOpen}
        title={t('availability.busyTitle')}
        line={t('availability.busyLine')}
        pillsLabel={t('availability.busyExtra')}
        options={BUSY_OPTIONS.map((minutes) => ({
          value: String(minutes),
          label: t('availability.busyOption', { count: minutes }),
        }))}
        action={t('availability.busyStart')}
        onAct={(minutes) => act(() => setPartnerBusy(Number(minutes)))}
        onClose={() => setAsking(null)}
        onClosed={() => giveFocusBack(busyRef.current)}
      />
    </>
  )
}
