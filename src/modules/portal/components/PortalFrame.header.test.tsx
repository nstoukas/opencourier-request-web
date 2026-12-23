import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { PortalFrame } from './PortalFrame'
import ManualRequestPage from '../../../pages/manual-request'
import { createI18n } from '../../../i18n/createI18n'
import { LANGUAGE_COOKIE, type Language } from '../../../i18n/language'
import { usePartnerSession } from '../../../hooks/usePartnerSession'
import * as api from '../../../api/manualRequestApi'
import {
  DISABLED,
  PAUSED,
  deferred,
  fakePartnerBackend,
  makeProfile,
  ok,
  refused,
} from '../../../test-utils/fakePartnerBackend'

// Spec 0095 (AC-1 to AC-3, AC-7; row 250): the header, and the frame's one read of the restaurant's profile, on the
// portal's real read code. Only `fetch`, the session and the chat are faked. JSDOM lays nothing out, so sizes are
// pinned by class; the real proof stays the browser measurement.

const mockRouter = { pathname: '/manual-request', push: jest.fn(), replace: jest.fn() }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))
jest.mock('next/head', () => ({ __esModule: true, default: () => null }))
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
jest.mock('../../privacy/PrivacyNoticeOnce', () => ({ PrivacyNoticeOnce: () => null }))
jest.mock('../../../api/manualRequestApi', () => ({
  ...jest.requireActual('../../../api/manualRequestApi'),
  logoutPartner: jest.fn(),
}))

let server: ReturnType<typeof fakePartnerBackend>
const originalFetch = global.fetch

beforeEach(() => {
  jest.useFakeTimers()
  jest.clearAllMocks()
  mockRouter.pathname = '/manual-request'
  server = fakePartnerBackend()
  ;(usePartnerSession as jest.Mock).mockReturnValue({
    isSignedIn: true,
    email: 'restaurant@volos.test',
    isLoading: false,
    checkFailed: false,
    sessionEnded: false,
    refresh: jest.fn(),
    recheck: jest.fn(),
    signedIn: jest.fn(),
    signedOut: jest.fn(),
  })
})

afterEach(() => {
  jest.useRealTimers()
  document.cookie = `${LANGUAGE_COOKIE}=; max-age=0; path=/`
})

afterAll(() => {
  global.fetch = originalFetch
})

const advance = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

async function renderSignedIn(language: Language = 'en', page: React.ReactNode = <div>page</div>) {
  const i18n = createI18n(language)
  const view = render(
    <I18nextProvider i18n={i18n}>
      <PortalFrame>{page}</PortalFrame>
    </I18nextProvider>,
  )
  await advance(10)
  return { ...view, i18n }
}

const WORDS = {
  en: { nav: 'Main', links: ['New order', 'My Orders', 'Customers'], chat: 'Message Dispatch', signOut: 'Sign Out', other: 'Ελληνικά', otherCode: 'el' },
  el: {
    nav: 'Κύριο μενού',
    links: ['Νέα παραγγελία', 'Οι παραγγελίες μου', 'Πελάτες'],
    chat: 'Μήνυμα στον συντονισμό',
    signOut: 'Αποσύνδεση',
    other: 'English',
    otherCode: 'en',
  },
} as const

describe.each<Language>(['en', 'el'])('the header in %s (spec 0095, AC-1 to AC-3)', (language) => {
  const words = WORDS[language]

  it('names the restaurant in one link to the order form, with the whole name as its title', async () => {
    const name = 'Ταβέρνα με πολύ μεγάλο όνομα στην παραλία του Βόλου'
    server.profile = makeProfile({ name })
    await renderSignedIn(language)

    const link = within(screen.getByRole('banner')).getByRole('link', { name })
    expect(link).toHaveAttribute('href', '/manual-request')
    expect(link).toHaveAttribute('title', name)
    // One line, ending in "…" when it does not fit.
    expect(within(link).getByText(name)).toHaveClass('truncate')
    expect(screen.queryByText('OpenCourier')).not.toBeInTheDocument()
  })

  it('has the three pages, at least 48 px high, the current one marked', async () => {
    mockRouter.pathname = '/manual-request/deliveries'
    await renderSignedIn(language)

    const links = within(screen.getByRole('navigation', { name: words.nav })).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(words.links)
    for (const link of links) expect(link).toHaveClass('min-h-12')
    expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([null, 'page', null])
    expect(links[1]).toHaveClass('underline', 'font-semibold', 'text-foreground')
    expect(links[0]).toHaveClass('text-muted-foreground')
    expect(links[0]).not.toHaveClass('underline')
  })

  it('has three 48 px icon buttons, each named, with the name as its tooltip', async () => {
    await renderSignedIn(language)
    const chat = screen.getByRole('button', { name: words.chat })
    const other = screen.getByRole('button', { name: words.other })
    const signOut = screen.getByRole('button', { name: words.signOut })

    for (const button of [chat, other, signOut]) {
      expect(button).toHaveClass('size-12', 'shrink-0')
      expect(button).toHaveTextContent('')
    }
    expect(chat).toHaveAttribute('title', words.chat)
    expect(other).toHaveAttribute('title', words.other)
    expect(other).toHaveAttribute('lang', words.otherCode)
    expect(signOut).toHaveAttribute('title', `${words.signOut} · restaurant@volos.test`)
    // No two letter switch in the header.
    expect(screen.queryByRole('button', { name: words === WORDS.en ? 'English' : 'Ελληνικά' })).not.toBeInTheDocument()
  })

  it('one press goes to the other language, and saves it in the cookie and on the account', async () => {
    const { i18n } = await renderSignedIn(language)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: words.other }))
    })
    await advance(10)

    expect(i18n.language).toBe(words.otherCode)
    expect(document.cookie).toContain(`${LANGUAGE_COOKIE}=${words.otherCode}`)
    expect(server.sent('PUT /auth/language')).toEqual([{ language: words.otherCode }])
    // The button now offers the way back.
    expect(screen.getByRole('button', { name: WORDS[words.otherCode].other })).toBeInTheDocument()
  })
})

