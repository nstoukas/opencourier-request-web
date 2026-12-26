// ─────────────────────────────────────────────────────────────────────────────────────────────
// THE SERVER'S WORDS, in the reader's language (spec 0054, AC-6; row 124).
//
// The backend answers a refusal with an English sentence AND a `code` (plus `params` when the sentence
// has numbers, a time or a name in it). It also sends a dispatch stop's banner and the "not accepting
// orders" line by code (`messageCode`, `notAcceptingCode`) beside their English. This file turns a code
// into a sentence in the reader's language, from the templates in resources/serverEn.ts and serverEl.ts
// (a copy of the backend's own src/localization files), and falls back to the server's English for a
// code it does not know (a code newer than this copy, or a refusal that carries none).
//
// The templates use the subset of i18next syntax the backend's own renderer reads (its
// src/localization/translate.ts); this file renders them exactly as the backend and adminweb do
// (adminweb's src/i18n/serverText.ts is the same code, decision 47.31), rather than through i18next's
// own interpolation, whose nesting and list handling differ:
//   {{name}}            the value
//   {{name, clock}}     an ISO time shown as HH:mm on Greek time
//   {{name, list}}      a list of parts, "a, b and c" (Greek "a, b και c")
//   {{name, comma}}     a list of parts joined with ", "
//   {{name, money}}     cents, with the sibling `currency` value, as the language writes money ("3,50 €")
//   {{name, decimal}}   a number with the language's decimal mark, at most one decimal ("1,2")
//   {{name, day}}       an ISO time's day on Greek time, seen from now: "today", "tomorrow", "on 3 August"
//   {{name, when}}      an ISO time as HH:mm, and its day when that is not today ("09:00 tomorrow")
//   $t(server.enum.x.{{name}})   another key, looked up after the value is filled in
//
// A timeout is worded here too (row 124 review, decision 124.10): manualRequestFetch gives it the code
// REQUEST_TIMEOUT_CODE, and serverMessage shows the portal's own `common.requestTimedOut` for it.
//
// A failure the server never answered in words (no connection, a 5xx with no message, the proxy's
// "Backend unreachable.") gets the code NO_ANSWER_CODE from manualRequestFetch and the proxy (row 151,
// closing decision 124.2's KNOWN GAP). serverMessage answers undefined for it, so every caller shows its
// own sentence (`serverMessage(err, i18n) ?? t(...)`), in the reader's language: adminweb's rule
// (its serverErrorText returns undefined for an error with no statusCode).
// ─────────────────────────────────────────────────────────────────────────────────────────────
import type { i18n as I18n } from 'i18next'
import { formatMoney, formatTime } from '../utils/format'
import { serverNow } from '../utils/serverClock'
import { LOCALES, toLanguage, type Language } from './language'

const TIME_ZONE = 'Europe/Athens'

/**
 * The code manualRequestFetch gives a call the server did not answer in time. Not a server code: no
 * `server.error` template has it, so serverMessage words it from the portal's own `common.requestTimedOut`.
 */
export const REQUEST_TIMEOUT_CODE = 'REQUEST_TIMEOUT'

/**
 * Row 151: the code a failure gets when the server never answered in words: no connection, an error status
 * with no message in its body, or the partner proxy's 502 "Backend unreachable.". Not a server code either:
 * serverMessage answers undefined for it, so the page shows its own sentence instead of developer English.
 */
export const NO_ANSWER_CODE = 'NO_ANSWER'

// Spec 0065 (row 206): the code a 429 gets, whatever the backend said (its words are the throttler's English).
export const TOO_MANY_REQUESTS_CODE = 'TOO_MANY_REQUESTS'

// Row 290: how the backend says that a restaurant has no such order. It has no template for this code, so its English
// would show in the Greek portal. The sentence is checked too: a server from before row 292 sends "This order is older than
// 30 days..." with the same code. Since then that one has a code of its own, worded by serverEn.ts and serverEl.ts.
const ORDER_NOT_FOUND = { code: 'DELIVERY_NOT_FOUND', message: 'Delivery not found' }

/** Whether a failed call was refused for too many requests in a minute (spec 0065). */
export function isTooManyRequests(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === TOO_MANY_REQUESTS_CODE
}

// A value the server sends inside `params`. A "part" is a piece of sentence with its own template
// (only delivery records use them; refusals and banners send plain values), kept so the renderer
// stays line for line the backend's.
type ServerPart = { part: string; params: ServerParams }
type ServerParamValue = string | number | boolean | null | ServerPart | ServerPart[]
/** The values a coded sentence fills in, by name. */
export type ServerParams = { [name: string]: ServerParamValue }

