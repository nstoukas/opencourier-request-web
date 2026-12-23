import { useEffect, useRef, useState } from 'react'
import { useListManualRequestDeliveriesQuery } from '../../api/manualRequestApi'
import type { PartnerDeliveryState } from '../manual-request/types'
import { useOrderSearchMemory } from './orderSearchMemory'

const PER_PAGE = 20
const SEARCH_PAUSE_MS = 300
const MIN_SEARCH_LENGTH = 2

// What is sent for a typed text: nothing below two characters, where the "#" of a code does not count (AC-11).
export function searchFor(text: string): string {
  const trimmed = text.trim()
  return trimmed.replace(/^#/, '').trim().length >= MIN_SEARCH_LENGTH ? trimmed : ''
}

/**
 * My Orders' list for a tab: the search text, the page and the answer that belongs to both (spec 0097). An answer for
 * another tab, search or page counts as none, so nothing old is shown, said or acted on (AC-19).
 */
export function useOrderList(state: PartnerDeliveryState) {
  const memory = useOrderSearchMemory()
  const [text, setText] = useState(memory?.current ?? '')
  const [search, setSearch] = useState(() => searchFor(text))

  const changeText = (next: string) => {
    if (memory) memory.current = next
    setText(next)
    // A cleared field shows the whole tab at once; typing waits for a pause (the effect below).
    if (next === '') setSearch('')
  }

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchFor(text)), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text])

  // The page is kept with the tab and search it was chosen for. For any other it is 1, so no request takes an old page
  // into a new list (AC-10).
  const listKey = `${state} ${search}`
  const [chosen, setChosen] = useState({ listKey, page: 1 })
  const page = chosen.listKey === listKey ? chosen.page : 1
  // Forget the old choice, or coming back to a tab would open its old page. React allows a set during the render when it
  // is behind a condition that the set itself ends; it draws again at once.
  if (chosen.listKey !== listKey) setChosen({ listKey, page: 1 })
  const setPage = (next: number) => setChosen({ listKey, page: next })

  const { data, error, refetch } = useListManualRequestDeliveriesQuery({ state, search, page, perPage: PER_PAGE })
  const { asked } = data ?? {}
  const isForThis = asked?.state === state && asked.search === search && asked.page === page

  // The page is gone: orders ended while it was open. Ask for the last one there is, and wait for that (AC-17).
  const lastPage = Math.max(1, data?.pagination?.totalPages ?? 1)
  const isPastTheEnd = isForThis && page > lastPage
  useEffect(() => {
    if (isPastTheEnd) setChosen({ listKey, page: lastPage })
  }, [isPastTheEnd, listKey, lastPage])

  const answer = isForThis && !isPastTheEnd ? data : undefined

  // The last counts, with the search they are for: another tab or page keeps them on screen while it loads (AC-12).
  const lastCounts = useRef<{ search: string; counts: Record<PartnerDeliveryState, number> } | null>(null)
  if (answer?.counts) lastCounts.current = { search, counts: answer.counts }
  // Typed on, and the new text is not asked yet: the numbers would be the old text's.
  const isTyping = searchFor(text) !== search
  const counts = search && !isTyping && lastCounts.current?.search === search ? lastCounts.current.counts : null

  // The period hardly ever changes, so it too stays while a list loads.
  const lastDays = useRef<number | undefined>(undefined)
  if (answer?.historyDays) lastDays.current = answer.historyDays

  return {
    text,
    changeText,
    search,
    listKey,
    setPage,
    answer,
    error,
    refetch,
    counts,
    historyDays: lastDays.current,
  }
}