describe('quick presses of the language button (AC-3)', () => {
  it('are saved one after the other, so the last one wins', async () => {
    const first = deferred<Response>()
    const answers = [() => first.promise, () => ok({ language: 'en' })]
    server.answers['PUT /auth/language'] = () => answers.shift()!()
    await renderSignedIn('en')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ελληνικά' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'English' }))
    })
    await advance(10)
    // The second save waits for the first.
    expect(server.sent('PUT /auth/language')).toEqual([{ language: 'el' }])

    await act(async () => first.resolve(ok({ language: 'el' })))
    await advance(10)
    expect(server.sent('PUT /auth/language')).toEqual([{ language: 'el' }, { language: 'en' }])
  })

  it('a save that failed does not hold back the next one', async () => {
    const answers = [() => refused(500, 'Boom'), () => ok({ language: 'en' })]
    server.answers['PUT /auth/language'] = () => answers.shift()!()
    await renderSignedIn('en')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ελληνικά' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'English' }))
    })
    await advance(10)

    expect(server.sent('PUT /auth/language')).toEqual([{ language: 'el' }, { language: 'en' }])
  })
})

describe('the strips in the frame (AC-4)', () => {
  it('stand between the header and the page on every signed in page', async () => {
    mockRouter.pathname = '/manual-request/customers'
    server.set(PAUSED)
    await renderSignedIn('en')

    const strip = screen.getByTestId('strip-paused')
    expect(screen.getByRole('banner').compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('main')).not.toContainElement(strip)
    expect(strip.compareDocumentPosition(screen.getByRole('main')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('a failed sign out is still said right under the header, above them', async () => {
    server.set(DISABLED)
    ;(api.logoutPartner as jest.Mock).mockRejectedValue(new Error('down'))
    await renderSignedIn('en')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }))
    })

    const alert = screen.getByRole('alert')
    expect(screen.getByRole('banner').nextElementSibling).toBe(alert)
    expect(alert.compareDocumentPosition(screen.getByTestId('strip-disabled')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('one read of the profile (AC-7) and the order’s own (Decision)', () => {
  it('a page without the form reads the profile once, then every 30 seconds', async () => {
    mockRouter.pathname = '/manual-request/customers'
    await renderSignedIn('en')
    expect(server.count('GET /partner/profile')).toBe(1)
    await advance(30_000)
    expect(server.count('GET /partner/profile')).toBe(2)
  })

  it('New order adds the form’s single read and nothing else', async () => {
    await renderSignedIn('en', <ManualRequestPage />)
    expect(server.count('GET /partner/profile')).toBe(2)
    await advance(30_000)
    expect(server.count('GET /partner/profile')).toBe(3)
    await advance(30_000)
    expect(server.count('GET /partner/profile')).toBe(4)
  })

  it('a poll that brings a new address and name changes neither the From line nor the order being typed', async () => {
    await renderSignedIn('en', <ManualRequestPage />)
    const from = 'From: Volos Test Kitchen, Ermou 120, Volos, 38221, GR'
    expect(screen.getByTestId('pickup-readonly')).toHaveTextContent(from)
    fireEvent.change(screen.getByLabelText(/^Customer name/), { target: { value: 'Maria' } })

    server.profile = makeProfile({
      name: 'Moved Kitchen',
      pickupAddress: { ...server.profile.pickupAddress!, formattedAddress: 'Iasonos 1, Volos', latitude: 39.35 },
    })
    await advance(30_000)

    // The header follows the poll; the form does not.
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Moved Kitchen' })).toBeInTheDocument()
    expect(screen.getByTestId('pickup-readonly')).toHaveTextContent(from)
    expect(screen.getByLabelText(/^Customer name/)).toHaveValue('Maria')
  })
})
