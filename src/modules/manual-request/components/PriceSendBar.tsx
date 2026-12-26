/**
 * The order form's one button, Get price then Send order, with what it needs above it: the price, or
 * that the price expired, or why a call failed (spec 0006, AC-12 and AC-13). Fixed to the bottom of
 * the screen below 768 px, so it is always under the thumb; at the end of the column from 768 px.
 */
import React, { useEffect, useRef, useState } from 'react'
import { Alert, AlertDescription, Button, Spinner } from '../../../admin-web-components'
import { useTranslation } from 'react-i18next'
import { useFormat } from '../../../i18n/useFormat'
import { ManualRequestQuoteDto } from '../types'
import { legPriceLines } from '../utils/legs'
import { harshWeatherLine } from '../utils/harshWeather'

// needs price → pricing → priced → sending; a priced order can also become expired.
export type BarPhase = 'needs-price' | 'pricing' | 'priced' | 'expired' | 'sending'

// The button's words in each phase, as translation keys.
const BUTTON_TEXT: Record<BarPhase, string> = {
  'needs-price': 'bar.getPrice',
  pricing: 'bar.gettingPrice',
  priced: 'bar.sendOrder',
  expired: 'bar.getNewPrice',
  sending: 'bar.sending',
}

// How long the count of refused fields stands still before a screen reader hears it, and how long the words stay.
const COUNT_SETTLE_MS = 300
const COUNT_SAID_MS = 2_000

interface PriceSendBarProps {
  phase: BarPhase
  // The price shown, with the drop off address it was made for.
  quote: ManualRequestQuoteDto | null
  // Spec 0046 (AC-2): one quote per box when the order goes as legs; the total line is built from them.
  // Optional, so a single box needs nothing new.
  quotes?: ManualRequestQuoteDto[]
  pricedAddress: string | null
  // A failed price or send, in plain words.
  error: string | null
  // True when no price can be asked for at all (the restaurant's pickup is not usable, or it takes no orders).
  disabled: boolean
  // Row 248 (F15): why the button is off, in plain words, shown right above it, so the reason sits where the
  // restaurant is looking and not only in the banner at the top of a long form. Optional: absent says nothing.
  disabledReason?: string | null
  // Spec 0095 (AC-24): how many fields Get price refused and are still wrong. 0 says nothing.
  refusedCount?: number
  // How often Get price was pressed: each refused press says the count again.
  tries?: number
  onSend: () => void
  // The bar's height, so the form can keep its last field clear of a fixed bar.
  onHeightChange: (height: number) => void
}

export function PriceSendBar({
  phase,
  quote,
  quotes = [],
  pricedAddress,
  error,
  disabled,
  disabledReason = null,
  refusedCount = 0,
  tries = 0,
  onSend,
  onHeightChange,
}: PriceSendBarProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const barRef = useRef<HTMLDivElement>(null)

  // ResizeObserver: tells us whenever the bar's size changes (a price or an error appears). Older test
  // browsers have none, and then the form simply gets no extra padding.
  useEffect(() => {
    const bar = barRef.current
    if (!bar || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => onHeightChange(bar.offsetHeight))
    observer.observe(bar)
    return () => observer.disconnect()
  }, [onHeightChange])

  // Get price and Get a new price submit the form (so its rules run); Send order sends the priced order.
  const sends = phase === 'priced' || phase === 'sending'
  const busy = phase === 'pricing' || phase === 'sending'
  const showsPrice = quote && (phase === 'priced' || phase === 'sending')
  // While the button is off with a reason, the reason takes the error's place: an error from before is
  // stale, and pressing Enter on the blocked form gives the same sentence (row 248).
  const reason = disabled && disabledReason ? disabledReason : null
  const shownError = reason ? null : error
  // Beside a price too: an item without a name is refused at Send, and the price stays.
  const showsCount = !reason && refusedCount > 0 && !busy
  // The hint is for a bar with nothing else to say.
  const showsHint = phase === 'needs-price' && !reason && !shownError && !showsCount

  return (
    <div
      ref={barRef}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] shadow-up md:static md:rounded-xl md:border md:border-border-strong md:pb-0 md:shadow-none"
    >
      {/* On a phone the button stands under the words; from 768 px beside them. */}
      <div className="flex w-full flex-col gap-3 px-4 py-3 md:flex-row md:flex-wrap md:items-center md:justify-between">
        {shownError ? (
          <Alert variant="destructive" className="md:basis-full">
            <AlertDescription className="text-base">{shownError}</AlertDescription>
          </Alert>
        ) : null}

        {reason ? (
          // role="status": a screen reader says the reason when it appears (a pause from another tab, the co-op's
          // disable), not only when it reaches the button, which most browsers skip with Tab while it is off.
          <p id="price-bar-blocked" role="status" className="text-base font-medium" data-testid="price-bar-blocked">
            {reason}
          </p>
        ) : null}

        <RefusedCount count={showsCount ? refusedCount : 0} tries={tries} />

        {showsHint ? <p className="text-base text-muted-foreground">{t('bar.fillIn')}</p> : null}

        {/* aria-live: a screen reader says the price when it arrives, and says when it expired. Empty, it takes no room
            but stays in the page: a region that was not there is not always listened to. */}
        <div aria-live="polite" className="min-w-0 empty:sr-only md:flex-1">
          {phase === 'expired' ? (
            <>
              {/* The old price stays, struck through, so the restaurant sees what it was. */}
              {quote ? (
                <p className="text-2xl font-bold tabular-nums text-muted-foreground line-through">
                  {priceText(quote, quotes, format)}
                </p>
              ) : null}
              <p className="text-base font-medium text-destructive">{t('bar.expired')}</p>
            </>
          ) : showsPrice ? (
            <PriceSummary quote={quote} quotes={quotes} pricedAddress={pricedAddress} />
          ) : null}
        </div>

        <Button
          type={sends ? 'button' : 'submit'}
          size="xl"
          className="w-full md:ml-auto md:w-72"
          disabled={disabled || busy}
          // aria-describedby: a screen reader reads the reason with the greyed button.
          aria-describedby={reason ? 'price-bar-blocked' : undefined}
          onClick={sends ? onSend : undefined}
        >
          {busy ? <Spinner className="mr-2" /> : null}
          {t(BUTTON_TEXT[phase])}
        </Button>
      </div>
    </div>
  )
}

