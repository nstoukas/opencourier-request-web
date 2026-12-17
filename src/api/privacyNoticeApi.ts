import { manualRequestFetch } from './manualRequestApi'

// Spec 0078 (AC-22, AC-25): the restaurants' privacy notice as anyone reads it.
export interface PublicNotice {
  // Markdown, the markers already filled with the co-op's settings.
  content: string
  // True until the co-op first approves it: the page then says it is a draft.
  isDraft: boolean
  approvedAt: string | null
}

// What the signed in restaurant gets on top (AC-24, AC-25).
export interface RestaurantNotice extends PublicNotice {
  // The version shown once on its own; null while there is none to show (no approval yet).
  showVersion: string | null
  // The customers' notice, to pass on to customers; null while the co-op has no public address set.
  customerNoticeUrl: string | null
}

// Through this site's own route, signed in or not (the browser does not know the backend's address).
export async function fetchPublicRestaurantNotice(language: 'el' | 'en', signal?: AbortSignal): Promise<PublicNotice> {
  const response = await fetch(`/api/privacy-notice?lang=${language}`, { signal })
  if (!response.ok) throw new Error(`The notice could not be read (HTTP ${response.status})`)
  return (await response.json()) as PublicNotice
}

// Signed in only: the restaurant's notice in its account's language, through the partner proxy.
export function fetchRestaurantNotice(): Promise<RestaurantNotice> {
  return manualRequestFetch<RestaurantNotice>('/config/privacy-notice')
}
