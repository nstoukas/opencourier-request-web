// Spec 0096: the privacy notice read before signing in. The real frame and the real page: the sign (a link) and the
// language switch above it, no sign in form, and Try again after a failed read.
import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as privacyApi from '../../api/privacyNoticeApi'
import { usePartnerSession } from '../../hooks/usePartnerSession'
import { PortalFrame } from '../portal/components/PortalFrame'
import { PrivacyPage } from './PrivacyPage'

jest.mock('next/router', () => ({
  useRouter: () => ({ pathname: '/privacy', push: jest.fn(), replace: jest.fn() }),
}))
jest.mock('next/head', () => ({ __esModule: true, default: () => null }))
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
jest.mock('../../hooks/usePartnerSession', () => ({ usePartnerSession: jest.fn() }))
jest.mock('../../api/privacyNoticeApi', () => ({
  fetchPublicRestaurantNotice: jest.fn(),
  fetchRestaurantNotice: jest.fn(),
}))

const fetchPublic = privacyApi.fetchPublicRestaurantNotice as jest.Mock

beforeEach(() => {
  fetchPublic.mockReset()
  ;(usePartnerSession as jest.Mock).mockReturnValue({
    isSignedIn: false,
    email: null,
    isLoading: false,
    checkFailed: false,
    sessionEnded: false,
    refresh: jest.fn(),
    recheck: jest.fn(),
    signedIn: jest.fn(),
    signedOut: jest.fn(),
  })
})

const show = () =>
  render(
    <PortalFrame>
      <PrivacyPage />
    </PortalFrame>,
  )

describe('/privacy signed out (spec 0096)', () => {
  it('has the sign, linking to the portal, and the language switch, and no sign in form', async () => {
    fetchPublic.mockResolvedValue({ content: 'Body text', isDraft: false, approvedAt: null })
    show()

    const link = screen.getByRole('link', { name: 'OpenCourier' })
    expect(link).toHaveAttribute('href', '/manual-request')
    expect(link.closest('header')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Ελληνικά' }).closest('header')).toBe(link.closest('header'))
    expect(screen.getByRole('button', { name: 'English' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign In' })).not.toBeInTheDocument()
    expect(await screen.findByText('Body text')).toBeInTheDocument()
  })

  it('Try again reads the notice again, and the focus goes to the title', async () => {
    fetchPublic.mockRejectedValueOnce(new Error('down'))
    fetchPublic.mockResolvedValue({ content: 'Body text', isDraft: false, approvedAt: null })
    show()

    const tryAgain = await screen.findByRole('button', { name: 'Try again' })
    expect(screen.getByRole('alert')).toHaveTextContent("The notice couldn't be loaded.")
    tryAgain.focus()
    fireEvent.click(tryAgain)

    expect(await screen.findByText('Body text')).toBeInTheDocument()
    expect(fetchPublic).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })
})
