// Spec 0095 (AC-7): the frame reads the restaurant's own profile (its name, busy mode and pause) once for the whole page
// and hands it to the header, the strips, and Pause and Busy, so they never disagree and never each ask for themselves.
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { fetchPartnerProfile } from '../../api/manualRequestApi'
import { usePolledFetch } from '../../hooks/usePolledFetch'
import { serverNow } from '../../utils/serverClock'
import type { PartnerAvailability, PartnerProfileDto } from '../manual-request/types'

interface PortalProfile {
  // undefined until the first answer, and outside the signed in frame.
  profile: PartnerProfileDto | undefined
  availability: PartnerAvailability | undefined
  // Takes the answer of a pause, a resume or a busy change as the new state at once, then reads the profile again.
  applyAvailability: (availability: PartnerAvailability) => void
}

const NOT_KNOWN: PortalProfile = { profile: undefined, availability: undefined, applyAvailability: () => undefined }

const PortalProfileContext = createContext<PortalProfile>(NOT_KNOWN)

// A pause's end is on the server's clock, which we know to about a second. Asked a second after it, and once more in
// case the server was still a moment behind.
const AFTER_PAUSE_MS = [1_000, 6_000]

export function PortalProfileProvider({ children }: { children: ReactNode }) {
  const { data: profile, refetch, replace } = usePolledFetch(fetchPartnerProfile, { enabled: true })
  const availability = profile?.availability

  const applyAvailability = useCallback(
    (next: PartnerAvailability) => {
      // Before the first profile there is nothing to put it in; the read below brings it.
      replace((current) => (current ? { ...current, availability: next } : current))
      void refetch()
    },
    [replace, refetch],
  )

  // A pause that runs out while the page is open: asked again at that moment, not up to 30 s later.
  const pausedUntil = availability?.pausedUntil ?? null
  useEffect(() => {
    if (!pausedUntil) return
    const left = new Date(pausedUntil).getTime() - serverNow()
    if (!(left > 0)) return
    // The first read that says the pause is over changes `pausedUntil`, and that clears the second timer.
    const timers = AFTER_PAUSE_MS.map((after) => setTimeout(() => void refetch(), left + after))
    return () => timers.forEach(clearTimeout)
  }, [pausedUntil, refetch])

  // useMemo keeps the same object while nothing in it changed, so its readers don't redraw for nothing.
  const value = useMemo(() => ({ profile, availability, applyAvailability }), [profile, availability, applyAvailability])
  return <PortalProfileContext.Provider value={value}>{children}</PortalProfileContext.Provider>
}

export function usePortalProfile(): PortalProfile {
  return useContext(PortalProfileContext)
}