// "Check 5 fields": the line follows each field put right. A screen reader can read it there, but is told only when the
// count appears and at each refused press, not at each step down; that is the second line, empty again once it is said.
function RefusedCount({ count, tries }: { count: number; tries: number }) {
  const { t } = useTranslation()
  const [said, setSaid] = useState(0)
  const saidForTry = useRef<number | null>(null)

  // It waits until the count stands still, because Get price can open the typed address and fill its town a moment
  // later, and the ear would then hear one field more than the eye sees.
  useEffect(() => {
    if (count === 0) {
      saidForTry.current = null
      setSaid(0)
      return
    }
    if (saidForTry.current === tries) return
    const timer = setTimeout(() => {
      saidForTry.current = tries
      setSaid(count)
    }, COUNT_SETTLE_MS)
    return () => clearTimeout(timer)
  }, [count, tries])

  useEffect(() => {
    if (said === 0) return
    const timer = setTimeout(() => setSaid(0), COUNT_SAID_MS)
    return () => clearTimeout(timer)
  }, [said])

  return (
    <>
      {count > 0 ? (
        <p className="text-base font-medium text-destructive" data-testid="price-bar-count">
          {t('bar.checkFields', { count })}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {said > 0 ? t('bar.checkFields', { count: said }) : ''}
      </p>
    </>
  )
}

// The big figure: one box's price, or its range; for more boxes what the customer pays, the sum of the legs (row 10).
function priceText(quote: ManualRequestQuoteDto, quotes: ManualRequestQuoteDto[], format: ReturnType<typeof useFormat>): string {
  if (quotes.length > 1) {
    return format.money(quotes.reduce((sum, leg) => sum + leg.quoteRangeFrom, 0), quote.currency)
  }
  const priceFrom = format.money(quote.quoteRangeFrom, quote.currency)
  const priceTo = format.money(quote.quoteRangeTo, quote.currency)
  return quote.quoteRangeFrom === quote.quoteRangeTo ? priceFrom : `${priceFrom} – ${priceTo}`
}

function PriceSummary({
  quote,
  quotes,
  pricedAddress,
}: {
  quote: ManualRequestQuoteDto
  quotes: ManualRequestQuoteDto[]
  pricedAddress: string | null
}) {
  const { t } = useTranslation()
  const format = useFormat()
  // Spec 0046 (AC-2, cross check 7): "2 deliveries × 3,80 € = 7,60 €", or a line per leg when prices differ.
  const legLines = legPriceLines(quotes, t, format.language)
  // Spec 0112 (AC-19): of the whole price, so the sum over the boxes.
  const weatherCents = (quotes.length > 1 ? quotes : [quote]).reduce((sum, leg) => sum + (leg.weatherFee ?? 0), 0)
  const weatherLine = harshWeatherLine(weatherCents, quote.currency, t, format)
  const eta = quote.dropoffEta ? format.time(quote.dropoffEta) : t('bar.aboutMinutes', { count: quote.duration })

  return (
    <div className="space-y-0.5 break-words">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-2xl font-bold tabular-nums">{priceText(quote, quotes, format)}</span>
        <span className="text-base text-muted-foreground">
          {t('bar.eta', { eta, distance: format.distance(quote.distance, quote.distanceUnit) })}
        </span>
      </p>
      {weatherLine ? (
        <p className="text-base" data-testid="price-harsh-weather">
          {weatherLine}
        </p>
      ) : null}
      {legLines.length > 0 ? (
        <div data-testid="leg-total">
          {legLines.map((line) => (
            <p key={line} className="text-base font-medium tabular-nums">
              {line}
            </p>
          ))}
        </div>
      ) : null}
      {/* The address the price was made for, so a wrong search match is caught before sending. */}
      {pricedAddress ? <p className="text-base">{t('bar.to', { address: pricedAddress })}</p> : null}
      {quote.expiresAt ? (
        <p className="text-base text-muted-foreground">{t('bar.validUntil', { time: format.time(quote.expiresAt) })}</p>
      ) : null}
    </div>
  )
}
