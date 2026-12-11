import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import {
  PortalFrame,
  PageHeader,
  SESSION_ENDED_NOTICE,
  SIGN_OUT_FAILED,
  SESSION_CHECK_FAILED,
} from './PortalFrame'
import { createI18n } from '../../../i18n/createI18n'
import { usePartnerSession } from '../../../hooks/usePartnerSession'
import * as api from '../../../api/manualRequestApi'
import { notifyPartnerUnauthorized } from '../../../api/partnerSessionEvents'
import {
  forgetChosenBeforeSignIn,
  markChosenBeforeSignIn,
  wasChosenBeforeSignIn,
} from '../../../i18n/languageChoice'

const t = createI18n('en').t

// Mock next/router
const mockRouter = {
  pathname: '/manual-request',
  push: jest.fn(),
  replace: jest.fn(),
}

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

// Mock next/head
jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))

// Mock next/link to render clean anchor
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: any) => {
    return <a href={href} {...rest}>{children}</a>
  },
}))

// Mock custom hook usePartnerSession
jest.mock('../../../hooks/usePartnerSession', () => ({
  usePartnerSession: jest.fn(),
}))

// Mock manualRequestApi functions
jest.mock('../../../api/manualRequestApi', () => {
  const actual = jest.requireActual('../../../api/manualRequestApi')
  return {
    ...actual,
    loginPartner: jest.fn(),
    logoutPartner: jest.fn(),
    fetchPartnerSession: jest.fn(),
    saveAccountLanguage: jest.fn().mockResolvedValue(undefined),
  }
})

// Mock chatApi for PortalFrame tests
jest.mock('../../../api/chatApi', () => ({
  fetchChatMessages: jest.fn().mockResolvedValue([]),
  sendChatMessage: jest.fn().mockResolvedValue({}),
}))

