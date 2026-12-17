import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Card, CardContent, CardHeader, CardTitle, useToast } from '../../admin-web-components'
import { fetchRestaurantNotice } from '../../api/privacyNoticeApi'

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

  useEffect(() => {
    let current = true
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
  }, [])

  if (failed) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {t('privacy.customers.loadFailed')}
      </p>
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
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">{t('privacy.customers.title')}</CardTitle>
        <p className="text-sm text-muted-foreground">{t('privacy.customers.intro')}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {sentences.map(({ language, text }) => (
          <div key={language} className="space-y-2">
            <p className="text-sm font-medium">{t(`privacy.customers.in.${language}`)}</p>
            <p lang={language} className="break-words rounded-md border bg-muted p-3 text-sm">
              {text}
            </p>
            <Button type="button" variant="outline" className="h-11" onClick={() => void copy(text)}>
              {t('privacy.customers.copy')}
              <span className="sr-only"> {t(`privacy.customers.in.${language}`)}</span>
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
