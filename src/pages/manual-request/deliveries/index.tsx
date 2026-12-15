import { ReadyControls } from '../../../modules/ready/ReadyControls'
import { AvailabilityStrip } from '../../../modules/availability/AvailabilityStrip'
import { WaitRecordCard } from '../../../modules/availability/WaitRecordCard'
import { useState } from 'react'
import Head from 'next/head'
import { useTranslation } from 'react-i18next'
import Link from 'next/link'
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Separator,
  StatusBadge,
} from '../../../admin-web-components'
import {
  usePartnerAvailabilityQuery,
  fetchPartnerDelivery,
  useListManualRequestDeliveriesQuery,
} from '../../../api/manualRequestApi'
import { PartnerDeliveryDto } from '../../../modules/manual-request/types'
import { useFormat } from '../../../i18n/useFormat'
import { serverMessage } from '../../../i18n/serverText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '../../../i18n/shownMessage'
import { PageHeader } from '../../../modules/portal/components/PortalFrame'
import { CancelDeliveryDialog } from '../../../modules/cancel/CancelDeliveryDialog'
import { CancelOutcome } from '../../../modules/cancel/CancelOutcome'
import { EditDeliveryDialog } from '../../../modules/edit/EditDeliveryDialog'
import { OrderLegsCard } from '../../../modules/legs/OrderLegsCard'
import { groupHistory } from '../../../modules/manual-request/utils/legs'
import { splitChargeNote, splitOutcomeLine } from '../../../modules/legs/splitOutcome'
import { orderCodeOf } from '../../../utils/orderCode'
import { customerLine } from '../../../modules/manual-request/utils/customerErased'
import { restaurantReferenceOf } from '../../../modules/manual-request/utils/orderWords'

// Statuses where cancel is no longer possible
const TERMINAL_STATUSES = new Set(['DROPPED_OFF', 'CANCELED', 'FAILED'])

