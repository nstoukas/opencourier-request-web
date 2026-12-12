/**
 * The order form's one button, Get price then Send order, with what it needs above it: the price, or
 * that the price expired, or why a call failed (spec 0006, AC-12 and AC-13). Fixed to the bottom of
 * the screen below 768 px, so it is always under the thumb; at the end of the column from 768 px.
 */
import React, { useEffect, useRef } from 'react'
import { Alert, AlertDescription, Button, Spinner } from '../../../admin-web-components'
import { useTranslation } from 'react-i18next'
import { useFormat } from '../../../i18n/useFormat'
import { ManualRequestQuoteDto } from '../types'
import { legPriceLines } from '../utils/legs'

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
  onSend,
  onHeightChange,
}: PriceSendBarProps) {
  const { t } = useTranslation()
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

  return (
    <div
      ref={barRef}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:static md:border-t-0 md:pb-0"
    >
      <div className="mx-auto w-full max-w-3xl space-y-3 px-4 py-3 md:px-0">
        {shownError ? (
          <Alert variant="destructive">
            <AlertDescription>{shownError}</AlertDescription>
          </Alert>
        ) : null}

        {reason ? (
          // role="status": a screen reader says the reason when it appears (a pause from another tab, the co-op's
          // disable), not only when it reaches the button, which most browsers skip with Tab while it is off.
          <p id="price-bar-blocked" role="status" className="text-base font-medium" data-testid="price-bar-blocked">
            {reason}
          </p>
        ) : null}

        {/* aria-live: a screen reader says the price when it arrives, and says when it expired. */}
        <div aria-live="polite">
          {phase === 'expired' ? (
            <p className="text-base font-medium text-destructive">{t('bar.expired')}</p>
          ) : showsPrice ? (
            <PriceSummary quote={quote} quotes={quotes} pricedAddress={pricedAddress} />
          ) : null}
        </div>

        <Button
          type={sends ? 'button' : 'submit'}
          size="xl"
          className="w-full"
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
  // Row 10 review: for legs the big figure is what the customer pays, the sum of the legs (decision 10.4 changed).
  const legsTotal = quotes.length > 1 ? quotes.reduce((sum, leg) => sum + leg.quoteRangeFrom, 0) : null
  const priceFrom = format.money(quote.quoteRangeFrom, quote.currency)
  const priceTo = format.money(quote.quoteRangeTo, quote.currency)
  const price = quote.quoteRangeFrom === quote.quoteRangeTo ? priceFrom : `${priceFrom} – ${priceTo}`
  const eta = quote.dropoffEta ? format.time(quote.dropoffEta) : t('bar.aboutMinutes', { count: quote.duration })

  return (
    <div className="space-y-0.5 break-words">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-2xl font-bold tabular-nums">{legsTotal !== null ? format.money(legsTotal, quote.currency) : price}</span>
        <span className="text-sm text-muted-foreground">
          {t('bar.eta', { eta, distance: format.distance(quote.distance, quote.distanceUnit) })}
        </span>
      </p>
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
      {pricedAddress ? <p className="text-sm">{t('bar.to', { address: pricedAddress })}</p> : null}
      {quote.expiresAt ? (
        <p className="text-sm text-muted-foreground">{t('bar.validUntil', { time: format.time(quote.expiresAt) })}</p>
      ) : null}
    </div>
  )
}
