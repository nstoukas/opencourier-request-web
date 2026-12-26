import React, { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Alert, AlertDescription, Button, Spinner } from '../../admin-web-components'
import { createDelivery, fetchOrderLegs, requestQuote } from '../../api/manualRequestApi'
import { ChoicePills, ChoicePillOption } from '../manual-request/components/ChoicePills'
import {
  ManualRequestPackageSize,
  ManualRequestQuoteDto,
  PartnerDeliveryDto,
  PartnerOrderLegsDto,
} from '../manual-request/types'
import { harshWeatherLine } from '../manual-request/utils/harshWeather'
import { legLabel, legsToCancel, retryQuoteInput } from '../manual-request/utils/legs'
import { useFormat } from '../../i18n/useFormat'
import { serverMessage } from '../../i18n/serverText'
import { usePolledFetch } from '../../hooks/usePolledFetch'
import { CancelOrderLegsDialog } from './CancelOrderLegsDialog'
import { LEFT_UNSPLIT_TEXT } from './splitOutcome'
import { orderCodeOf } from '../../utils/orderCode'
import { CancelOutcome } from '../cancel/CancelOutcome'
import { OrderStatusBadge } from '../orders/OrderStatusBadge'
import { useFocusAfterAction } from '../orders/useFocusAfterAction'
import { riderLine } from '../manual-request/utils/riderLine'

// Row 140 review: a real business name for the new leg, else empty. Before row 140 this app copied the
// customer's name into the business name, so a value equal to the customer's name is that copy.
type LegDropoffNames = { dropoffBusinessName?: string | null; dropoffName?: string | null }

function legBusinessName(dropoff: LegDropoffNames | null | undefined): string {
  const business = dropoff?.dropoffBusinessName?.trim() ?? ''
  return business !== '' && business !== dropoff?.dropoffName?.trim() ? business : ''
}

// The three box sizes, labelled in the reader's language (the same words as the order form's).
const sizeOptions = (t: TFunction): ChoicePillOption[] => [
  { value: ManualRequestPackageSize.SMALL, label: t('form.sizeSmall') },
  { value: ManualRequestPackageSize.MEDIUM, label: t('form.sizeMedium') },
  { value: ManualRequestPackageSize.LARGE, label: t('form.sizeLarge') },
]

type Props = {
  // The delivery this page shows, one leg of the order.
  deliveryId: string
  // Bumped by the page after it changed something (a refresh, a cancel), so the legs are read again.
  version: number
  // Called after this section changed something, so the page reads its own delivery again.
  onChanged: () => void
  // The legs as read, so the page's ready buttons can apply to every leg (cross check 9).
  onLegs?: (legs: PartnerDeliveryDto[]) => void
}

/**
 * Spec 0046 (AC-3, AC-5, AC-6): the legs of a multi leg order on its page. Each leg with its status and rider;
 * a leg that was never sent, with a size to pick, a fresh price and Retry (cross check 4: an old quote has
 * expired by now, so it is always priced again); and Cancel all for the legs not yet ended.
 */