describe('PortalFrame gate and frame layout', () => {
  const refreshMock = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    mockRouter.pathname = '/manual-request'
  })

  it('renders spinner while checking partner session, gate blocking page content', () => {
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: false,
      email: null,
      isLoading: true,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div data-testid="page-content">Protected restaurant page</div>
      </PortalFrame>
    )

    // Spinner with status role and accessible label
    const spinner = screen.getByRole('status', { name: 'Checking your sign in' })
    expect(spinner).toBeInTheDocument()

    // Page content and header are NOT rendered while loading
    expect(screen.queryByTestId('page-content')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument()
  })

  it('signed out at /manual-request/deliveries shows sign in, and after form sign in shows that page without navigating', async () => {
    mockRouter.pathname = '/manual-request/deliveries'

    // Delegate usePartnerSession to the real hook for this test so onSignedIn (refresh)
    // executes the real session fetch state transition and re-renders PortalFrame.
    const { usePartnerSession: actualUsePartnerSession } = jest.requireActual('../../../hooks/usePartnerSession')
    ;(usePartnerSession as jest.Mock).mockImplementation(actualUsePartnerSession)

    // Initial session check is signed out; the second check after loginPartner flips to signed in.
    ;(api.fetchPartnerSession as jest.Mock)
      .mockResolvedValueOnce({ signedIn: false, email: null })
      .mockResolvedValueOnce({ signedIn: true, email: 'restaurant@volos.test' })

    ;(api.loginPartner as jest.Mock).mockResolvedValue({ email: 'restaurant@volos.test' })

    render(
      <PortalFrame>
        <div data-testid="my-orders-page">My Orders Page Content</div>
      </PortalFrame>
    )

    // Shows SignInScreen at /manual-request/deliveries while page content is gate-blocked
    expect(await screen.findByRole('heading', { name: 'Restaurant Portal' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Email/i)).toBeInTheDocument()
    expect(screen.queryByTestId('my-orders-page')).not.toBeInTheDocument()

    // Sign in through the real SignInScreen form
    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: 'restaurant@volos.test' } })
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'secretpass' } })
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }))

    // After success, shows that page without having pushed or replaced the address
    expect(await screen.findByTestId('my-orders-page')).toBeInTheDocument()
    expect(mockRouter.push).not.toHaveBeenCalled()
    expect(mockRouter.replace).not.toHaveBeenCalled()
  })

  it('signed in renders sticky 56px header and centered column at most 768px (max-w-3xl)', () => {
    mockRouter.pathname = '/manual-request'
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'restaurant@volos.test',
      isLoading: false,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div data-testid="order-form">Order Form Content</div>
      </PortalFrame>
    )

    // Sticky 56px header (h-14 is 56px)
    const header = screen.getByRole('banner')
    expect(header).toHaveClass('sticky', 'top-0', 'h-14', 'border-b', 'bg-background')

    // Header max 768px container (max-w-3xl is 768px)
    const headerContainer = header.querySelector('.max-w-3xl')
    expect(headerContainer).toBeInTheDocument()

    // Header icon and branding with phone-friendly sr-only classes
    const brandLink = screen.getByRole('link', { name: /OpenCourier/i })
    expect(brandLink).toHaveAttribute('href', '/manual-request')
    const appIcon = brandLink.querySelector('img')
    expect(appIcon).toHaveAttribute('src', '/icon-192.png')

    // Email is Sign Out's tooltip, not visible text in the header (row 238)
    expect(screen.queryByText('restaurant@volos.test')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign Out' })).toHaveAttribute('title', 'restaurant@volos.test')

    // Nav links: New Delivery, My Orders, and Customers
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const newDeliveryLink = screen.getByRole('link', { name: 'New Delivery' })
    const myOrdersLink = screen.getByRole('link', { name: 'My Orders' })
    const customersLink = screen.getByRole('link', { name: 'Customers' })
    expect(nav).toContainElement(newDeliveryLink)
    expect(nav).toContainElement(myOrdersLink)
    expect(nav).toContainElement(customersLink)
    expect(customersLink).toHaveAttribute('href', '/manual-request/customers')

    // Current page: /manual-request has aria-current="page" and shading
    expect(newDeliveryLink).toHaveAttribute('aria-current', 'page')
    expect(newDeliveryLink).toHaveClass('bg-secondary')
    expect(myOrdersLink).not.toHaveAttribute('aria-current')
    expect(customersLink).not.toHaveAttribute('aria-current')

    // Centered column max 768px (<main id="main" class="mx-auto w-full max-w-3xl...">)
    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('id', 'main')
    expect(main).toHaveClass('mx-auto', 'w-full', 'max-w-3xl')
    expect(screen.getByTestId('order-form')).toBeInTheDocument()

    // Skip to content accessible jump link
    const skipLink = screen.getByRole('link', { name: 'Skip to content' })
    expect(skipLink).toHaveAttribute('href', '#main')
  })

  it('shows "Message Dispatch" button when signed in, clicking it opens conversation sheet; signed out screen does not show it (AC-14)', async () => {
    // 1. Signed out: Message Dispatch button is not rendered
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: false,
      email: null,
      isLoading: false,
      refresh: refreshMock,
    })

    const { rerender } = render(
      <PortalFrame>
        <div data-testid="page-content">Protected content</div>
      </PortalFrame>
    )

    expect(screen.queryByRole('button', { name: /Message Dispatch/i })).not.toBeInTheDocument()

    // 2. Signed in: Message Dispatch button is in header
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'restaurant@volos.test',
      isLoading: false,
      refresh: refreshMock,
    })

    rerender(
      <PortalFrame>
        <div data-testid="page-content">Protected content</div>
      </PortalFrame>
    )

    const dispatchBtn = screen.getByRole('button', { name: /Message Dispatch/i })
    expect(dispatchBtn).toBeInTheDocument()

    // Clicking it opens the side sheet with conversation title "Dispatch"
    fireEvent.click(dispatchBtn)
    expect(await screen.findByRole('heading', { level: 2, name: 'Dispatch' })).toBeInTheDocument()
    expect(screen.getByText(/Write to the co-op's dispatch about an order or anything else/i)).toBeInTheDocument()
  })

  it('passes signed in partner email to MessageDispatch so read marks are saved per-restaurant', async () => {
    const { fetchChatMessages } = require('../../../api/chatApi')
    const dispMsg = {
      id: 'disp-pf-1',
      senderKind: 'DISPATCH',
      senderName: 'Dispatch',
      body: 'Welcome to dispatch chat',
      deliveryId: null,
      orderReference: null,
      createdAt: '2026-11-17T12:00:00.000Z',
    }
    ;(fetchChatMessages as jest.Mock).mockResolvedValue([dispMsg])

    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'nosh@volos.gr',
      isLoading: false,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div>Content</div>
      </PortalFrame>
    )

    const dispatchBtn = await screen.findByRole('button', { name: /Message Dispatch/i })
    fireEvent.click(dispatchBtn)

    // Opening the sheet marks messages seen under this restaurant's specific storage key
    await waitFor(() => {
      const stored = window.localStorage.getItem('oc_chat_last_seen:nosh@volos.gr')
      expect(stored).toBeTruthy()
      expect(JSON.parse(stored!).id).toBe('disp-pf-1')
    })
    // The generic/unscoped CHAT_SEEN_KEY is not written
    expect(window.localStorage.getItem('oc_chat_last_seen')).toBeNull()
  })

  it('sets aria-current="page" and shading on My Orders when pathname is /manual-request/deliveries', () => {
    mockRouter.pathname = '/manual-request/deliveries'
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'restaurant@volos.test',
      isLoading: false,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div>Deliveries content</div>
      </PortalFrame>
    )

    const newDeliveryLink = screen.getByRole('link', { name: 'New Delivery' })
    const myOrdersLink = screen.getByRole('link', { name: 'My Orders' })

    expect(myOrdersLink).toHaveAttribute('aria-current', 'page')
    expect(myOrdersLink).toHaveClass('bg-secondary')
    expect(newDeliveryLink).not.toHaveAttribute('aria-current')
  })

  it('sets aria-current="page" and shading on Customers when pathname is /manual-request/customers', () => {
    mockRouter.pathname = '/manual-request/customers'
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'restaurant@volos.test',
      isLoading: false,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div>Customers content</div>
      </PortalFrame>
    )

    const newDeliveryLink = screen.getByRole('link', { name: 'New Delivery' })
    const myOrdersLink = screen.getByRole('link', { name: 'My Orders' })
    const customersLink = screen.getByRole('link', { name: 'Customers' })

    expect(customersLink).toHaveAttribute('aria-current', 'page')
    expect(customersLink).toHaveClass('bg-secondary')
    expect(newDeliveryLink).not.toHaveAttribute('aria-current')
    expect(myOrdersLink).not.toHaveAttribute('aria-current')
  })

  it('Sign Out calls logoutPartner and signedOut, and stays on the current address', async () => {
    mockRouter.pathname = '/manual-request/deliveries'
    ;(api.logoutPartner as jest.Mock).mockResolvedValue(undefined)
    const signedOutMock = jest.fn().mockResolvedValue(undefined)

    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'restaurant@volos.test',
      isLoading: false,
      signedOut: signedOutMock,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div>Deliveries content</div>
      </PortalFrame>
    )

    const signOutBtn = screen.getByRole('button', { name: /Sign Out/i })
    fireEvent.click(signOutBtn)

    await waitFor(() => {
      expect(api.logoutPartner).toHaveBeenCalledTimes(1)
      expect(signedOutMock).toHaveBeenCalledTimes(1)
    })

    // PINNED: Sign Out keeps the address (does not router.push or router.replace)
    expect(mockRouter.push).not.toHaveBeenCalled()
    expect(mockRouter.replace).not.toHaveBeenCalled()
  })

  it('sign out clears any pre-sign-in language choice via forgetChosenBeforeSignIn (decision 47.55)', async () => {
    ;(api.logoutPartner as jest.Mock).mockResolvedValue(undefined)
    const signedOutMock = jest.fn()

    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'restaurant@volos.test',
      isLoading: false,
      signedOut: signedOutMock,
      refresh: refreshMock,
    })

    // Simulate language marked before sign in
    markChosenBeforeSignIn()
    expect(wasChosenBeforeSignIn()).toBe(true)

    render(
      <PortalFrame>
        <div>Deliveries content</div>
      </PortalFrame>,
    )

    const signOutBtn = screen.getByRole('button', { name: /Sign Out/i })
    fireEvent.click(signOutBtn)

    await waitFor(() => {
      expect(signedOutMock).toHaveBeenCalledTimes(1)
    })

    // Choice is cleared so the next person on this computer starts clean
    expect(wasChosenBeforeSignIn()).toBe(false)
  })

  it('PortalHeader LanguageSwitch calls saveAccountLanguage when switched while signed in (decision 47.55)', async () => {
    ;(api.saveAccountLanguage as jest.Mock).mockResolvedValue(undefined)

    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'restaurant@volos.test',
      isLoading: false,
      signedOut: jest.fn(),
      refresh: refreshMock,
    })

    const i18n = createI18n('el')
    render(
      <I18nextProvider i18n={i18n}>
        <PortalFrame>
          <div>Deliveries content</div>
        </PortalFrame>
      </I18nextProvider>,
    )

    // Language switch is present in header; clicking English saves choice to the user's account
    const enBtn = screen.getByRole('button', { name: 'English' })
    fireEvent.click(enBtn)

    await waitFor(() => {
      expect(api.saveAccountLanguage).toHaveBeenCalledWith('en')
    })
  })

  it('failed sign out keeps restaurant signed in and shows error alert under header (spec 0017, AC-6)', async () => {
    ;(api.logoutPartner as jest.Mock).mockRejectedValue(new Error('Sign out failed (HTTP 500)'))
    const signedOutMock = jest.fn()

    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'restaurant@volos.test',
      isLoading: false,
      signedOut: signedOutMock,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div data-testid="page-content">Deliveries content</div>
      </PortalFrame>
    )

    const signOutBtn = screen.getByRole('button', { name: /Sign Out/i })
    fireEvent.click(signOutBtn)

    await waitFor(() => {
      expect(api.logoutPartner).toHaveBeenCalledTimes(1)
    })

    // signedOut was not called because sign out failed
    expect(signedOutMock).not.toHaveBeenCalled()

    // Page content is still displayed (restaurant stays signed in)
    expect(screen.getByTestId('page-content')).toBeInTheDocument()

    // Error alert is displayed with SIGN_OUT_FAILED
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(t(SIGN_OUT_FAILED))
  })

  it('subscribes to onPartnerUnauthorized and triggers recheck on 401 (spec 0017, AC-5)', () => {
    const recheckMock = jest.fn().mockResolvedValue(undefined)
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email: 'restaurant@volos.test',
      isLoading: false,
      recheck: recheckMock,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div>Page content</div>
      </PortalFrame>
    )

    expect(recheckMock).not.toHaveBeenCalled()

    // 401 occurs elsewhere in manualRequestFetch
    notifyPartnerUnauthorized()

    expect(recheckMock).toHaveBeenCalledTimes(1)
  })

  it('shows SignInScreen with "Your session ended. Sign in again." when sessionEnded is true (spec 0017, AC-5)', () => {
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: false,
      email: null,
      isLoading: false,
      sessionEnded: true,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div>Deliveries content</div>
      </PortalFrame>
    )

    expect(screen.getByRole('status')).toHaveTextContent(t(SESSION_ENDED_NOTICE))
  })

  it('shows SignInScreen without session ended notice on first visit signed out', () => {
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: false,
      email: null,
      isLoading: false,
      sessionEnded: false,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div>Deliveries content</div>
      </PortalFrame>
    )

    expect(screen.queryByText(t(SESSION_ENDED_NOTICE))).not.toBeInTheDocument()
  })

  it('renders check failed screen with Try again button when checkFailed is true and signed out (spec 0017, AC-6)', () => {
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: false,
      email: null,
      isLoading: false,
      checkFailed: true,
      refresh: refreshMock,
    })

    render(
      <PortalFrame>
        <div>Deliveries content</div>
      </PortalFrame>
    )

    expect(screen.getByRole('alert')).toHaveTextContent(t(SESSION_CHECK_FAILED))
    const tryAgainBtn = screen.getByRole('button', { name: 'Try again' })
    expect(tryAgainBtn).toBeInTheDocument()

    fireEvent.click(tryAgainBtn)
    expect(refreshMock).toHaveBeenCalledTimes(1)
  })

  it('spec 0065 (AC-6): keeps a signed in restaurant in the portal when a session recheck answers 429', async () => {
    // Use the real usePartnerSession hook so PortalFrame's 401 listener drives fetchPartnerSession directly.
    const { usePartnerSession: actualUsePartnerSession } = jest.requireActual('../../../hooks/usePartnerSession')
    ;(usePartnerSession as jest.Mock).mockImplementation(actualUsePartnerSession)

    // Controlled promise so we can flush the rejected recheck completely before asserting.
    let rejectRecheck!: (err: Error) => void
    const recheckPromise = new Promise<never>((_resolve, reject) => {
      rejectRecheck = reject
    })

    ;(api.fetchPartnerSession as jest.Mock)
      .mockResolvedValueOnce({ signedIn: true, email: 'restaurant@volos.test' })
      .mockReturnValueOnce(recheckPromise)

    render(
      <PortalFrame>
        <div data-testid="protected-orders">My Orders Content</div>
      </PortalFrame>,
    )

    expect(await screen.findByTestId('protected-orders')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign Out' })).toHaveAttribute('title', 'restaurant@volos.test')

    // A 401 from another call triggers recheck(); settle its 429 refusal inside act.
    act(() => {
      notifyPartnerUnauthorized()
    })
    expect(api.fetchPartnerSession).toHaveBeenCalledTimes(2)

    await act(async () => {
      rejectRecheck(new Error('Session check failed (HTTP 429)'))
      await recheckPromise.catch(() => {})
    })

    // Restaurant stays signed in: protected page remains visible and SignInScreen never appears.
    expect(screen.getByTestId('protected-orders')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign Out' })).toHaveAttribute('title', 'restaurant@volos.test')
    expect(screen.queryByRole('heading', { name: 'Restaurant Portal' })).not.toBeInTheDocument()
    expect(screen.queryByText(t(SESSION_ENDED_NOTICE))).not.toBeInTheDocument()
  })

  it('spec 0065 (AC-6): initial session check refused with 429 shows check-failed retry screen instead of signing out', async () => {
    const { usePartnerSession: actualUsePartnerSession } = jest.requireActual('../../../hooks/usePartnerSession')
    ;(usePartnerSession as jest.Mock).mockImplementation(actualUsePartnerSession)

    ;(api.fetchPartnerSession as jest.Mock)
      .mockRejectedValueOnce(new Error('Session check failed (HTTP 429)'))
      .mockResolvedValueOnce({ signedIn: true, email: 'restaurant@volos.test' })

    render(
      <PortalFrame>
        <div data-testid="protected-orders">My Orders Content</div>
      </PortalFrame>,
    )

    // Shows check-failed alert with Try again, never the sign-in screen or "Your session ended".
    expect(await screen.findByRole('alert')).toHaveTextContent(t(SESSION_CHECK_FAILED))
    expect(screen.queryByRole('heading', { name: 'Restaurant Portal' })).not.toBeInTheDocument()
    expect(screen.queryByText(t(SESSION_ENDED_NOTICE))).not.toBeInTheDocument()

    // Retrying once the limit passes lands directly on the signed-in page.
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('protected-orders')).toBeInTheDocument()
  })
})

