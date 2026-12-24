import { useRef, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { CaretLeft, CaretRight, MagnifyingGlass, Receipt } from '@phosphor-icons/react'
import { Button, toast } from '../../../admin-web-components'
import { fetchPartnerDelivery } from '../../../api/manualRequestApi'
import { PartnerDeliveryDto, type PartnerDeliveryState } from '../../../modules/manual-request/types'
import { serverMessage } from '../../../i18n/serverText'
import { keyMessage, showMessage, textMessage, type ShownMessage } from '../../../i18n/shownMessage'
import { PauseAndBusy } from '../../../modules/availability/PauseAndBusy'
import { WaitRecordCard } from '../../../modules/availability/WaitRecordCard'
import { CancelDeliveryDialog } from '../../../modules/cancel/CancelDeliveryDialog'
import { EditDeliveryDialog } from '../../../modules/edit/EditDeliveryDialog'
import { CancelOrderLegsDialog } from '../../../modules/legs/CancelOrderLegsDialog'
import { OrderLegsCard } from '../../../modules/legs/OrderLegsCard'
import { groupHistory } from '../../../modules/manual-request/utils/legs'
import { OrderCard } from '../../../modules/orders/OrderCard'
import { OrderSearch } from '../../../modules/orders/OrderSearch'
import { OrderTabs, TAB_HREF } from '../../../modules/orders/OrderTabs'
import { SearchResultStatus } from '../../../modules/orders/SearchResultStatus'
import { useFocusAfterAction } from '../../../modules/orders/useFocusAfterAction'
import { useOrderList } from '../../../modules/orders/useOrderList'
import { focusPageHeading } from '../../../modules/portal/focusHeading'
import { PageFailed, PageLoading, PageMessage, PageStale } from '../../../modules/portal/components/PageState'
import { PageHeader } from '../../../modules/portal/components/PortalFrame'

// One column on a phone, two from a 768 px window, three from 1280 px (spec 0096, AC-4).
const CARD_GRID = 'grid gap-4 md:grid-cols-2 xl:grid-cols-3'

export default function DeliveriesPage() {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  // The tab is in the address (spec 0097, AC-9). Anything but "finished" is In progress.
  const tab: PartnerDeliveryState = router.query.show === 'finished' ? 'ended' : 'open'
  const otherTab: PartnerDeliveryState = tab === 'open' ? 'ended' : 'open'
  // The frame (PortalFrame) shows this page only once the restaurant is signed in, and handles a session
  // that ends mid visit (spec 0017, AC-5). The list refreshes every 30 s while the tab is visible (AC-4).
  const { text, changeText, search, listKey, setPage, answer, error, refetch, counts, historyDays } = useOrderList(tab)
  const searchField = useRef<HTMLInputElement>(null)
  const clearSearch = () => {
    changeText('')
    searchField.current?.focus()
  }
  const focus = useFocusAfterAction(answer)
  // Row 392: a refused ready tap can mean the order has ended. Its card then leaves In progress, and the focus moves to
  // the page's title.
  const readAgain = () => {
    focus.onActed()
    void refetch()
  }
  // The pager goes while the page loads, so the focus moves to the page's title, above the new orders.
  const goToPage = (next: number) => {
    setPage(next)
    focusPageHeading()
  }

  // The delivery whose cancel dialog is open (spec 0015: it asks first, and who wanted it).
  const [cancelingId, setCancelingId] = useState<string | null>(null)
  // The boxes of the order whose Cancel all dialog is open.
  const [cancelingLegs, setCancelingLegs] = useState<PartnerDeliveryDto[] | null>(null)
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

  const pagination = answer?.pagination
  const deliveries = answer?.data ?? []
  // The tab's own number, so a page that holds no rows is not taken for an empty tab.
  const isEmpty = answer !== undefined && (answer.counts?.[tab] ?? deliveries.length) === 0
  const foundElsewhere = search && isEmpty ? answer?.counts?.[otherTab] ?? 0 : 0
  const elsewhere = t(otherTab === 'open' ? 'orders.foundInOpen' : 'orders.foundInEnded', { count: foundElsewhere })
  const resultSentence = () => {
    if (!answer || !search) return null
    if (!isEmpty) return t('orders.found', { count: answer.counts?.[tab] ?? deliveries.length })
    return foundElsewhere > 0 ? `${t('orders.noneHere')}. ${elsewhere}` : t('orders.noMatch')
  }

  const emptyList = () => {
    if (foundElsewhere > 0) {
      return (
        <PageMessage icon={MagnifyingGlass} title={t('orders.noneHere')}>
          {/* The link goes with this message, so the focus moves to the page's title (AC-13). */}
          <Button asChild size="xl" variant="outline">
            <Link href={TAB_HREF[otherTab]} scroll={false} shallow onClick={focusPageHeading}>
              {elsewhere}
            </Link>
          </Button>
        </PageMessage>
      )
    }
    if (search) {
      return (
        <PageMessage icon={MagnifyingGlass} title={t('orders.noMatch')} line={t('orders.noMatchLine')}>
          <Button type="button" size="xl" variant="outline" onClick={clearSearch}>
            {t('orders.clearSearch')}
          </Button>
        </PageMessage>
      )
    }
    if (tab === 'ended') return <PageMessage icon={Receipt} title={t('orders.emptyEnded')} />
    return (
      <PageMessage icon={Receipt} title={t('orders.emptyOpen')}>
        <Button asChild size="xl">
          <Link href="/manual-request">{t('orderPage.newOrder')}</Link>
        </Button>
      </PageMessage>
    )
  }

  const list = () => {
    if (error && !answer) {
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
    // During a search only its result is said, not "Loading" at every pause in typing.
    if (!answer) return <PageLoading blocks={6} className={CARD_GRID} silent={search !== ''} />
    if (isEmpty) return emptyList()
    return (
      // An order that is cancelled leaves In progress, and its button with it: the focus then moves to the page's title.
      <div className={CARD_GRID} onClickCapture={focus.onClickCapture}>
        {groupHistory(deliveries).map((item) =>
          // Spec 0046 (AC-6): the legs of one order show together, in one card.
          item.kind === 'order' ? (
            <OrderLegsCard key={item.key} order={item} onChanged={readAgain} onCancelAll={setCancelingLegs} />
          ) : (
            <OrderCard
              key={item.delivery.id}
              delivery={item.delivery}
              editLoading={loadingEditId === item.delivery.id}
              editError={editFailure?.deliveryId === item.delivery.id ? showMessage(editFailure.message, t) : null}
              onEdit={() => void handleEdit(item.delivery.id)}
              onCancel={() => setCancelingId(item.delivery.id)}
              onChanged={readAgain}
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
          description={tab === 'ended' && historyDays ? t('orders.period', { count: historyDays }) : undefined}
          // Busy mode and pause (specs 0029, 0095).
          actions={<PauseAndBusy />}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <OrderTabs current={tab} counts={counts} />
          <OrderSearch text={text} onChange={changeText} onClear={clearSearch} fieldRef={searchField} />
        </div>
        <SearchResultStatus listKey={listKey} isSearching={search !== ''} sentence={resultSentence()} />

        {/* A poll that fails keeps the list on screen and says so; only a first load that fails shows the error alone. */}
        <PageStale text={error && answer ? t('orders.refreshFailed') : null} />

        {list()}

        {pagination && pagination.totalPages > 1 ? (
          <nav aria-label={t('orders.pagesLabel')} className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              size="xl"
              className="px-4"
              disabled={!pagination.prevPage}
              onClick={() => goToPage(pagination.prevPage!)}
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
              onClick={() => goToPage(pagination.nextPage!)}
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
            focus.onActed()
            toast({ title: t('orders.cancelled') })
            refetch()
          }}
        />
      ) : null}

      {/* On the page and not in the card, so its answers stay on screen when the order leaves the list. */}
      {cancelingLegs ? (
        <CancelOrderLegsDialog
          legs={cancelingLegs}
          onClose={() => setCancelingLegs(null)}
          onDone={() => {
            // The card may go with its button, also after the dialog has closed: the focus then has a place to go.
            focus.onActed()
            refetch()
          }}
        />
      ) : null}
    </>
  )
}