// Each language's word for the last "and" of a list (no comma before it in either), as the backend has it.
const LIST_AND: Record<Language, string> = { el: 'και', en: 'and' }

// Each language's words for a day seen from today, as the backend's renderer has them.
const DAY_WORDS: Record<Language, { today: string; tomorrow: string; on: string }> = {
  el: { today: 'σήμερα', tomorrow: 'αύριο', on: 'στις' },
  en: { today: 'today', tomorrow: 'tomorrow', on: 'on' },
}

// Built once, since building a formatter is slow.
const GREEK_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })

// The YYYY-MM-DD day of a valid date on Greek time. formatToParts hands back the year, month and day as
// separate pieces, so the result never depends on how a locale orders or separates them (row 124 review).
function greekDay(date: Date): string {
  const parts = GREEK_DATE.formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

// "today", "tomorrow", or "on 3 August" (Greek "στις 3 Αυγούστου"), seen from now on Greek time, by the server's clock.
function dayText(language: Language, date: Date): string {
  const words = DAY_WORDS[language]
  const now = new Date(serverNow())
  if (greekDay(date) === greekDay(now)) return words.today
  // Noon plus a day lands on tomorrow's date whatever the clock change does.
  const tomorrow = new Date(`${greekDay(now)}T12:00:00Z`)
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  if (greekDay(date) === tomorrow.toISOString().slice(0, 10)) return words.tomorrow
  const dayMonth = new Intl.DateTimeFormat(LOCALES[language], { day: 'numeric', month: 'long', timeZone: TIME_ZONE })
  return `${words.on} ${dayMonth.format(date)}`
}

function listOf(language: Language, texts: string[]): string {
  if (texts.length <= 1) return texts.join('')
  return `${texts.slice(0, -1).join(', ')} ${LIST_AND[language]} ${texts[texts.length - 1]}`
}

// The raw template of `key` in a language, or null. getResource reads the texts as stored, before
// i18next fills anything in.
function lookup(i18n: I18n, language: Language, key: string): string | null {
  const value: unknown = i18n.getResource(language, 'translation', key)
  return typeof value === 'string' ? value : null
}

// A type predicate: inside `if (isPart(value))` TypeScript knows the value is a ServerPart.
function isPart(value: ServerParamValue): value is ServerPart {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function formatValue(
  i18n: I18n,
  language: Language,
  value: ServerParamValue | undefined,
  format: string | undefined,
  params: ServerParams,
): string {
  if (value === undefined || value === null) return ''
  if (Array.isArray(value)) {
    const texts = value.map((part) => render(i18n, language, `server.eventPart.${part.part}`, part.params))
    if (format === 'list') return listOf(language, texts)
    if (format === 'comma') return texts.join(', ')
    return texts.join('')
  }
  if (isPart(value)) return render(i18n, language, `server.eventPart.${value.part}`, value.params)
  if ((format === 'clock' || format === 'day' || format === 'when') && typeof value === 'string') {
    const date = new Date(value)
    // A value that is not a time is shown as it came (Intl would throw on an invalid date).
    if (Number.isNaN(date.getTime())) return value
    const time = formatTime(value, language)
    if (format === 'clock') return time
    const day = dayText(language, date)
    if (format === 'day') return day
    return day === DAY_WORDS[language].today ? time : `${time} ${day}`
  }
  if (format === 'money' && typeof value === 'number') {
    return formatMoney(value, typeof params.currency === 'string' ? params.currency : 'EUR', language)
  }
  if (format === 'decimal' && typeof value === 'number') {
    return new Intl.NumberFormat(LOCALES[language], { maximumFractionDigits: 1 }).format(value)
  }
  return String(value)
}

const PLACEHOLDER = /\{\{\s*(\w+)\s*(?:,\s*(\w+)\s*)?\}\}/g

function render(i18n: I18n, language: Language, key: string, params: ServerParams): string {
  const template = lookup(i18n, language, key) ?? lookup(i18n, 'en', key)
  if (template === null) return key
  const fill = (text: string) =>
    text.replace(PLACEHOLDER, (_match, name: string, format?: string) =>
      formatValue(i18n, language, params[name], format, params),
    )
  // Nested keys first, filling only the placeholders inside the key, so a value (an admin's reason, say)
  // is never read as a key itself.
  const nested = template.replace(/\$t\(([^)]*)\)/g, (_match, nestedKey: string) => {
    const resolved = fill(nestedKey)
    return lookup(i18n, language, resolved) ?? lookup(i18n, 'en', resolved) ?? resolved
  })
  return fill(nested)
}

function hasServerText(i18n: I18n, key: string): boolean {
  return lookup(i18n, 'en', key) !== null
}

// The template of `key` filled in, in the reader's language, or null if rendering throws (Intl on a value
// it cannot read, say). These sentences are drawn during render, in the dispatch banner and the order bar
// among others, and a throw there would take the page down; the callers show the server's English
// instead (row 124 review).
function safeRender(i18n: I18n, key: string, params: ServerParams): string | null {
  try {
    return render(i18n, toLanguage(i18n.language), key, params)
  } catch {
    return null
  }
}

// `typeof x === 'object'` is also true for null, hence the second check.
function asParams(value: unknown): ServerParams {
  return typeof value === 'object' && value !== null ? (value as ServerParams) : {}
}

// Row 263: a dispatch stop's sentence carries the admin's own words as `reasonText` when they wrote some
// ("road closed at the port"). No template has a place for them: the backend puts them after its English
// sentence, so the portal does the same after the sentence in the reader's language. They are the admin's
// words, shown as written and never translated. A sentence without them is left as it is.
function withReasonText(text: string, params: ServerParams): string {
  const reasonText = typeof params.reasonText === 'string' ? params.reasonText.trim() : ''
  // Row 263 ruling: joined with a colon, the sentence's closing full stop dropped, as the backend's English does.
  return reasonText ? `${text.replace(/\.\s*$/, '')}: ${reasonText}` : text
}

// A coded sentence in the reader's language, with the stop's written reason after it (row 263), or null if
// rendering throws (see safeRender).
function renderCoded(i18n: I18n, key: string, params: ServerParams): string | null {
  const text = safeRender(i18n, key, params)
  return text === null ? null : withReasonText(text, params)
}

/**
 * A sentence the server sends as a code with values beside its English (a dispatch stop's
 * `messageCode`, a restaurant's `notAcceptingCode`): the text of `server.<group>.<code>` in the
 * reader's language, else the server's English as sent (no code, or a code newer than this copy).
 */
export function codedSentenceText(
  i18n: I18n,
  group: 'error' | 'notice',
  code: string | null | undefined,
  params: unknown,
  english: string,
): string {
  const key = `server.${group}.${code}`
  // The server's English already ends with the written reason (row 263), so only a rendered sentence gains it.
  return code && hasServerText(i18n, key) ? (renderCoded(i18n, key, asParams(params)) ?? english) : english
}

// ── Refusals (AC-6) ──────────────────────────────────────────────────────────────────────────

/** The shape a failed partner call throws (manualRequestFetch sets these). */
export interface ServerError {
  message?: string
  code?: string
  statusCode?: number
  params?: Record<string, unknown>
}

/**
 * The words for a server's refusal in the reader's language, or undefined when it carried none (then
 * the caller shows its own sentence). A code with a template here wins; otherwise the error's own
 * message, which is the server's English. A failure the server never answered (NO_ANSWER_CODE) has none.
 * `i18n` is the page's i18next instance: `const { t, i18n } = useTranslation()` in a component.
 */
export function serverMessage(error: ServerError | null | undefined, i18n: I18n): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const message = typeof error.message === 'string' && error.message.length > 0 ? error.message : undefined
  // No answer in time: the portal's own sentence in the reader's language, not the developer English.
  if (error.code === REQUEST_TIMEOUT_CODE) return i18n.t('common.requestTimedOut')
  // Too many requests in a minute (spec 0065): the portal's own sentence.
  if (error.code === TOO_MANY_REQUESTS_CODE) return i18n.t('common.tooManyRequests')
  // No words from the server (row 151): the caller's own sentence, never "Request failed (HTTP 500)".
  if (error.code === NO_ANSWER_CODE) return undefined
  // No such order (row 290): the portal's own sentence.
  if (error.code === ORDER_NOT_FOUND.code && message === ORDER_NOT_FOUND.message) return i18n.t('common.orderNotFound')
  if (typeof error.code === 'string' && hasServerText(i18n, `server.error.${error.code}`)) {
    // A throw while rendering shows the server's English instead (or, with none, the caller's sentence).
    // A refusal during a dispatch stop shows the stop's written reason after its sentence (row 263).
    return renderCoded(i18n, `server.error.${error.code}`, asParams(error.params)) ?? message
  }
  return message
}
