import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface SearchResultStatusProps {
  // The tab and search on screen.
  listKey: string
  isSearching: boolean
  // The sentence for this list's answer, or null until it arrives.
  sentence: string | null
}

/**
 * Says a search's result once to a screen reader (spec 0097, AC-15): when the first answer for a tab and search arrives,
 * and not again for another page or a refresh. The box is always on the page, or its text might not be read.
 */
export function SearchResultStatus({ listKey, isSearching, sentence }: SearchResultStatusProps) {
  const { t } = useTranslation()
  const [said, setSaid] = useState<{ listKey: string; sentence: string } | null>(null)
  useEffect(() => {
    if (!isSearching) setSaid(null)
    // The updater keeps what was said for this same list, so a later answer changes nothing.
    else if (sentence) setSaid((before) => (before?.listKey === listKey ? before : { listKey, sentence }))
  }, [isSearching, listKey, sentence])
  return (
    <p role="status" aria-label={t('orders.searchLabel')} className="sr-only">
      {isSearching && said?.listKey === listKey ? said.sentence : ''}
    </p>
  )
}
