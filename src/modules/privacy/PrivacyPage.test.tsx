import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { PrivacyPage } from './PrivacyPage'
import { createI18n } from '../../i18n/createI18n'
import * as privacyApi from '../../api/privacyNoticeApi'

// Spec 0078, AC-21 and AC-22: the restaurants' notice page, in the reader's language, with the Draft label until
// the co-op approves it and the approval date after.

jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))
jest.mock('../../api/privacyNoticeApi', () => ({
  fetchPublicRestaurantNotice: jest.fn(),
  fetchRestaurantNotice: jest.fn().mockResolvedValue({ customerNoticeUrl: null }),
}))
// The frame is not under test; only the context and header the page takes from it.
jest.mock('../portal/components/PortalFrame', () => {
  const React = require('react')
  return {
    PortalSignedInContext: React.createContext(false),
    PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
  }
})

const fetchPublic = privacyApi.fetchPublicRestaurantNotice as jest.Mock

function renderIn(language: 'en' | 'el') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <PrivacyPage />
    </I18nextProvider>,
  )
}

describe('PrivacyPage (AC-21, AC-22)', () => {
  beforeEach(() => fetchPublic.mockReset())

  it('says Draft in English for a notice never approved, with no approval date', async () => {
    fetchPublic.mockResolvedValue({ content: 'Body text', isDraft: true, approvedAt: null })
    renderIn('en')
    expect(await screen.findByText(/^Draft:/)).toBeInTheDocument()
    expect(screen.getByText('Body text')).toBeInTheDocument()
    expect(screen.queryByText(/Approved/)).not.toBeInTheDocument()
  })

  it('says Προσχέδιο in Greek for a draft, and asks the server for Greek', async () => {
    fetchPublic.mockResolvedValue({ content: 'Κείμενο', isDraft: true, approvedAt: null })
    renderIn('el')
    expect(await screen.findByText(/^Προσχέδιο/)).toBeInTheDocument()
    expect(fetchPublic).toHaveBeenCalledWith('el', expect.anything())
    expect(screen.getByRole('article')).toHaveAttribute('lang', 'el')
  })

  it('shows the approval date and no Draft label for an approved notice', async () => {
    fetchPublic.mockResolvedValue({ content: 'Approved body', isDraft: false, approvedAt: '2026-12-01T10:00:00.000Z' })
    renderIn('en')
    expect(await screen.findByText(/Approved .*2026/)).toBeInTheDocument()
    expect(screen.queryByText(/Draft/)).not.toBeInTheDocument()
    expect(fetchPublic).toHaveBeenCalledWith('en', expect.anything())
  })

  it('shows the Greek approval wording for an approved notice in Greek', async () => {
    fetchPublic.mockResolvedValue({ content: 'Κείμενο', isDraft: false, approvedAt: '2026-12-01T10:00:00.000Z' })
    renderIn('el')
    expect(await screen.findByText(/Εγκρίθηκε .*2026/)).toBeInTheDocument()
    expect(screen.queryByText(/Προσχέδιο/)).not.toBeInTheDocument()
  })

  it('shows an alert when the notice cannot be loaded', async () => {
    fetchPublic.mockRejectedValue(new Error('down'))
    renderIn('en')
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
  })

  it('does not show the customers card when signed out', async () => {
    fetchPublic.mockResolvedValue({ content: 'Body', isDraft: false, approvedAt: '2026-12-01T10:00:00.000Z' })
    renderIn('en')
    await screen.findByText('Body')
    expect(screen.queryByText('For your customers')).not.toBeInTheDocument()
  })
})