// JSDOM does not run Tailwind CSS layout, so these tests pin the responsive flex/breakpoint
// classes that keep every header control on screen at 360, 390, and 820 px (scope row 238).
describe('PortalHeader responsive class contract (row 238)', () => {
  const renderSignedInHeader = (email: string | null = 'restaurant@volos.test', lang: 'en' | 'el' = 'en') => {
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      email,
      isLoading: false,
      refresh: jest.fn(),
      recheck: jest.fn(),
      signedIn: jest.fn(),
      signedOut: jest.fn(),
    })

    const frame = (
      <PortalFrame>
        <div>Page content</div>
      </PortalFrame>
    )

    // English uses the shared Jest i18n setup; Greek wraps in its own I18nextProvider.
    if (lang === 'el') {
      return render(<I18nextProvider i18n={createI18n('el')}>{frame}</I18nextProvider>)
    }
    return render(frame)
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockRouter.pathname = '/manual-request'
  })

  it('right hand action group has shrink-0 and not min-w-0 so buttons never get squeezed off screen', () => {
    renderSignedInHeader()

    const signOutBtn = screen.getByRole('button', { name: 'Sign Out' })
    const chatBtn = screen.getByRole('button', { name: 'Message Dispatch' })
    const rightGroup = signOutBtn.parentElement

    expect(rightGroup).not.toBeNull()
    expect(rightGroup).toContainElement(chatBtn)
    expect(rightGroup).toContainElement(screen.getByRole('button', { name: 'English' }))
    expect(rightGroup).toContainElement(signOutBtn)

    // shrink-0 prevents flexbox from narrowing the action group below its buttons' width;
    // min-w-0 would allow the container to collapse and push Sign Out past the viewport edge.
    expect(rightGroup).toHaveClass('shrink-0')
    expect(rightGroup).not.toHaveClass('min-w-0')
    expect(signOutBtn).toHaveClass('shrink-0')
  })

  it('nav row has min-w-0 and overflow-x-auto with no md:shrink-0 so links scroll inside the header when short of room', () => {
    renderSignedInHeader()

    const nav = screen.getByRole('navigation', { name: 'Main' })

    expect(nav).toHaveClass('min-w-0', 'overflow-x-auto')
    expect(nav).not.toHaveClass('md:shrink-0')
    expect(nav).not.toHaveClass('shrink-0')

    // Each link stays on one line so overflow scrolls horizontally rather than wrapping.
    for (const link of within(nav).getAllByRole('link')) {
      expect(link).toHaveClass('shrink-0', 'whitespace-nowrap')
    }
  })

  it('header inner container keeps max-w-3xl below lg and widens to lg:max-w-5xl where labelled buttons return', () => {
    renderSignedInHeader()

    const header = screen.getByRole('banner')
    const headerContainer = header.firstElementChild

    expect(headerContainer).toHaveClass('max-w-3xl', 'lg:max-w-5xl')
  })

  it('Sign Out label is sr-only below lg (uses lg: breakpoint, not sm:) while keeping its accessible name in English and Greek', () => {
    const { unmount } = renderSignedInHeader('restaurant@volos.test', 'en')

    const enSignOutBtn = screen.getByRole('button', { name: 'Sign Out' })
    const enLabel = within(enSignOutBtn).getByText('Sign Out')
    const enIcon = enSignOutBtn.querySelector('svg')

    expect(enLabel).toHaveClass('sr-only', 'lg:not-sr-only')
    expect(enLabel.className).toContain('lg:')
    expect(enLabel).not.toHaveClass('sm:not-sr-only')
    expect(enLabel).not.toHaveClass('md:not-sr-only')
    expect(enIcon).toHaveClass('lg:mr-2', 'lg:size-4')
    expect(enIcon).not.toHaveClass('sm:mr-2')
    expect(enIcon).not.toHaveClass('sm:size-4')

    unmount()

    // Same contract in Greek, where labels are longer and previously overflowed at tablet widths.
    renderSignedInHeader('restaurant@volos.test', 'el')

    const elSignOutBtn = screen.getByRole('button', { name: 'Αποσύνδεση' })
    const elLabel = within(elSignOutBtn).getByText('Αποσύνδεση')
    expect(elLabel).toHaveClass('sr-only', 'lg:not-sr-only')
    expect(elLabel.className).toContain('lg:')
    expect(elLabel).not.toHaveClass('sm:not-sr-only')
  })

  it('puts the signed in email on Sign Out title instead of visible text, and omits title when email is null', () => {
    const { unmount } = renderSignedInHeader('kitchen@volos.test')

    const signOutBtn = screen.getByRole('button', { name: 'Sign Out' })
    expect(signOutBtn).toHaveAttribute('title', 'kitchen@volos.test')
    expect(screen.queryByText('kitchen@volos.test')).not.toBeInTheDocument()

    unmount()

    // Edge case: session without an email string leaves title unset rather than showing "null".
    renderSignedInHeader(null)
    const signOutNoEmail = screen.getByRole('button', { name: 'Sign Out' })
    expect(signOutNoEmail).not.toHaveAttribute('title')
  })
})

describe('PageHeader component', () => {
  it('renders design system 30px title, description, and optional actions', () => {
    render(
      <PageHeader
        title="New Delivery"
        description="Ask the co-op for a rider to take an order to your customer."
        actions={<a href="/manual-request/deliveries">All deliveries</a>}
      />
    )

    const h1 = screen.getByRole('heading', { level: 1, name: 'New Delivery' })
    expect(h1).toHaveClass('text-3xl', 'font-bold')
    expect(
      screen.getByText('Ask the co-op for a rider to take an order to your customer.')
    ).toHaveClass('text-muted-foreground')
    expect(screen.getByRole('link', { name: 'All deliveries' })).toBeInTheDocument()
  })
})
