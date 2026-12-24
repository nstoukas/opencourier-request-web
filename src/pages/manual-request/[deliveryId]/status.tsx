import { useCallback, useEffect, useState } from 'react'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft } from '@phosphor-icons/react'
import { Button, toast } from '../../../admin-web-components'
import { useGetManualRequestDeliveryQuery } from '../../../api/manualRequestApi'
import { useFormat } from '../../../i18n/useFormat'
import { CancelDeliveryDialog } from '../../../modules/cancel/CancelDeliveryDialog'
import { RiderComplaintSection } from '../../../modules/complaints/RiderComplaintSection'
import { EditDeliveryDialog } from '../../../modules/edit/EditDeliveryDialog'
import { OrderLegsSection } from '../../../modules/legs/OrderLegsSection'
import type { PartnerDeliveryDto } from '../../../modules/manual-request/types'
import { estimateShown } from '../../../modules/manual-request/utils/orderTimes'
import { OrderActions } from '../../../modules/orders/OrderActions'
import { TAB_HREF } from '../../../modules/orders/OrderTabs'
import { OrderContents } from '../../../modules/orders/OrderContents'
import { OrderCustomer } from '../../../modules/orders/OrderCustomer'
import { OrderHeading } from '../../../modules/orders/OrderHeading'
import { OrderMore } from '../../../modules/orders/OrderMore'
import { OrderNextStep } from '../../../modules/orders/OrderNextStep'
import { OrderRider } from '../../../modules/orders/OrderRider'
import { OrderSteps } from '../../../modules/orders/OrderSteps'
import { useFocusAfterAction } from '../../../modules/orders/useFocusAfterAction'
import { PageFailed, PageLoading, PageStale } from '../../../modules/portal/components/PageState'
import { ReportProductCard } from '../../../modules/product-report/ReportProductCard'
import { CustomerSaveNotice } from '../../../modules/saved-customers/components/CustomerSaveNotice'
import { orderCodeOf } from '../../../utils/orderCode'
import { restaurantErrorText } from '../../../utils/restaurantError'
import { serverNow } from '../../../utils/serverClock'

export default function ManualRequestStatusPage() {
  const router = useRouter()
  const deliveryId = typeof router.query.deliveryId === 'string' ? router.query.deliveryId : ''
  // `key`: another order (a leg's link, the browser's Back) starts the page afresh. Without it a cancel dialog left open
  // would cancel the order moved to, not the one it was opened for.
  return <OrderPage key={deliveryId} deliveryId={deliveryId} customerSave={router.query.customerSave} />
}

interface OrderPageProps {
  // Empty until the router has read the address.
  deliveryId: string
  // Why the customer of a new order could not be saved, from the address (spec 0005).
  customerSave: unknown
}

