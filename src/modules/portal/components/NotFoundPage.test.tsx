// Row 391: a wrong address shows our own page, in the restaurant's language, inside the portal's frame, with a way back.
// (Not under src/pages/: Next.js would treat it as a route.)

// react-dom/server needs these in jsdom.
const { TextEncoder, TextDecoder } = require('util')
if (typeof globalThis.TextEncoder === 'undefined') {
  globalThis.TextEncoder = TextEncoder
  globalThis.TextDecoder = TextDecoder
}
const { renderToString } = require('react-dom/server')
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import type { AppContext } from 'next/app'
import App from '../../../pages/_app'
import NotFound from '../../../pages/404'
import { createI18n } from '../../../i18n/createI18n'
import { usePartnerSession } from '../../../hooks/usePartnerSession'
import { NotFoundPage } from './NotFoundPage'

jest.mock('next/head', () => ({ __esModule: true, default: ({ children }: { children: React.ReactNode }) => <>{children}</> }))
jest.mock('next/router', () => ({ useRouter: () => ({ pathname: '/404', query: {} }) }))
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
jest.mock('../../../hooks/usePartnerSession', () => ({ usePartnerSession: jest.fn() }))

const session = usePartnerSession as jest.Mock

beforeEach(() => {
  session.mockReturnValue({ isSignedIn: true, email: 'a@b.gr', isLoading: false, refresh: jest.fn(), recheck: jest.fn() })
})

const WORDS = {
  en: {
    title: 'There is no such page',
    line: 'The link may be old or mistyped.',
    back: 'My Orders',
    tab: 'Page not found · OpenCourier',
  },
  el: {
    title: 'Δεν υπάρχει τέτοια σελίδα',
    line: 'Ο σύνδεσμος ίσως είναι παλιός ή λάθος.',
    back: 'Οι παραγγελίες μου',
    tab: 'Η σελίδα δεν βρέθηκε · OpenCourier',
  },
}

async function serverHtml(cookie?: string) {
  const context = {
    ctx: { req: { headers: cookie ? { cookie } : {} } },
    Component: NotFound,
    router: {},
    AppTree: () => null,
  } as unknown as AppContext
  const { language } = await App.getInitialProps(context)
  return renderToString(<App Component={NotFound} pageProps={{}} router={{} as any} language={language} />) as string
}

describe('the page for a wrong address (row 391)', () => {
  it.each(['en', 'el'] as const)('in %s: a heading, a line, the tab title and one link back to the orders', (language) => {
    const words = WORDS[language]
    const { container } = render(
      <I18nextProvider i18n={createI18n(language)}>
        <NotFoundPage />
      </I18nextProvider>,
    )

    expect(screen.getByRole('heading', { level: 1, name: words.title })).toBeInTheDocument()
    expect(screen.getByText(words.line)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: words.back })).toHaveAttribute('href', '/manual-request/deliveries')
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect((container.querySelector('title') ?? document.querySelector('title'))?.textContent).toBe(words.tab)
  })

  it('pages/404 is this page, with no data fetching of its own (Next refuses it there)', () => {
    expect(NotFound).toBe(NotFoundPage)
    expect((NotFound as any).getInitialProps).toBeUndefined()
  })

  it("the server's first HTML is inside the frame and in the cookie's language, Greek without one", async () => {
    const english = await serverHtml('oc_lang=en')
    expect(english).toContain('<header')
    expect(english).toContain(WORDS.en.title)
    expect(english).not.toContain(WORDS.el.title)

    const greek = await serverHtml()
    expect(greek).toContain(WORDS.el.title)
    expect(greek).not.toContain(WORDS.en.title)
  })

  it('signed out, the frame shows the sign in and not the page', async () => {
    session.mockReturnValue({ isSignedIn: false, email: null, isLoading: false, refresh: jest.fn(), recheck: jest.fn() })

    const html = await serverHtml('oc_lang=en')

    expect(html).not.toContain(WORDS.en.title)
    expect(html).toContain('type="password"')
  })
})