export default function DeliveriesPage() {
  const { t, i18n } = useTranslation()
  const format = useFormat()
  const [page, setPage] = useState(1)
  const PER_PAGE = 20
  // The frame (PortalFrame) shows this page only once the restaurant is signed in, and handles a session
  // that ends mid visit (spec 0017, AC-5). The list refreshes every 30 s while the tab is visible (AC-4).
  const { data, isLoading, error, refetch } = useListManualRequestDeliveriesQuery({
    page,
    perPage: PER_PAGE,
  })

  // The delivery whose cancel dialog is open (spec 0015: it asks first, and who wanted it).
  const [cancelingId, setCancelingId] = useState<string | null>(null)
  const [editingDelivery, setEditingDelivery] = useState<PartnerDeliveryDto | null>(null)
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null)
  // A key or the server's words, translated where it is shown (src/i18n/shownMessage.ts).
  const [statusMessage, setStatusMessage] = useState<ShownMessage | null>(null)

  const handleEdit = async (deliveryId: string) => {
    setLoadingEditId(deliveryId)
    try {
      const full = await fetchPartnerDelivery(deliveryId)
      setEditingDelivery(full)
    } catch (err: any) {
      const refusal = serverMessage(err, i18n)
      setStatusMessage(refusal ? textMessage(refusal) : keyMessage('orders.editLoadFailed'))
    } finally {
      setLoadingEditId(null)
    }
  }

  const handleCancel = (deliveryId: string) => {
    setStatusMessage(null)
    setCancelingId(deliveryId)
  }

  const pagination = data?.pagination
  const deliveries = data?.data ?? []
  // Busy mode and pause (spec 0029).
  const availabilityQuery = usePartnerAvailabilityQuery()

  return (
    <>
      <Head>
        <title>{t('orders.documentTitle')}</title>
      </Head>
      {/* The frame (PortalFrame) supplies <main> and the 768px column; this is the page inside it. */}
      <div className="space-y-6">
        <PageHeader
          title={t('orders.title')}
          description={
            data?.historyDays
              ? t('orders.historyDays', { count: data.historyDays })
              : t('orders.onlyYours')
          }
        />
        <AvailabilityStrip availability={availabilityQuery.availability} onChanged={availabilityQuery.refetch} />
        {/* The restaurant's own record (spec 0030). */}
        <WaitRecordCard />

        {/* A poll that fails keeps the list on screen and says so; only a first load that fails shows the error alone. */}
        {error && data ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('orders.refreshFailed')}
          </p>
        ) : null}

        {isLoading && !data ? (
          <p className="text-sm text-muted-foreground">{t('orders.loading')}</p>
        ) : error && !data ? (
          <p className="text-sm text-destructive">
            {serverMessage(error as any, i18n) ?? t('orders.loadFailed')}
          </p>
        ) : deliveries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('orders.empty')}</p>
        ) : (
          <div className="space-y-3">
            {groupHistory(deliveries).map((item) => {
              // Spec 0046 (AC-6): the legs of one order show together, in one card.
              if (item.kind === 'order') {
                return <OrderLegsCard key={item.key} order={item} onChanged={refetch} />
              }
              const delivery = item.delivery
              const isTerminal = TERMINAL_STATUSES.has(delivery.status)
              const isCancelingThis = cancelingId === delivery.id
              // Row 241 (test round F6): the restaurant's own reference; a quote id the system filled in is not shown.
              const reference = restaurantReferenceOf(delivery.orderReference, [delivery.quoteId, delivery.deliveryQuoteId])

              return (
                <Card key={delivery.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      {/* min-w-0 lets this column shrink, so a long reference wraps instead of pushing the badge out of the card on a phone. */}
                      <div className="min-w-0 space-y-1">
                        {/* Row 241 (test round F7): the order code the rider shows (spec 0021), not the full internal id. */}
                        <CardTitle className="text-base">
                          <span className="sr-only">{t('orderPage.orderCode')} </span>
                          <span className="font-mono font-bold tracking-wide" data-testid="order-code">
                            #{orderCodeOf(delivery.id)}
                          </span>
                        </CardTitle>
                        {reference ? (
                          <p className="break-all text-sm">{t('orders.referenceLine', { reference })}</p>
                        ) : null}
                        {/* Spec 0047 (AC-8): left at the restaurant because it didn't fit one box. */}
                        {(() => {
                          const line = splitOutcomeLine(delivery, t)
                          const noteKey = splitChargeNote(delivery)
                          return line ? (
                            <>
                              <p className="text-sm font-medium" data-testid="split-outcome">
                                {line}
                              </p>
                              {/* Decision 11.10: what the split costs the restaurant, and why a cost reads 0. */}
                              {noteKey ? (
                                <p className="text-xs text-muted-foreground" data-testid="split-charge-note">
                                  {t(noteKey)}
                                </p>
                              ) : null}
                            </>
                          ) : null
                        })()}
                        {/* Row 243 (test round F9): who asked for the cancel, and any charge with its reason. */}
                        <CancelOutcome delivery={delivery} className="space-y-1" />
                      </div>
                      <StatusBadge status={delivery.status} />
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid sm:grid-cols-2 gap-2 text-sm">
                      {delivery.pickup ? (
                        <div>
                          <p className="font-medium text-xs text-muted-foreground uppercase tracking-wide mb-0.5">{t('orderPage.pickup')}</p>
                          <p>{delivery.pickup.pickupName}</p>
                          <p className="text-muted-foreground">
                            {delivery.pickup.formattedAddress ?? delivery.pickup.city ?? '—'}
                          </p>
                        </div>
                      ) : null}
                      {/* The list's answer carries no drop off today, so an erased order says so even without one
                          (spec 0078, AC-5). */}
                      {delivery.dropoff || delivery.customerErasedAt ? (
                        <div>
                          <p className="font-medium text-xs text-muted-foreground uppercase tracking-wide mb-0.5">{t('orderPage.dropoff')}</p>
                          <p>{customerLine(delivery, t)}</p>
                          {delivery.dropoff ? (
                            <p className="text-muted-foreground">
                              {delivery.dropoff.formattedAddress ?? delivery.dropoff.city ?? '—'}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>{t('orders.cost', { amount: format.money(delivery.totalCost, delivery.currencyCode) })}</span>
                      {delivery.dropoffEta ? (
                        <span>{t('orders.eta', { time: format.dateTime(delivery.dropoffEta) })}</span>
                      ) : null}
                      <span>{t('orders.created', { time: format.dateTime(delivery.createdAt) })}</span>
                    </div>

                    <ReadyControls
                      deliveryId={delivery.id}
                      order={{
                        status: delivery.status,
                        readyAt: delivery.readyAt,
                        foodReadyAt: delivery.foodReadyAt,
                        createdAt: delivery.createdAt,
                      }}
                      onChanged={refetch}
                    />

                    <Separator />

                    <div className="flex flex-wrap gap-2">
                      <Link href={`/manual-request/${delivery.id}/status`}>
                        <Button variant="outline" size="sm">{t('orders.viewStatus')}</Button>
                      </Link>
                      {!isTerminal ? (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEdit(delivery.id)}
                            disabled={loadingEditId === delivery.id}
                          >
                            {loadingEditId === delivery.id ? t('common.loading') : t('orders.edit')}
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => handleCancel(delivery.id)}
                            disabled={isCancelingThis}
                          >
                            {t('orders.cancel')}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}

        {statusMessage ? (
          <p className="text-sm text-muted-foreground">{showMessage(statusMessage, t)}</p>
        ) : null}

        {pagination && pagination.totalPages > 1 ? (
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination.prevPage}
              onClick={() => setPage(pagination.prevPage!)}
            >
              {t('orders.previous')}
            </Button>
            <span className="text-sm text-muted-foreground">
              {t('orders.pageOf', { page: pagination.currentPage, total: pagination.totalPages })}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination.nextPage}
              onClick={() => setPage(pagination.nextPage!)}
            >
              {t('orders.next')}
            </Button>
          </div>
        ) : null}
      </div>

      {editingDelivery ? (
        <EditDeliveryDialog
          delivery={editingDelivery}
          // Read the list again on close too: after a refusal the order's status has changed (Fable review of row 165).
          onClose={() => {
            setEditingDelivery(null)
            refetch()
          }}
          onSaved={() => {
            setEditingDelivery(null)
            setStatusMessage(keyMessage('orders.updated'))
            refetch()
          }}
        />
      ) : null}

      {cancelingId ? (
        <CancelDeliveryDialog
          deliveryId={cancelingId}
          onClose={() => setCancelingId(null)}
          onCancelled={() => {
            setCancelingId(null)
            setStatusMessage(keyMessage('orders.cancelled'))
            refetch()
          }}
        />
      ) : null}
    </>
  )
}
