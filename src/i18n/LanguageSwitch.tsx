import { useTranslation } from 'react-i18next'
import { Translate } from '@phosphor-icons/react'
import { Button, toast } from '../admin-web-components'
import { saveAccountLanguage } from '../api/manualRequestApi'
import { cn } from '../ui-shared-utils'
import { applyLanguage, markChosenBeforeSignIn } from './languageChoice'
import { LANGUAGES, LANGUAGE_NAMES, toLanguage, type Language } from './language'

// The save on its way, if any: the next one waits for it, so after quick presses the last language is the one the
// account keeps (spec 0095, AC-3).
let savingLanguage: Promise<void> | null = null
function saveInOrder(language: Language): Promise<void> {
  const save = savingLanguage
    ? savingLanguage.catch(() => undefined).then(() => saveAccountLanguage(language))
    : saveAccountLanguage(language)
  savingLanguage = save
  const done = () => {
    if (savingLanguage === save) savingLanguage = null
  }
  save.then(done, done)
  return save
}

// What both switches below do on a press: this page at once, then the cookie, then the account when signed in.
function useLanguageChoice(signedIn: boolean) {
  // useTranslation gives the page's i18next instance; `i18n.language` is the language on show.
  const { t, i18n } = useTranslation()
  const current = toLanguage(i18n.language)
  const choose = (language: Language) => {
    if (language === current) return
    applyLanguage(i18n, language)
    if (!signedIn) {
      // On the sign in card: sign in will save this choice to the account.
      markChosenBeforeSignIn()
      return
    }
    // The page has already switched; a failed save only means the next sign in starts in the old one.
    saveInOrder(language).catch(() => toast({ title: t('language.saveFailed'), variant: 'destructive' }))
  }
  return { t, current, choose }
}

/**
 * The header's language button (spec 0095, AC-3): one press goes to the other language. Its name is that language, in
 * that language, so a reader who can't read this page still finds it.
 */
export function LanguageButton() {
  const { current, choose } = useLanguageChoice(true)
  const other = LANGUAGES.find((language) => language !== current) ?? current
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xl"
      className="shrink-0"
      lang={other}
      aria-label={LANGUAGE_NAMES[other]}
      title={LANGUAGE_NAMES[other]}
      onClick={() => choose(other)}
    >
      <Translate className="size-6" />
    </Button>
  )
}

/**
 * The language switch (spec 0054, AC-2): "ΕΛ" and "EN" side by side, the current one pressed.
 * A tap switches this page at once with no reload, saves the choice in the `oc_lang` cookie (so the
 * next page load renders in it on the server) and, when signed in, on the restaurant user's own account
 * (`User.language`, through `PUT partner/v1/auth/language`), so the next sign in on any computer and the
 * mails start in it. The same behaviour as adminweb's switch (decision 47.32).
 * `signedIn` is false on the sign in card: there the choice waits for the sign in, which saves it.
 */
export function LanguageSwitch({ className, signedIn = false }: { className?: string; signedIn?: boolean }) {
  const { t, current, choose } = useLanguageChoice(signedIn)

  return (
    <div role="group" aria-label={t('language.label')} className={cn('flex shrink-0 rounded-md border p-0.5', className)}>
      {LANGUAGES.map((language) => (
        <button
          key={language}
          type="button"
          lang={language}
          aria-pressed={language === current}
          // The full name for screen readers and the tooltip; the two letters on screen.
          aria-label={LANGUAGE_NAMES[language]}
          title={LANGUAGE_NAMES[language]}
          onClick={() => choose(language)}
          className={cn(
            // Row 250: 44 by 44 px, the touch size the design asks for (was 36 by 32).
            'h-11 min-w-11 rounded px-2 text-xs font-semibold uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            language === current ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {language === 'el' ? 'ΕΛ' : 'EN'}
        </button>
      ))}
    </div>
  )
}
