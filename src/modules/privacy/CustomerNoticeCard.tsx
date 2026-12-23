import { useEffect, useState } from 'react'
import { Copy } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Button, Card, useToast } from '../../admin-web-components'
import { fetchRestaurantNotice } from '../../api/privacyNoticeApi'
import { PageFailed } from '../portal/components/PageState'
import { focusPageHeading } from '../portal/focusHeading'

// The customers' notice in one language: the backend's page is Greek by default, English with ?lang=en.
function inLanguage(url: string, language: 'el' | 'en'): string {
  return language === 'en' ? `${url}?lang=en` : url
}

// Spec 0078 (AC-25): a ready sentence and the customers' notice link, in Greek and English, each with a copy button,
// so telling customers takes the restaurant no effort. Signed in only (the link comes with the restaurant's notice).
export function CustomerNoticeCard() {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const { toast } = useToast()
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  // Goes up by one at each Try again, which makes the effect below ask again.
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    setFailed(false)
    fetchRestaurantNotice()
      .then((notice) => {
        if (current) setUrl(notice.customerNoticeUrl)
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    // An answer that lands after the page is left is dropped.
    return () => {
      current = false
    }
  }, [attempt])

  if (failed) {
    return (
      <PageFailed
        title={t('privacy.customers.loadFailed')}
        line={null}
        onRetry={() => {
          setAttempt((count) => count + 1)
          // Try again goes at once: the focus moves to the page's heading, never lost.
          focusPageHeading()
        }}
      />
    )
  }
  if (!url) return null

  // `t(key, { lng })` gives the sentence in that language whatever the page's own language is.
  const sentences = (['el', 'en'] as const).map((language) => ({
    language,
    text: `${t('privacy.customers.sentence', { lng: language })} ${inLanguage(url, language)}`,
  }))

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast({ title: t('privacy.customers.copied') })
    } catch {
      toast({ title: t('privacy.customers.copyFailed'), variant: 'destructive' })
    }
  }

  return (
    <Card className="max-w-prose space-y-6 p-4 sm:p-6">
      <div className="space-y-2">
        <h2 className="text-xl font-semibold">{t('privacy.customers.title')}</h2>
        <p>{t('privacy.customers.intro')}</p>
      </div>
      {sentences.map(({ language, text }) => (
        <div key={language} className="space-y-2">
          <h3 className="font-semibold">{t(`privacy.customers.in.${language}`)}</h3>
          <p lang={language} className="break-words rounded-md bg-muted px-4 py-3">
            {text}
          </p>
          <Button type="button" variant="outline" size="xl" onClick={() => void copy(text)}>
            <Copy className="mr-2" />
            {t('privacy.customers.copy')}
            <span className="sr-only"> {t(`privacy.customers.in.${language}`)}</span>
          </Button>
        </div>
      ))}
    </Card>
  )
}
