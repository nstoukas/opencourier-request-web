import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, act, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { PortalFrame } from './PortalFrame'
import { createI18n } from '../../../i18n/createI18n'
import type { Language } from '../../../i18n/language'
import { usePartnerSession } from '../../../hooks/usePartnerSession'

// Row 250, the header: every link and button is 44 px high (the touch size docs/PRODUCT.md asks for; the icon buttons
// and ΕΛ/EN 44 px wide too), and the links' row, whose scrollbar is hidden, fades out on the side that has more.
// JSDOM lays nothing out: sizes are pinned by class (each Button sets h-11 as its only fixed height), and the fade by
// faking the row's widths and scroll position. The real proof stays the browser measurement in the walkthrough.

const mockRouter = { pathname: '/manual-request', push: jest.fn(), replace: jest.fn() }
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

jest.mock('../../../api/manualRequestApi', () => ({
  ...jest.requireActual('../../../api/manualRequestApi'),
  loginPartner: jest.fn(),
  logoutPartner: jest.fn(),
  fetchPartnerSession: jest.fn(),
  saveAccountLanguage: jest.fn().mockResolvedValue(undefined),
}))

jest.mock('../../../api/chatApi', () => ({
  fetchChatMessages: jest.fn().mockResolvedValue([]),
  sendChatMessage: jest.fn().mockResolvedValue({}),
}))

const WORDS = {
  en: { nav: 'Main', links: ['New Delivery', 'My Orders', 'Customers'], chat: 'Message Dispatch', signOut: 'Sign Out' },
  el: {
    nav: 'Κύριο μενού',
    links: ['Νέα διανομή', 'Οι παραγγελίες μου', 'Πελάτες'],
    chat: 'Μήνυμα στον συντονισμό',
    signOut: 'Αποσύνδεση',
  },
} as const

// Renders signed in, then lets the chat's first read settle, so its state updates land inside act.
async function renderSignedIn(language: Language) {
  ;(usePartnerSession as jest.Mock).mockReturnValue({
    isSignedIn: true,
    email: 'restaurant@volos.test',
    isLoading: false,
    refresh: jest.fn(),
  })
  const view = render(
    <I18nextProvider i18n={createI18n(language)}>
      <PortalFrame>
        <div>page</div>
      </PortalFrame>
    </I18nextProvider>,
  )
  await act(async () => {})
  return view
}

beforeEach(() => {
  jest.clearAllMocks()
  mockRouter.pathname = '/manual-request'
})

describe.each<Language>(['en', 'el'])('header touch targets are 44 px in %s (row 250)', (language) => {
  const words = WORDS[language]

  // Returns any fixed Tailwind height classes (such as h-11, h-9) on an element.
  const fixedHeights = (el: HTMLElement) => el.className.split(/\s+/).filter((cls) => /^h-/.test(cls))

  it('makes the three page links 44 px high', async () => {
    await renderSignedIn(language)
    const nav = screen.getByRole('navigation', { name: words.nav })
    for (const name of words.links) {
      const link = within(nav).getByRole('link', { name })
      expect(link).toHaveClass('h-11')
      expect(fixedHeights(link)).toEqual(['h-11'])
    }
  })

  it('makes the chat and Sign Out buttons 44 by at least 44 px', async () => {
    await renderSignedIn(language)
    for (const button of [screen.getByRole('button', { name: words.chat }), screen.getByRole('button', { name: words.signOut })]) {
      expect(button).toHaveClass('h-11', 'min-w-11')
      expect(fixedHeights(button)).toEqual(['h-11'])
    }
  })

  it('makes the ΕΛ and EN buttons 44 by at least 44 px', async () => {
    await renderSignedIn(language)
    for (const name of ['Ελληνικά', 'English']) {
      const button = screen.getByRole('button', { name })
      expect(button).toHaveClass('h-11', 'min-w-11')
      expect(button).not.toHaveClass('h-8')
      expect(button).not.toHaveClass('min-w-9')
    }
  })
})

describe('the links row fades on the side that has more (row 250)', () => {
  // The nav's laid out widths, which JSDOM never computes.
  const layout = { scrollWidth: 0, clientWidth: 0 }

  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      get(this: HTMLElement) {
        return this.tagName === 'NAV' ? layout.scrollWidth : 0
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get(this: HTMLElement) {
        return this.tagName === 'NAV' ? layout.clientWidth : 0
      },
    })
  })

  afterAll(() => {
    delete (HTMLElement.prototype as any).scrollWidth
    delete (HTMLElement.prototype as any).clientWidth
  })

  function mask(nav: HTMLElement): string {
    return (nav.style as any).maskImage ?? ''
  }

  function webkitMask(nav: HTMLElement): string {
    return (nav.style as any).WebkitMaskImage ?? (nav.style as any).webkitMaskImage ?? ''
  }

  function scrollTo(nav: HTMLElement, left: number) {
    Object.defineProperty(nav, 'scrollLeft', { configurable: true, value: left })
    fireEvent.scroll(nav)
  }

  const FADE_LEFT = 'transparent, black 2rem'
  const FADE_RIGHT = 'black calc(100% - 2rem), transparent'

  it('has no fade when the links fit', async () => {
    layout.scrollWidth = 300
    layout.clientWidth = 300
    await renderSignedIn('en')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(mask(nav)).toBe('')
    expect(nav.getAttribute('style') ?? '').not.toMatch(/mask/)
  })

  it.each<Language>(['en', 'el'])('in %s, fades the right side at the start, both sides midway, the left side at the end', async (language) => {
    layout.scrollWidth = 300
    layout.clientWidth = 124
    await renderSignedIn(language)
    const nav = screen.getByRole('navigation', { name: WORDS[language].nav })

    // At the start: more on the right only.
    expect(mask(nav)).toContain(FADE_RIGHT)
    expect(mask(nav)).not.toContain(FADE_LEFT)
    expect(webkitMask(nav)).toBe(mask(nav))

    // Midway: more on both sides.
    scrollTo(nav, 80)
    expect(mask(nav)).toContain(FADE_LEFT)
    expect(mask(nav)).toContain(FADE_RIGHT)

    // At the end (scrollLeft + clientWidth = scrollWidth): more on the left only.
    scrollTo(nav, 176)
    expect(mask(nav)).toContain(FADE_LEFT)
    expect(mask(nav)).not.toContain(FADE_RIGHT)

    // Back at the start: the left fade goes again.
    scrollTo(nav, 0)
    expect(mask(nav)).not.toContain(FADE_LEFT)
    expect(mask(nav)).toContain(FADE_RIGHT)
  })

  it('measures again when the window changes size (a phone turned sideways)', async () => {
    layout.scrollWidth = 300
    layout.clientWidth = 124
    await renderSignedIn('en')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(mask(nav)).toContain(FADE_RIGHT)

    layout.clientWidth = 300
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(mask(nav)).toBe('')
  })
})
