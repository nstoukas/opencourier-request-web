import { createContext, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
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
import { SignInScreen } from './SignInScreen'
import { MessageDispatch } from '../../chat/MessageDispatch'
import { LanguageSwitch } from '../../../i18n/LanguageSwitch'
import { forgetChosenBeforeSignIn } from '../../../i18n/languageChoice'
import { PrivacyNoticeOnce } from '../../privacy/PrivacyNoticeOnce'

// The three places a restaurant goes, each with its label's translation key.
// `as const` keeps the strings exact instead of widening them to `string`.
const NAV_LINKS = [
  { href: '/manual-request', labelKey: 'frame.navNewDelivery' },
  { href: '/manual-request/deliveries', labelKey: 'frame.navMyOrders' },
  { href: '/manual-request/customers', labelKey: 'frame.navCustomers' },
] as const

// Row 250: the mask that fades the links' row where it has more to scroll to: 2 rem of fade on each side that has more,
// solid in between. A mask hides by transparency, so the fade shows the header's own background, whatever its colour.
// `CSSProperties` is React's type for an inline style object.
function navFade(left: boolean, right: boolean): CSSProperties | undefined {
  if (!left && !right) return undefined
  const mask = `linear-gradient(to right, ${left ? 'transparent, black 2rem' : 'black, black'}, ${
    right ? 'black calc(100% - 2rem), transparent' : 'black, black'
  })`
  // The -webkit- copy for Safari before 15.4.
  return { maskImage: mask, WebkitMaskImage: mask }
}

interface PortalHeaderProps {
  email: string | null
  onSignOut: () => void
}

/** The sticky 56px header: the co-op's mark, the three pages, the language switch, and Sign Out. */
function PortalHeader({ email, onSignOut }: PortalHeaderProps) {
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const navRef = useRef<HTMLElement>(null)
  // Row 250: whether the links' row has more to scroll to on each side, so a fade can show it (the scrollbar is hidden).
  const [moreLeft, setMoreLeft] = useState(false)
  const [moreRight, setMoreRight] = useState(false)

  // Measures the row: what is hidden left of it (scrolled past) and right of it (not reached yet). 1 px of slack, as
  // browsers round the widths. `useCallback` keeps the same function from one render to the next, so the effect below
  // can list it and remove exactly the listener it added.
  const measureNav = useCallback(() => {
    const nav = navRef.current
    if (!nav) return
    setMoreLeft(nav.scrollLeft > 1)
    setMoreRight(nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1)
  }, [])

  // Measured again when the window changes size (a phone turned sideways) and when the page or the language changes
  // (the labels' widths change).
  useEffect(() => {
    measureNav()
    window.addEventListener('resize', measureNav)
    return () => window.removeEventListener('resize', measureNav)
  }, [measureNav, router.pathname, i18n.language])

  // On a phone the links scroll sideways; bring the current page's link into view, so it is never
  // the one cut off at the edge. `inline: 'nearest'` moves the row only as far as needed.
  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [router.pathname])

  return (
    <header className="sticky top-0 z-20 h-14 border-b bg-background">
      {/* Row 238: the page column is 768px; from 1024px the header gets the wider box its labelled
          buttons need, below that the chat and Sign Out are icons (their names still read out). */}
      <div className="mx-auto flex h-full w-full max-w-3xl items-center gap-1 px-4 lg:max-w-5xl">
        <Link href="/manual-request" className="mr-2 flex shrink-0 items-center gap-2 rounded-md font-semibold">
          {/* The app icon (the sign mark needs 48px, more than a 56px header can give it). */}
          <img src="/icon-192.png" alt="" width={28} height={28} className="size-7 rounded-md" />
          {/* On a phone the icon stands alone, so the name is still read out. */}
          <span className="sr-only sm:not-sr-only">{t('common.appName')}</span>
        </Link>

        {/* The links take the room the mark and the right hand buttons leave: when that is too little
            (a phone), the row scrolls sideways inside the header (never the page), each link on one line. */}
        {/* Row 250: a side that has more links fades out (a CSS mask), the only sign the row scrolls. */}
        <nav
          ref={navRef}
          aria-label={t('frame.navLabel')}
          onScroll={measureNav}
          className="flex min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]"
          style={navFade(moreLeft, moreRight)}
        >
          {NAV_LINKS.map((link) => {
            const isCurrent = router.pathname === link.href
            return (
              // `asChild` makes the Button style its child (the Link) instead of drawing its own
              // <button>, so the result is one plain link and not a button inside a link.
              <Button
                key={link.href}
                asChild
                variant="ghost"
                // Row 250: 44 px high, the touch size the design asks for (PRODUCT.md).
                className={cn('h-11 shrink-0 whitespace-nowrap px-3', isCurrent && 'bg-secondary text-secondary-foreground')}
              >
                <Link href={link.href} aria-current={isCurrent ? 'page' : undefined}>
                  {t(link.labelKey)}
                </Link>
              </Button>
            )
          })}
        </nav>

        {/* Row 238: never narrower than its buttons, so Sign Out always stays on screen. */}
        {/* Row 250: 4 px between the buttons (was 8), giving back part of the width their 44 px touch size takes. */}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {/* The restaurant's chat with the co-op's dispatch (spec 0034, AC-14). */}
          <MessageDispatch email={email} />
          {/* Greek or English (spec 0054, AC-2). */}
          {/* Signed in (the header only shows then): each switch also saves to the account. */}
          <LanguageSwitch signedIn />
          {/* The signed in email shows as Sign Out's tooltip: the header has no room for it as text. */}
          <Button type="button" variant="ghost" className="h-11 min-w-11 shrink-0 px-3" onClick={onSignOut} title={email ?? undefined}>
            <SignOut className="size-5 lg:mr-2 lg:size-4" />
            <span className="sr-only lg:not-sr-only">{t('frame.signOut')}</span>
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

/** A page's h1 (the design system's 30px page title), an optional line under it, and actions. */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {description ? <p className="text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3 text-sm">{actions}</div> : null}
    </div>
  )
}

