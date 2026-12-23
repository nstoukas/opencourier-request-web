import { useCallback, useEffect, useRef, useState } from 'react'
import { TOO_MANY_REQUESTS_CODE } from '../i18n/serverText'

// Spec 0017 (AC-4). Loads once, then again every `intervalMs` while the tab is visible, and when the tab
// comes back into view. Only the first load shows as loading: a poll keeps the data on screen. A poll
// is skipped while a fetch is in flight, and an answer older than the latest request is dropped, so a
// slow poll can never overwrite the fresh answer a refetch (after a cancel, say) brought.
// `stop(data)` ends the polling once the data says nothing will change (an ended order).
export function usePolledFetch<T>(
  load: () => Promise<T>,
  options: { enabled: boolean; intervalMs?: number; stop?: (data: T) => boolean },
) {
  const { enabled, intervalMs = 30_000, stop } = options
  const [data, setData] = useState<T | undefined>(undefined)
  const [isLoading, setIsLoading] = useState<boolean>(enabled)
  // A failure is kept with the request function it came from. When the caller asks for something else, the old failure is
  // not this one's, not even in the one render before the effect below clears it (spec 0097, AC-19).
  const [failure, setFailure] = useState<{ load: () => Promise<T>; error: unknown } | undefined>(undefined)
  const error = failure?.load === load ? failure.error : undefined

  // useRef = a value that survives renders without causing one: the latest request's number, whether
  // a fetch is running, and whether polling has stopped.
  const latest = useRef(0)
  const inFlight = useRef(false)
  const stopped = useRef(false)
  const hasData = useRef(false)

  const run = useCallback(
    async (kind: 'first' | 'poll' | 'refetch') => {
      if (!enabled) return
      if (kind === 'poll' && (inFlight.current || stopped.current)) return
      const request = ++latest.current
      inFlight.current = true
      if (kind !== 'poll' && !hasData.current) setIsLoading(true)
      try {
        const answer = await load()
        if (request !== latest.current) return
        hasData.current = true
        setData(answer)
        setFailure(undefined)
        stopped.current = stop ? stop(answer) : false
      } catch (err) {
        if (request !== latest.current) return
        // A background refresh refused for too many requests (spec 0065) stays quiet: what is on screen stays, and
        // the next refresh tries again. A first load or a tap still shows it.
        const quiet =
          kind === 'poll' &&
          hasData.current &&
          // `as`: the error's type is unknown; this reads it as an object that may carry a code.
          (err as { code?: unknown } | null)?.code === TOO_MANY_REQUESTS_CODE
        if (!quiet) setFailure({ load, error: err })
      } finally {
        if (request === latest.current) {
          inFlight.current = false
          setIsLoading(false)
        }
      }
    },
    // `load` and `stop` come from the caller; it keeps them stable with useCallback.
    [enabled, load, stop],
  )

  useEffect(() => {
    stopped.current = false
    hasData.current = false
    // Another page or another order: the old answer is not this one's, so it goes and "loading" shows.
    setData(undefined)
    setFailure(undefined)
    void run('first')
  }, [run])

  // A separate effect, so a new interval (the chat sheet opening, spec 0034) keeps the answer on
  // screen and only changes how often it is asked again.
  useEffect(() => {
    if (!enabled) return
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void run('poll')
    }, intervalMs)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run('poll')
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [run, enabled, intervalMs])

  const refetch = useCallback(() => run('refetch'), [run])

  // Spec 0095 (AC-7): the answer of a change (a pause, say) says the new state itself, so it is shown at once. A read that
  // is still on its way began before the change, so its number is made old here and its answer is dropped.
  const replace = useCallback((update: (current: T | undefined) => T | undefined) => {
    latest.current += 1
    inFlight.current = false
    setIsLoading(false)
    setData(update)
  }, [])

  return { data, isLoading, error, refetch, replace }
}