/** An order's own page (spec 0096, AC-11 to AC-22): which bag, what happens now, what can be pressed, then the rest. */
function OrderPage({ deliveryId, customerSave }: OrderPageProps) {
  const { t, i18n } = useTranslation()
  const format = useFormat()

  // Read again every 30 s until the order ends (spec 0017, AC-4). A failed read keeps the page.
  const { data, isLoading, error, refetch } = useGetManualRequestDeliveryQuery(deliveryId, {
    skip: !deliveryId,
  })
  // When the order on screen was read. Every answer that arrives is a new object, so this follows `data`, and a read that
  // failed does not move it (AC-22).
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  useEffect(() => {
    setUpdatedAt(data ? new Date(serverNow()).toISOString() : null)
  }, [data])

  // The cancel asks first, and asks who wanted it (spec 0015).
  const [cancelOpen, setCancelOpen] = useState(false)
  // The order as it was when Edit was pressed. A poll while the dialog is open must not change what it shows.
  const [editing, setEditing] = useState<PartnerDeliveryDto | null>(null)
  const focus = useFocusAfterAction(data)

  // Spec 0046: the order's other legs, read by OrderLegsSection, and a counter that asks it to read again.
  const [otherLegs, setOtherLegs] = useState<PartnerDeliveryDto[]>([])
  // Which delivery's legs `otherLegs` holds, so the ready buttons wait for this page's order (null: none yet).
  const [legsLoadedFor, setLegsLoadedFor] = useState<string | null>(null)
  const [legsVersion, setLegsVersion] = useState(0)
  const handleLegs = useCallback(
    (legs: PartnerDeliveryDto[]) => {
      setOtherLegs(legs.filter((leg) => leg.id !== deliveryId))
      setLegsLoadedFor(deliveryId)
    },
    [deliveryId],
  )
  const isLeg = Boolean(data?.legCount)
  // An ended order stands in the Finished tab (spec 0097, AC-22); one in several boxes only when every box has ended.
  const legsEnded = !isLeg || (legsLoadedFor === deliveryId && otherLegs.every((leg) => !estimateShown(leg.status)))
  const orderEnded = data !== undefined && !estimateShown(data.status) && legsEnded

  // Row 10 review: after a ready tap the other legs' times moved too, so they are read again with the order, or the next
  // tap sends their old time and is refused.
  const readAgain = () => {
    void refetch()
    setLegsVersion((value) => value + 1)
  }

  return (
    <>
      <Head>
        <title>{deliveryId ? t('orderPage.documentTitle', { code: orderCodeOf(deliveryId) }) : t('common.appName')}</title>
      </Head>
      {/* The frame (PortalFrame) supplies <main> and its width. This is the page inside it. */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={TAB_HREF[orderEnded ? 'ended' : 'open']}
            className="inline-flex min-h-12 items-center gap-2 underline underline-offset-2"
          >
            <ArrowLeft className="size-5 shrink-0" />
            {t('orders.title')}
          </Link>
          {/* asChild: the Button's look on the Link itself, so it stays a real link (spec 0006, AC-14).
              The order form mounts afresh there, so it opens empty. */}
          <Button asChild variant="outline" size="xl" className="px-4">
            <Link href="/manual-request">{t('orderPage.newOrder')}</Link>
          </Button>
        </div>

        {/* After an order whose customer could not be saved (spec 0005). */}
        <CustomerSaveNotice code={customerSave} />
        {/* An ended order is no longer read every 30 s, so there the box does not promise another try. */}
        <PageStale
          text={
            error && data
              ? t(estimateShown(data.status) ? 'orderPage.refreshFailed' : 'orderPage.refreshFailedEnded')
              : null
          }
        />

        {/* Two columns from 1024 px. The second row takes what is left of the height (1fr), so a tall right column never
            opens a gap on the left. On a phone the three boxes stand in this order: the steps right after the buttons. */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3 lg:grid-rows-[auto_1fr] lg:gap-x-12">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <OrderHeading deliveryId={deliveryId} order={data} />
            {data ? (
              <>
                <OrderNextStep order={data} />
                <OrderActions
                  order={data}
                  otherLegs={otherLegs.filter((leg) => estimateShown(leg.status) && !leg.foodLeftShop)}
                  legsLoaded={!isLeg || legsLoadedFor === deliveryId}
                  onChanged={readAgain}
                  onEdit={() => setEditing(data)}
                  onCancel={() => setCancelOpen(true)}
                  focus={focus}
                />
                <div className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
                  {updatedAt ? (
                    <span className="tabular-nums" data-testid="updated-at">
                      {t('orderPage.updatedAt', { time: format.time(updatedAt) })}
                    </span>
                  ) : null}
                  <Button type="button" variant="ghost" size="xl" className="px-4" onClick={readAgain} disabled={isLoading}>
                    {t('orderPage.refresh')}
                  </Button>
                </div>
              </>
            ) : error ? (
              // Try again goes once the order is here, so its box watches the focus too.
              <div onClickCapture={focus.onClickCapture}>
                <PageFailed
                  title={t('orderPage.loadFailed')}
                  // The server's own sentence for a refusal, else a general line. A 401 is handled by the frame, which
                  // checks the session.
                  line={restaurantErrorText(error, t('common.checkConnection'), i18n)}
                  onRetry={() => {
                    focus.onActed()
                    void refetch()
                  }}
                />
              </div>
            ) : (
              <PageLoading />
            )}
          </div>

          {data ? (
            <>
              <div className="min-w-0 space-y-8 lg:col-start-3 lg:row-span-2 lg:row-start-1">
                <OrderSteps order={data} />
                <OrderRider order={data} />
              </div>

              <div className="min-w-0 space-y-8 lg:col-span-2">
                {/* Spec 0046 (AC-6): the order's other legs. */}
                {isLeg ? (
                  <OrderLegsSection
                    deliveryId={deliveryId}
                    version={legsVersion}
                    onChanged={() => void refetch()}
                    onLegs={handleLegs}
                  />
                ) : null}
                {/* Spec 0032: once it is delivered, the restaurant can report a wrong or missing product. */}
                {data.status === 'DROPPED_OFF' ? (
                  <ReportProductCard
                    deliveryId={data.id}
                    orderItems={data.orderItems ?? []}
                    canReport={!data.customerErasedAt}
                  />
                ) : null}
                {/* Spec 0052 (row 83): the restaurant's complaints about this order's rider, with their outcomes, and
                    the form to file one once the order is delivered or cancelled, if a rider ever took it. */}
                <RiderComplaintSection deliveryId={data.id} status={data.status} hadRider={data.hadRider} />
                <OrderCustomer order={data} />
                <OrderContents order={data} />
                <OrderMore order={data} />
              </div>
            </>
          ) : null}
        </div>
      </div>

      {editing ? (
        <EditDeliveryDialog
          delivery={editing}
          // Read the order again on close too: after a refusal its status has changed (Fable review of row 165).
          onClose={() => {
            setEditing(null)
            // Edit goes when that read says the order has ended.
            focus.onActed()
            void refetch()
          }}
          onSaved={() => {
            setEditing(null)
            toast({ title: t('orders.updated') })
            focus.onActed()
            void refetch()
          }}
        />
      ) : null}
      {cancelOpen ? (
        <CancelDeliveryDialog
          deliveryId={deliveryId}
          onClose={() => setCancelOpen(false)}
          onCancelled={() => {
            setCancelOpen(false)
            toast({ title: t('orders.cancelled') })
            // Cancel goes once the order is read again as cancelled.
            focus.onActed()
            readAgain()
          }}
        />
      ) : null}
    </>
  )
}