/**
 * The frame every request-web page sits in. Every page needs the restaurant's session, so
 * the frame checks it once: while it checks, a spinner; signed out, the sign in screen at
 * the same address (so after signing in you land on the page you asked for); signed in,
 * the sticky header and one centered column, at most 768px wide, with the page inside.
 */
// Spec 0078 (AC-25): the one page anyone may read without signing in, the restaurants' privacy notice. Signed out, it
// shows in a plain frame with the language switch; signed in, in the usual one.
const PUBLIC_PAGES = ['/privacy']

// Whether the restaurant is signed in, for a page that shows to both (the privacy page gives the sentence for customers
// only to a signed in restaurant). `createContext` makes a value any component below the frame can read.
export const PortalSignedInContext = createContext(false)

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
          <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-4 px-4">
            {/* The name only: the icon is drawn with <img>, and the lint baseline allows the two there already are. */}
            <Link href="/manual-request" className="rounded-md font-semibold">
              {t('common.appName')}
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
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-muted px-4 text-center">
        <p role="alert" className="max-w-sm text-base">
          {t(SESSION_CHECK_FAILED)}
        </p>
        <Button type="button" className="h-12 px-6 text-base" onClick={() => void refresh()}>
          {t('common.tryAgain')}
        </Button>
      </div>
    )
  }

  if (!isSignedIn) {
    return <SignInScreen onSignedIn={signedIn} notice={sessionEnded ? t(SESSION_ENDED_NOTICE) : undefined} />
  }

  return (
    <div className="min-h-dvh bg-background">
      {/* For keyboard users: the first Tab press offers a jump past the header. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-30 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow-sm"
      >
        {t('frame.skipToContent')}
      </a>
      <PortalHeader email={email} onSignOut={handleSignOut} />
      {/* A sign out that failed, said in words right under the header (spec 0017, AC-6). */}
      {signOutError ? (
        <p role="alert" className="border-b bg-destructive/10 px-4 py-2 text-center text-sm text-destructive">
          {t(signOutError)}
        </p>
      ) : null}
      {/* tabIndex -1 lets the skip link move keyboard focus here, not only the scroll. */}
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl px-4 py-6 outline-none sm:py-8">
        <PortalSignedInContext.Provider value>{children}</PortalSignedInContext.Provider>
      </main>
      {/* Spec 0078 (AC-25): the privacy notice is always one link away. */}
      <footer className="mx-auto w-full max-w-3xl px-4 pb-8 text-sm">
        <Link href="/privacy" className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
          {t('frame.privacy')}
        </Link>
      </footer>
      {/* AC-24: shown once after an approval, never over a form. */}
      <PrivacyNoticeOnce />
    </div>
  )
}
