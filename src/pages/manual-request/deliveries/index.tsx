import { useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { CaretLeft, CaretRight, Receipt } from '@phosphor-icons/react'
import { Button, toast } from '../../../admin-web-components'
import { fetchPartnerDelivery, useListManualRequestDeliveriesQuery } from '../../../api/manualRequestApi'
import { PartnerDeliveryDto } from '../../../modules/manual-request/types'
import { serverMessage } from '../../../i18n/serverText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '../../../i18n/shownMessage'
import { PauseAndBusy } from '../../../modules/availability/PauseAndBusy'
import { WaitRecordCard } from '../../../modules/availability/WaitRecordCard'
import { CancelDeliveryDialog } from '../../../modules/cancel/CancelDeliveryDialog'
import { EditDeliveryDialog } from '../../../modules/edit/EditDeliveryDialog'
import { OrderLegsCard } from '../../../modules/legs/OrderLegsCard'
import { groupHistory } from '../../../modules/manual-request/utils/legs'
import { OrderCard } from '../../../modules/orders/OrderCard'
import { useFocusAfterAction } from '../../../modules/orders/useFocusAfterAction'
import { PageFailed, PageLoading, PageMessage, PageStale } from '../../../modules/portal/components/PageState'
import { PageHeader } from '../../../modules/portal/components/PortalFrame'

const PER_PAGE = 20

// One column on a phone, two from a 768 px window, three from 1280 px (spec 0096, AC-4).
const CARD_GRID = 'grid gap-4 md:grid-cols-2 xl:grid-cols-3'

export default function DeliveriesPage() {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  // The frame (PortalFrame) shows this page only once the restaurant is signed in, and handles a session
  // that ends mid visit (spec 0017, AC-5). The list refreshes every 30 s while the tab is visible (AC-4).
  const { data, isLoading, error, refetch } = useListManualRequestDeliveriesQuery({
    page,
    perPage: PER_PAGE,
  })
  const focus = useFocusAfterAction(data)

  // The delivery whose cancel dialog is open (spec 0015: it asks first, and who wanted it).
  const [cancelingId, setCancelingId] = useState<string | null>(null)
  const [editingDelivery, setEditingDelivery] = useState<PartnerDeliveryDto | null>(null)
  const [loadingEditId, setLoadingEditId] = useState<string | null>(null)
  // Which order's Edit did not open, and why. It stands on that order's own card until the next try.
  const [editFailure, setEditFailure] = useState<{ deliveryId: string; message: ShownMessage } | null>(null)

  const handleEdit = async (deliveryId: string) => {
    setLoadingEditId(deliveryId)
    setEditFailure(null)
    try {
      setEditingDelivery(await fetchPartnerDelivery(deliveryId))
    } catch (err: any) {
      const refusal = serverMessage(err, i18n)
      setEditFailure({ deliveryId, message: refusal ? textMessage(refusal) : keyMessage('orders.editLoadFailed') })
    } finally {
      setLoadingEditId(null)
    }
  }

  const pagination = data?.pagination
  const deliveries = data?.data ?? []

  const list = () => {
    if (error && !data) {
      return (
        // Try again goes once the orders are here, and the focus with it: then it moves to the page's heading.
        <div onClickCapture={focus.onClickCapture}>
          <PageFailed
            title={t('orders.loadFailed')}
            line={serverMessage(error as any, i18n) ?? t('common.checkConnection')}
            onRetry={() => {
              focus.onActed()
              void refetch()
            }}
          />
        </div>
      )
    }
    if (isLoading && !data) return <PageLoading blocks={6} className={CARD_GRID} />
    if (deliveries.length === 0) {
      return (
        <PageMessage icon={Receipt} title={t('orders.empty')}>
          <Button asChild size="xl">
            <Link href="/manual-request">{t('orderPage.newOrder')}</Link>
          </Button>
        </PageMessage>
      )
    }
    return (
      <div className={CARD_GRID}>
        {groupHistory(deliveries).map((item) =>
          // Spec 0046 (AC-6): the legs of one order show together, in one card.
          item.kind === 'order' ? (
            <OrderLegsCard key={item.key} order={item} onChanged={refetch} />
          ) : (
            <OrderCard
              key={item.delivery.id}
              delivery={item.delivery}
              editLoading={loadingEditId === item.delivery.id}
              editError={editFailure?.deliveryId === item.delivery.id ? showMessage(editFailure.message, t) : null}
              onEdit={() => void handleEdit(item.delivery.id)}
              onCancel={() => setCancelingId(item.delivery.id)}
              onChanged={refetch}
            />
          ),
        )}
      </div>
    )
  }

  return (
    <>
      <Head>
        <title>{t('orders.documentTitle')}</title>
      </Head>
      {/* The frame (PortalFrame) supplies <main> and its width; this is the page inside it. */}
      <div className="space-y-6">
        <PageHeader
          title={t('orders.title')}
          description={
            data?.historyDays ? t('orders.historyDays', { count: data.historyDays }) : t('orders.onlyYours')
          }
          // Busy mode and pause (specs 0029, 0095).
          actions={<PauseAndBusy />}
        />

        {/* A poll that fails keeps the list on screen and says so; only a first load that fails shows the error alone. */}
        <PageStale text={error && data ? t('orders.refreshFailed') : null} />

        {list()}

        {pagination && pagination.totalPages > 1 ? (
          <nav aria-label={t('orders.pagesLabel')} className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              size="xl"
              className="px-4"
              disabled={!pagination.prevPage}
              onClick={() => setPage(pagination.prevPage!)}
            >
              <CaretLeft className="mr-2" />
              {t('orders.previous')}
            </Button>
            <span className="tabular-nums text-muted-foreground">
              {t('orders.pageOf', { page: pagination.currentPage, total: pagination.totalPages })}
            </span>
            <Button
              type="button"
              variant="outline"
              size="xl"
              className="px-4"
              disabled={!pagination.nextPage}
              onClick={() => setPage(pagination.nextPage!)}
            >
              {t('orders.next')}
              <CaretRight className="ml-2" />
            </Button>
          </nav>
        ) : null}

        {/* The restaurant's own record (spec 0030). */}
        <WaitRecordCard />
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
            toast({ title: t('orders.updated') })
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
            toast({ title: t('orders.cancelled') })
            refetch()
          }}
        />
      ) : null}
    </>
  )
}
