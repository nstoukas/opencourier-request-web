// Row 314: the order page is the restaurant's view, whatever the old mode variable says.
// (Not under src/pages/: Next.js would treat it as a route.)
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { createI18n } from '../../i18n/createI18n'
import { legFixture } from '../legs/legFixtures'

jest.mock('next/router', () => ({ useRouter: () => ({ query: { deliveryId: 'del-1' } }) }))

jest.mock('next/head', () => ({ __esModule: true, default: () => null }))

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))

const VARIABLE = 'NEXT_PUBLIC_MANUAL_REQUEST_API_MODE'

describe.each([
  ["set to 'admin'", 'admin'],
  ['unset', undefined],
])('row 314: the order page with the old mode variable %s', (_name, mode) => {
  const originalFetch = global.fetch
  const originalMode = process.env[VARIABLE]

  beforeEach(() => {
    if (mode === undefined) delete process.env[VARIABLE]
    else process.env[VARIABLE] = mode
    const order = legFixture('del-1', 1, { status: 'ACCEPTED', legNumber: null, legCount: null })
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const result = String(url) === '/api/partner-proxy/deliveries/del-1' ? order : []
      const body = { result }
      return { ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body }
    }) as unknown as typeof fetch
  })

  afterEach(() => {
    if (originalMode === undefined) delete process.env[VARIABLE]
    else process.env[VARIABLE] = originalMode
    global.fetch = originalFetch
  })

  it("shows the restaurant's sections and the All deliveries link", async () => {
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <DeliveryStatusPage />
      </I18nextProvider>,
    )

    // "Schedule" and "Recipient" exist only in the restaurant's view.
    expect(await screen.findByText('Schedule')).toBeInTheDocument()
    expect(screen.getByText('Recipient')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All deliveries' })).toHaveAttribute('href', '/manual-request/deliveries')
  })
})
