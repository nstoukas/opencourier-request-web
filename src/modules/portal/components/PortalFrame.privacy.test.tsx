import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { PortalFrame } from './PortalFrame'
import { SignInScreen } from './SignInScreen'
import { usePartnerSession } from '../../../hooks/usePartnerSession'

// Spec 0078, AC-25: the notice is reachable from the portal's footer and the sign in screen; the page itself
// opens without signing in.

const mockRouter = { pathname: '/manual-request/deliveries', push: jest.fn(), replace: jest.fn() }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))
jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
jest.mock('../../../hooks/usePartnerSession', () => ({ usePartnerSession: jest.fn() }))
jest.mock('../../../api/chatApi', () => ({
  fetchChatMessages: jest.fn().mockResolvedValue([]),
  sendChatMessage: jest.fn().mockResolvedValue({}),
}))
// The one time screen is tested on its own; here it must not read the server.
jest.mock('../../privacy/PrivacyNoticeOnce', () => ({ PrivacyNoticeOnce: () => null }))

function session(over: Record<string, unknown>) {
  ;(usePartnerSession as jest.Mock).mockReturnValue({
    isSignedIn: true,
    email: 'r@volos.test',
    isLoading: false,
    checkFailed: false,
    sessionEnded: false,
    refresh: jest.fn(),
    recheck: jest.fn(),
    signedIn: jest.fn(),
    signedOut: jest.fn(),
    ...over,
  })
}

describe('privacy links (AC-25)', () => {
  beforeEach(() => {
    mockRouter.pathname = '/manual-request/deliveries'
  })

  it('a signed in page has a Privacy link to /privacy in its footer', () => {
    session({})
    render(
      <PortalFrame>
        <div>page</div>
      </PortalFrame>,
    )
    const link = screen.getByRole('link', { name: 'Privacy' })
    expect(link).toHaveAttribute('href', '/privacy')
    expect(link.closest('footer')).not.toBeNull()
  })

  it('the sign in screen has a Privacy link to /privacy', () => {
    render(<SignInScreen onSignedIn={jest.fn()} />)
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
  })

  it('signed out, /privacy shows the page without the sign in form', () => {
    mockRouter.pathname = '/privacy'
    session({ isSignedIn: false, email: null })
    render(
      <PortalFrame>
        <div data-testid="privacy-page">notice</div>
      </PortalFrame>,
    )
    expect(screen.getByTestId('privacy-page')).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Email/i)).not.toBeInTheDocument()
  })

  it('signed out, any other page still shows the sign in screen and hides the page', () => {
    mockRouter.pathname = '/manual-request/deliveries'
    session({ isSignedIn: false, email: null })
    render(
      <PortalFrame>
        <div data-testid="orders">orders</div>
      </PortalFrame>,
    )
    expect(screen.queryByTestId('orders')).not.toBeInTheDocument()
    expect(screen.getByLabelText(/^Email/i)).toBeInTheDocument()
  })
})
