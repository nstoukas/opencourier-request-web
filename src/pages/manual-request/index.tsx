import Head from 'next/head'
import { useTranslation } from 'react-i18next'
import { PauseAndBusy } from '../../modules/availability/PauseAndBusy'
import { CreateDeliveryForm } from '../../modules/manual-request/components/CreateDeliveryForm'
import { PageHeader } from '../../modules/portal/components/PortalFrame'
import { usePortalProfile } from '../../modules/portal/portalProfile'

// Sign in and sign out live in the frame (PortalFrame), so this page only renders once the restaurant is signed in.
export default function ManualRequestPage() {
  const { t } = useTranslation()
  const { availability } = usePortalProfile()

  return (
    <>
      <Head>
        <title>{t('newDelivery.documentTitle')}</title>
      </Head>
      {/* 640 px, the design's width for a form (spec 0095, AC-11). */}
      <div className="mx-auto w-full max-w-[640px]">
        <CreateDeliveryForm
          availability={availability}
          heading={(fromLine) => (
            <PageHeader title={t('newDelivery.title')} description={fromLine} actions={<PauseAndBusy />} />
          )}
        />
      </div>
    </>
  )
}
