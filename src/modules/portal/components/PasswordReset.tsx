import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Key } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  AlertDescription,
  Button,
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  Input,
  Spinner,
} from '../../../admin-web-components'
import { requestPasswordResetCode, resetPartnerPassword } from '../../../api/manualRequestApi'
import { serverMessage } from '../../../i18n/serverText'
import { cn } from '../../../ui-shared-utils'
import { focusPageHeading } from '../focusHeading'
import { SignInFailed } from './SignInFailed'

// The backend's limits (spec 0039): a six digit code, a password of 8 to 72 characters (bcrypt's limit).
const CODE_PATTERN = /^\d{6}$/
// Review of row 153: something@something.something, checked here so a typo gets this page's sentence instead of
// the server's validation English. The server checks it properly. Row 246: the sign in card uses it too.
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_MIN = 8
const PASSWORD_MAX = 72

// The full width of the card, and as tall as its words need: a long Greek label takes two lines on a phone.
const WIDE_BUTTON = 'h-auto min-h-12 w-full px-2 py-2'

// Why a try failed. `noAnswer` is true when the server said nothing at all.
interface Failure {
  text: string
  noAnswer: boolean
}

const refusal = (text: string): Failure => ({ text, noAnswer: false })

type Step = 'ask' | 'code' | 'done'

interface PasswordResetProps {
  // The email typed on the sign in card, so the restaurant does not type it twice.
  initialEmail: string
  // Back to the sign in card, with the email to fill in there.
  onBack: (email: string) => void
}

/**
 * Row 153: a restaurant resets its own forgotten password by an emailed code, the riders' flow (spec 0039). Three
 * steps inside the sign in card: ask for a code, type it with a new password, then a note to sign in again. The
 * first answer never says whether the email has a login, so neither does this page.
 */
export function PasswordReset({ initialEmail, onBack }: PasswordResetProps) {
  const { t, i18n } = useTranslation()
  const [step, setStep] = useState<Step>('ask')
  const [email, setEmail] = useState(initialEmail)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [failure, setFailure] = useState<Failure | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [apiKeyRemoved, setApiKeyRemoved] = useState(false)

  // The server's refusal in the restaurant's language (a wrong code, mail not set up), else this page's own words.
  const failureOf = (err: unknown): Failure => {
    const status = (err as { statusCode?: number } | null)?.statusCode
    if (status === 429) return refusal(t('signIn.tooManyTries'))
    const words = serverMessage(err as any, i18n)
    return words ? refusal(words) : { text: t('signIn.serverDown'), noAnswer: true }
  }

  // Each step takes the place of the one before it, button and all, so the focus goes to the new title.
  useEffect(() => focusPageHeading(), [step])

  const askForCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(email.trim())) {
      setFailure(refusal(email.trim() ? t('signIn.badEmail') : t('reset.emailMissing')))
      return
    }
    setIsSending(true)
    setFailure(null)
    try {
      await requestPasswordResetCode(email.trim())
      setStep('code')
    } catch (err) {
      setFailure(failureOf(err))
    } finally {
      setIsSending(false)
    }
  }

  const setNewPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // Checked here first, so a typo never spends one of the code's five tries.
    if (!CODE_PATTERN.test(code.trim())) {
      setFailure(refusal(t('reset.codeFormat')))
      return
    }
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
      setFailure(refusal(t('reset.passwordLength')))
      return
    }
    setIsSending(true)
    setFailure(null)
    try {
      const answer = await resetPartnerPassword(email.trim(), code.trim(), password)
      setApiKeyRemoved(answer.apiKeyRemoved)
      setPassword('')
      setStep('done')
    } catch (err) {
      setFailure(failureOf(err))
    } finally {
      setIsSending(false)
    }
  }

  const title = (words: string) => (
    <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
      {words}
    </h1>
  )

  // Why the last try failed takes the place of the step's own sentence, so the card says one thing at a time.
  const errorOr = (sentence: ReactNode) =>
    failure ? <SignInFailed title={t('reset.failedTitle')} text={failure.text} noAnswer={failure.noAnswer} /> : sentence

  const backButton = (
    <Button type="button" variant="link" size="xl" className={WIDE_BUTTON} onClick={() => onBack(email.trim())}>
      {t('reset.back')}
    </Button>
  )

  if (step === 'done') {
    return (
      <>
        {title(t('reset.doneTitle'))}
        <p role="status">{t('reset.doneText')}</p>
        {apiKeyRemoved ? (
          <Alert variant="warning">
            <Key className="size-5" />
            <AlertDescription className="text-base">{t('reset.apiKeyRemoved')}</AlertDescription>
          </Alert>
        ) : null}
        <Button type="button" size="xl" className="w-full" onClick={() => onBack(email.trim())}>
          {t('reset.signInNow')}
        </Button>
      </>
    )
  }

  if (step === 'code') {
    return (
      <>
        {title(t('reset.newPassword'))}
        {errorOr(<p role="status">{t('reset.codeSent')}</p>)}
        <form onSubmit={setNewPassword} noValidate className="space-y-6">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="reset-code">{t('reset.code')}</FieldLabel>
              <Input
                id="reset-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                className="h-12 text-base tracking-widest md:text-base"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="reset-password">{t('reset.newPassword')}</FieldLabel>
              <Input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                aria-describedby="reset-password-hint"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-12 text-base md:text-base"
              />
              <FieldDescription id="reset-password-hint">{t('reset.passwordHint')}</FieldDescription>
            </Field>
          </FieldGroup>
          <div className="space-y-2">
            <SendButton isSending={isSending}>{t('reset.setPassword')}</SendButton>
            <Button
              type="button"
              variant="outline"
              size="xl"
              className={WIDE_BUTTON}
              onClick={() => {
                // Review of row 153: a fresh start, without the old code or its error.
                setCode('')
                setFailure(null)
                setStep('ask')
              }}
            >
              {t('reset.newCode')}
            </Button>
            {backButton}
          </div>
        </form>
      </>
    )
  }

  return (
    <>
      {title(t('reset.title'))}
      {errorOr(<p>{t('reset.intro')}</p>)}
      <form onSubmit={askForCode} noValidate className="space-y-6">
        <Field>
          <FieldLabel htmlFor="reset-email">{t('signIn.email')}</FieldLabel>
          <Input
            id="reset-email"
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-12 text-base md:text-base"
          />
        </Field>
        <div className="space-y-2">
          <SendButton isSending={isSending}>{t('reset.sendCode')}</SendButton>
          {backButton}
        </div>
      </form>
    </>
  )
}

/** The form's main button. It is disabled only while it sends, and keeps its full strength then (spec 0096, AC-27). */
function SendButton({ isSending, children }: { isSending: boolean; children: ReactNode }) {
  return (
    <Button type="submit" size="xl" className={cn(WIDE_BUTTON, 'disabled:opacity-100')} disabled={isSending}>
      {isSending ? <Spinner className="mr-2 shrink-0" aria-hidden /> : null}
      {children}
    </Button>
  )
}
