import { useContext, useEffect, useState } from 'react'
import Head from 'next/head'
import { useTranslation } from 'react-i18next'
import { Warning } from '@phosphor-icons/react'
import { Alert, AlertDescription } from '../../admin-web-components'
import { fetchPublicRestaurantNotice, type PublicNotice } from '../../api/privacyNoticeApi'
import { useFormat } from '../../i18n/useFormat'
import { PageHeader, PortalSignedInContext } from '../portal/components/PortalFrame'
import { PageFailed, PageLoading } from '../portal/components/PageState'
import { focusPageHeading } from '../portal/focusHeading'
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
  // Goes up by one at each Try again, which makes the effect below read the notice again.
  const [attempt, setAttempt] = useState(0)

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
  }, [language, attempt])

  const tryAgain = () => {
    setAttempt((count) => count + 1)
    // Try again goes away while the notice loads, so the focus moves to the page's title.
    focusPageHeading()
  }

  return (
    <>
      <Head>
        <title>{t('privacy.pageTitle')}</title>
      </Head>
      <div className="space-y-6">
        <PageHeader title={t('privacy.title')} />
        {failed ? (
          <PageFailed title={t('privacy.loadFailed')} line={null} onRetry={tryAgain} />
        ) : notice ? (
          <NoticeArticle notice={notice} language={language} />
        ) : (
          <PageLoading />
        )}
        {signedIn ? <CustomerNoticeCard /> : null}
      </div>
    </>
  )
}

function NoticeArticle({ notice, language }: { notice: PublicNotice; language: 'el' | 'en' }) {
  const { t } = useTranslation()
  const { date } = useFormat()
  return (
    // max-w-prose is about 65 letters a line, a width that reads well.
    <article lang={language} className="max-w-prose space-y-4">
      {/* AC-22: a draft says so; an approved notice shows the day it was approved. */}
      {notice.isDraft ? (
        <Alert variant="warning" role="note">
          <Warning className="size-5" />
          <AlertDescription className="text-base">{t('privacy.draft')}</AlertDescription>
        </Alert>
      ) : notice.approvedAt ? (
        <p className="text-muted-foreground">{t('privacy.approved', { date: date(notice.approvedAt) })}</p>
      ) : null}
      <NoticeText markdown={notice.content} />
    </article>
  )
}