export function OrderLegsSection({ deliveryId, version, onChanged, onLegs }: Props) {
  const { t, i18n } = useTranslation()
  const [cancelOpen, setCancelOpen] = useState(false)

  // agy's review of row 10: the legs are read again every 30 s while the tab is visible, like the page
  // itself (usePolledFetch, the rule in this repo's AGENTS.md), so another leg's new status and rider show
  // without a reload. `version` stays as the page's way to ask for a read at once.
  const load = useCallback((): Promise<PartnerOrderLegsDto> => fetchOrderLegs(deliveryId), [deliveryId])
  const { data, error, refetch } = usePolledFetch(load, { enabled: Boolean(deliveryId) })
  const order = data ?? null
  // Send and Cancel all go once their action went through; then the page's heading takes the focus.
  const focus = useFocusAfterAction(data)
  const loadError = error ? (serverMessage(error as any, i18n) ?? t('orderLegs.loadFailed')) : null

  // A bump of `version` after the first render: read again now. useRef keeps the last version seen
  // without causing a render.
  const versionSeen = useRef(version)
  useEffect(() => {
    if (version === versionSeen.current) return
    versionSeen.current = version
    void refetch()
  }, [version, refetch])

  // Hand the page each answer. Only an answer holding this page's own leg: right after a move to another
  // leg, `data` is still the previous order's until the new read lands.
  useEffect(() => {
    if (order && order.legs.some((leg) => leg.id === deliveryId)) onLegs?.(order.legs)
  }, [order, deliveryId, onLegs])

  if (loadError && !order) return <p role="alert" className="text-destructive">{loadError}</p>
  if (!order || order.legs.length === 0) return null

  const legCount = order.legs[0].legCount ?? order.legs.length
  const toCancel = legsToCancel(order.legs)
  // Row 10 review: an order whose sent legs were all cancelled or failed is over; a missing leg is not sent
  // after it. A delivered leg still counts as live: the customer is waiting for the rest.
  const orderEnded = order.legs.every((leg) => leg.status === 'CANCELED' || leg.status === 'FAILED')
  // Spec 0078 (AC-5): a leg is sent again with the customer's name, phone and address, and here they are erased.
  const customerErased = order.legs.some((leg) => leg.customerErasedAt)
  const refresh = () => {
    focus.onActed()
    void refetch()
    onChanged()
  }

  return (
    <section className="min-w-0 space-y-3 break-words" data-testid="order-legs">
      <h2 className="text-lg font-semibold">{t('orderLegs.heading', { count: legCount })}</h2>
      <ul className="divide-y border-y">
        {order.legs.map((leg) => (
          <li key={leg.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
            {/* Row 241: each leg is its own delivery with its own code, the one its rider shows (spec 0021). */}
            <div className="min-w-0">
              <span className="block font-mono text-lg font-bold tracking-wide" data-testid="leg-order-code">
                #{orderCodeOf(leg.id)}
              </span>
              <span className="block text-sm text-muted-foreground">{legLabel(leg.legNumber ?? 0, legCount, t)}</span>
              <span className="block">{riderLine(leg, t)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3">
              <OrderStatusBadge order={leg} />
              {leg.id === deliveryId ? (
                <span className="inline-flex min-h-12 items-center text-muted-foreground">{t('orderLegs.thisPage')}</span>
              ) : (
                <Link href={`/manual-request/${leg.id}/status`} className="inline-flex min-h-12 items-center underline">
                  {t('orderLegs.view')}
                  {/* The code tells the links apart for a screen reader. */}
                  <span className="sr-only"> #{orderCodeOf(leg.id)}</span>
                </Link>
              )}
            </div>
            {/* Another leg the rider left because it didn't fit one box says so, in place of who asked (spec 0110, AC-16). */}
            {leg.id !== deliveryId && leg.splitOutcome === 'LEFT' ? (
              <span className="basis-full text-muted-foreground" data-testid="split-outcome-left">
                {t(LEFT_UNSPLIT_TEXT)}
              </span>
            ) : null}
            {/* Row 243: another cancelled leg says who asked, and its own charge (this page's leg says it above). */}
            {leg.id === deliveryId ? null : <CancelOutcome delivery={leg} className="basis-full space-y-1" />}
          </li>
        ))}
      </ul>

      {orderEnded && order.missingLegNumbers.length > 0 ? (
        <p className="text-muted-foreground">
          {t('orderLegs.neverSentRestCancelled', {
            legs: order.missingLegNumbers.map((number) => legLabel(number, legCount, t)).join(', '),
            count: order.missingLegNumbers.length,
          })}
        </p>
      ) : null}
      {/* This box holds the buttons that go after their own action. The dialog stands outside it: its buttons are not the
          page's. */}
      <div className="space-y-3" onClickCapture={focus.onClickCapture}>
        {(orderEnded ? [] : order.missingLegNumbers).map((legNumber) =>
          customerErased ? (
            <p key={legNumber} className="text-muted-foreground">
              {t('orderLegs.neverSent', { leg: legLabel(legNumber, legCount, t) })}
            </p>
          ) : (
            <MissingLeg
              key={legNumber}
              legNumber={legNumber}
              legCount={legCount}
              source={order.legs[0]}
              onSent={refresh}
            />
          ),
        )}

        {toCancel.length > 0 ? (
          <Button type="button" variant="outline" size="xl" className="px-4" onClick={() => setCancelOpen(true)}>
            {t('orderLegs.cancelAll')}
          </Button>
        ) : null}
      </div>
      {cancelOpen ? (
        <CancelOrderLegsDialog legs={toCancel} onClose={() => setCancelOpen(false)} onDone={refresh} />
      ) : null}
    </section>
  )
}

// One leg never sent: pick its size, get a fresh price, send it with the order's reference and numbers.
function MissingLeg({
  legNumber,
  legCount,
  source,
  onSent,
}: {
  legNumber: number
  legCount: number
  source: PartnerDeliveryDto
  onSent: () => void
}) {
  const [size, setSize] = useState<ManualRequestPackageSize | ''>('')
  const [quote, setQuote] = useState<ManualRequestQuoteDto | null>(null)
  const [busy, setBusy] = useState(false)
  const { t, i18n } = useTranslation()
  const format = useFormat()
  const [error, setError] = useState<string | null>(null)
  const label = legLabel(legNumber, legCount, t)
  // The label inside a sentence ("Send leg 2 of 3"), lower case by the reader's language's rules.
  const labelInSentence = label.toLocaleLowerCase(format.language)

  // A ready time in the past would be refused or meaningless: now, or the order's own time if later.
  const quoteInput = () => {
    const input = retryQuoteInput(source)
    const readyAt = input.pickupReadyAt ? new Date(input.pickupReadyAt) : null
    return {
      ...input,
      pickupReadyAt: readyAt && readyAt.getTime() > Date.now() ? readyAt.toISOString() : new Date().toISOString(),
    }
  }

  const getPrice = async () => {
    setBusy(true)
    setError(null)
    try {
      setQuote(await requestQuote(quoteInput()))
    } catch (err: any) {
      setError(serverMessage(err, i18n) ?? t('form.priceFailed'))
    } finally {
      setBusy(false)
    }
  }

  const send = async () => {
    if (!quote || !size) return
    setBusy(true)
    setError(null)
    try {
      await createDelivery({
        ...quoteInput(),
        // Row 140: the source's own business name or empty, never the customer's name. An order made
        // before row 140 holds the customer's name there, copied in by this app; that copy is not carried on.
        dropoffBusinessName: legBusinessName(source.dropoff),
        orderItems: (source.orderItems ?? []).map((item) => ({
          name: item.name,
          quantity: item.quantity,
          ...(item.size ? { size: item.size } : {}),
          ...(item.kind ? { kind: item.kind } : {}),
        })),
        quoteId: quote.id,
        // A new key: this is a new request with a new quote (cross check 4).
        idempotencyKey: `${quote.id}-${Date.now()}-${legNumber}`,
        boxSize: size,
        orderReference: source.orderReference,
        legNumber,
        legCount,
      })
      onSent()
    } catch (err: any) {
      setError(serverMessage(err, i18n) ?? t('orderLegs.legSendFailed', { leg: label }))
      setQuote(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 rounded-md border border-destructive/40 p-3" data-testid={`missing-leg-${legNumber}`}>
      <p className="font-medium">{t('orderLegs.neverSent', { leg: label })}</p>
      <ChoicePills
        label={t('orderLegs.legSize', { leg: label })}
        options={sizeOptions(t)}
        value={size}
        onValueChange={(value) => {
          setSize(value as ManualRequestPackageSize)
        }}
      />
      {quote ? (
        <p>
          {t('orderLegs.priceFor', { leg: labelInSentence })}{' '}
          <span className="font-medium">{format.money(quote.quoteRangeFrom, quote.currency)}</span>
          {/* Spec 0112 (AC-19): empty, and no taller, without a supplement. */}
          <span className="block">{harshWeatherLine(quote.weatherFee, quote.currency, t, format)}</span>
        </p>
      ) : null}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription className="text-base">{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {quote ? (
          <Button type="button" size="xl" className="px-4" onClick={send} disabled={busy || !size}>
            {busy ? <Spinner className="mr-2" /> : null}
            {t('orderLegs.sendLeg', { leg: labelInSentence })}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="xl" className="px-4" onClick={getPrice} disabled={busy || !size}>
            {busy ? <Spinner className="mr-2" /> : null}
            {t('orderLegs.retryGetPrice')}
          </Button>
        )}
      </div>
    </div>
  )
}
