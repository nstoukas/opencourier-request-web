import { useContext, useEffect, useState } from 'react'
import Head from 'next/head'
import { useTranslation } from 'react-i18next'
import { Spinner } from '../../admin-web-components'
import { fetchPublicRestaurantNotice, type PublicNotice } from '../../api/privacyNoticeApi'
import { useFormat } from '../../i18n/useFormat'
import { PageHeader, PortalSignedInContext } from '../portal/components/PortalFrame'
import { CustomerNoticeCard } from './CustomerNoticeCard'
import { NoticeText } from './NoticeText'

// Spec 0078 (AC-21, AC-22, AC-25): the restaurants' privacy notice, from the footer or the sign in screen, signed in or
// not. Signed in, the page also gives the sentence for customers. Read again when the language changes.
export function PrivacyPage() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t, i18n } = useTranslation()
  const signedIn = useContext(PortalSignedInContext)
  const language = i18n.language === 'en' ? 'en' : 'el'
  const [notice, setNotice] = useState<PublicNotice | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    // AbortController cancels the read when the language changes again or the page is left.
    const controller = new AbortController()
    setFailed(false)
    fetchPublicRestaurantNotice(language, controller.signal)
      .then(setNotice)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [language])

  return (
    <>
      <Head>
        <title>{t('privacy.pageTitle')}</title>
      </Head>
      <div className="space-y-6">
        <PageHeader title={t('privacy.title')} />
        {signedIn ? <CustomerNoticeCard /> : null}
        {failed ? (
          <p role="alert" className="text-sm text-destructive">
            {t('privacy.loadFailed')}
          </p>
        ) : notice ? (
          <NoticeArticle notice={notice} language={language} />
        ) : (
          <Spinner className="size-6 text-muted-foreground" label={t('privacy.loading')} />
        )}
      </div>
    </>
  )
}

function NoticeArticle({ notice, language }: { notice: PublicNotice; language: 'el' | 'en' }) {
  const { t } = useTranslation()
  const { date } = useFormat()
  return (
    <article lang={language} className="space-y-4">
      {/* AC-22: a draft says so; an approved notice shows the day it was approved. */}
      {notice.isDraft ? (
        <p className="rounded-md border border-warning bg-warning/10 p-3 text-sm font-medium">{t('privacy.draft')}</p>
      ) : notice.approvedAt ? (
        <p className="text-sm text-muted-foreground">{t('privacy.approved', { date: date(notice.approvedAt) })}</p>
      ) : null}
      <NoticeText markdown={notice.content} />
    </article>
  )
}
