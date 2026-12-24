import Head from 'next/head'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { Button } from '../../../admin-web-components'
import { PageHeader } from './PortalFrame'

// Row 391: a wrong address. The frame's header stays; one button leads back to the orders.
export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <>
      <Head>
        <title>{t('frame.notFoundDocumentTitle')}</title>
      </Head>
      <div className="space-y-6">
        <PageHeader title={t('frame.notFoundTitle')} description={t('frame.notFoundLine')} />
        {/* asChild: the Button's look on the Link itself, so it stays one real link. */}
        <Button asChild size="xl" variant="outline">
          <Link href="/manual-request/deliveries">{t('frame.navMyOrders')}</Link>
        </Button>
      </div>
    </>
  )
}
