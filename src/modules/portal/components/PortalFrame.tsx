import { createContext, useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { SignOut } from '@phosphor-icons/react'
// useTranslation gives `t`, which turns a key such as 'frame.signOut' into the reader's language.
import { useTranslation } from 'react-i18next'
import { Button, Spinner } from '../../../admin-web-components'
import { cn } from '../../../ui-shared-utils'
import { logoutPartner } from '../../../api/manualRequestApi'
import { onPartnerUnauthorized } from '../../../api/partnerSessionEvents'
import { usePartnerSession } from '../../../hooks/usePartnerSession'
import { PortalProfileProvider, usePortalProfile } from '../portalProfile'
import { OpenCourierSign } from './OpenCourierSign'
import { PageFailed } from './PageState'
import { RestaurantStrips } from './RestaurantStrips'
import { SignInScreen } from './SignInScreen'
import { OrderSearchMemory } from '../../orders/orderSearchMemory'
import { DispatchChatProvider } from '../../chat/DispatchChatProvider'
import { MessageDispatch } from '../../chat/MessageDispatch'
import { LanguageButton, LanguageSwitch } from '../../../i18n/LanguageSwitch'
import { forgetChosenBeforeSignIn } from '../../../i18n/languageChoice'
import { PrivacyNoticeOnce } from '../../privacy/PrivacyNoticeOnce'

// The three places a restaurant goes, each with its label's translation key.
// `as const` keeps the strings exact instead of widening them to `string`.
const NAV_LINKS = [
  { href: '/manual-request', labelKey: 'frame.navNewDelivery' },
  { href: '/manual-request/deliveries', labelKey: 'frame.navMyOrders' },
  { href: '/manual-request/customers', labelKey: 'frame.navCustomers' },
] as const

// The two pages that show many things side by side get the wide column (spec 0096, AC-2); every other page stays at 768 px,
// a width that reads well.
const WIDE_PAGES = ['/manual-request/deliveries', '/manual-request/[deliveryId]/status']

interface PortalHeaderProps {
  email: string | null
  onSignOut: () => void
}

/**
 * The header of every page (spec 0095, AC-1 to AC-3): the OPEN sign and the restaurant's name, the three pages, and chat,
 * language and Sign Out as icons. One row from 1024 px; below that the pages stand on a row of their own.
 */
function PortalHeader({ email, onSignOut }: PortalHeaderProps) {
  const { t } = useTranslation()
  const router = useRouter()
  const { profile } = usePortalProfile()
  const name = profile?.name || t('common.appName')

  return (
    // `[@media(min-height:600px)]:` = only in a window at least that high. On a phone turned sideways the header scrolls
    // away with the page, or two rows of it and the price bar would leave no room for the form.
    <header className="z-20 border-b bg-background [@media(min-height:600px)]:sticky [@media(min-height:600px)]:top-0">
      <div className="flex flex-wrap items-center gap-x-4 px-4 py-2 md:px-6">
        <Link
          href="/manual-request"
          title={name}
          className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-md font-semibold lg:max-w-xs lg:flex-none"
        >
          <OpenCourierSign className="h-10" />
          <span className="truncate">{name}</span>
        </Link>

        <nav
          aria-label={t('frame.navLabel')}
          className="order-last -mx-2 flex basis-full lg:order-none lg:mx-0 lg:flex-1 lg:basis-auto"
        >
          {NAV_LINKS.map((link) => {
            const isCurrent = router.pathname === link.href
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isCurrent ? 'page' : undefined}
                className={cn(
                  'flex min-h-12 flex-auto items-center justify-center rounded-md px-1 text-center text-sm leading-tight focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 lg:flex-none lg:px-3 lg:text-base',
                  isCurrent
                    ? 'font-semibold text-foreground underline decoration-2 underline-offset-[6px]'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t(link.labelKey)}
              </Link>
            )
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          {/* The restaurant's chat with the co-op's dispatch (spec 0034, AC-14). */}
          <MessageDispatch email={email} />
          <LanguageButton />
          {/* The signed in email shows in Sign Out's tooltip: the header has no room for it as text. */}
          <Button
            type="button"
            variant="ghost"
            size="icon-xl"
            className="shrink-0"
            onClick={onSignOut}
            aria-label={t('frame.signOut')}
            title={email ? `${t('frame.signOut')} · ${email}` : t('frame.signOut')}
          >
            <SignOut className="size-6" />
          </Button>
        </div>
      </div>
    </header>
  )
}

interface PageHeaderProps {
  title: string
  description?: ReactNode
  // Links or buttons shown beside the title on wide screens and under it on a phone.
  actions?: ReactNode
}

/**
 * A page's h1 (the design system's 30px page title), an optional line under it, and actions. The h1 can take the focus
 * from code (tabIndex -1): it goes there when the button that held it is gone (focusPageHeading).
 */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 flex-[1_1_16rem] space-y-1">
        <h1 tabIndex={-1} className="text-3xl font-bold tracking-tight outline-none">{title}</h1>
        {description ? <p className="break-words text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3 text-sm">{actions}</div> : null}
    </div>
  )
}

// Spec 0078 (AC-25): the one page anyone may read without signing in, the restaurants' privacy notice. Signed out, it
// shows in a plain frame with the language switch; signed in, in the usual one.
const PUBLIC_PAGES = ['/privacy']

// Whether the restaurant is signed in, for a page that shows to both (the privacy page gives the sentence for customers
// only to a signed in restaurant). `createContext` makes a value any component below the frame can read.
export const PortalSignedInContext = createContext(false)

/**
 * The frame every request-web page sits in. Every page needs the restaurant's session, so
 * the frame checks it once: while it checks, a spinner; signed out, the sign in screen at
 * the same address (so after signing in you land on the page you asked for); signed in,
 * the sticky header and one centered column with the page inside, 768px wide at most (1120px on WIDE_PAGES).
 */
// The translation keys of the frame's three messages (spec 0017), exported for the tests.
export const SESSION_ENDED_NOTICE = 'frame.sessionEnded'
export const SIGN_OUT_FAILED = 'frame.signOutFailed'
export const SESSION_CHECK_FAILED = 'frame.sessionCheckFailed'

export function PortalFrame({ children }: { children: ReactNode }) {
  const { isSignedIn, email, isLoading, checkFailed, sessionEnded, refresh, recheck, signedIn, signedOut } =
    usePartnerSession()
  const { t } = useTranslation()
  const router = useRouter()
  const isPublicPage = PUBLIC_PAGES.includes(router.pathname)
  // The key of a failed sign out's message, translated where it is shown.
  const [signOutError, setSignOutError] = useState<string | null>(null)

  // A 401 from any partner call: check the session again, quietly (spec 0017, AC-5).
  useEffect(() => onPartnerUnauthorized(() => void recheck()), [recheck])

  const handleSignOut = async () => {
    setSignOutError(null)
    try {
      await logoutPartner()
    } catch {
      // Still signed in: say so instead of pretending (AC-6).
      setSignOutError(SIGN_OUT_FAILED)
      return
    }
    // A language picked on the sign in card belongs to the person who signed in with it, not the next one.
    forgetChosenBeforeSignIn()
    await signedOut()
  }

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-muted">
        <Spinner className="size-6 text-muted-foreground" label={t('frame.checkingSignIn')} />
      </div>
    )
  }

  // A public page needs no sign in: signed out (or the check failed), it shows in a plain frame.
  if (isPublicPage && !isSignedIn) {
    return (
      <div className="min-h-dvh bg-background">
        <header className="border-b">
          <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-2">
            {/* The sign leads back to sign in, which stands at every page's address while signed out. */}
            <Link
              href="/manual-request"
              className="flex min-h-12 min-w-12 items-center rounded-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <OpenCourierSign label={t('common.appName')} className="h-10" />
            </Link>
            <LanguageSwitch />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-8">
          {children}
        </main>
      </div>
    )
  }

  if (checkFailed && !isSignedIn) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-muted">
        <PageFailed title={t(SESSION_CHECK_FAILED)} line={null} onRetry={() => void refresh()} />
      </div>
    )
  }

  if (!isSignedIn) {
    return <SignInScreen onSignedIn={signedIn} notice={sessionEnded ? t(SESSION_ENDED_NOTICE) : undefined} />
  }

  return (
    <PortalProfileProvider>
      {/* Around the header and the pages both: a page's button opens the chat panel in the header (spec 0096, AC-15). */}
      <DispatchChatProvider>
        {/* The bottom room is the order form's fixed price bar (it sets the height), so the footer is never under it. */}
        <div className="min-h-dvh bg-background pb-[var(--price-bar-height,0px)] md:pb-0">
          {/* For keyboard users: the first Tab press offers a jump past the header. */}
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-30 focus:rounded-md focus:bg-background focus:p-3 focus:shadow-sm"
          >
            {t('frame.skipToContent')}
          </a>
          <PortalHeader email={email} onSignOut={handleSignOut} />
          {/* A sign out that failed, said in words right under the header (spec 0017, AC-6). */}
          {signOutError ? (
            <p role="alert" className="border-b bg-destructive/10 px-4 py-2 text-center text-destructive">
              {t(signOutError)}
            </p>
          ) : null}
          {/* Paused, disabled, dispatch stopped, busy: under the header of every page (spec 0095, AC-4). */}
          <RestaurantStrips />
          {/* tabIndex -1 lets the skip link move keyboard focus here, not only the scroll. */}
          <main id="main" tabIndex={-1} className={cn('mx-auto w-full px-4 py-6 outline-none sm:py-8', WIDE_PAGES.includes(router.pathname) ? 'max-w-[1120px]' : 'max-w-3xl')}>
            <PortalSignedInContext.Provider value>
              <OrderSearchMemory>{children}</OrderSearchMemory>
            </PortalSignedInContext.Provider>
          </main>
          {/* Spec 0078 (AC-25): the privacy notice is always one link away. */}
          <footer className="border-t px-4 py-2 text-sm md:px-6">
            <Link href="/privacy" className="inline-flex min-h-12 items-center text-muted-foreground underline underline-offset-2 hover:text-foreground">
              {t('frame.privacy')}
            </Link>
          </footer>
          {/* AC-24: shown once after an approval, never over a form. */}
          <PrivacyNoticeOnce />
        </div>
      </DispatchChatProvider>
    </PortalProfileProvider>
  )
}
