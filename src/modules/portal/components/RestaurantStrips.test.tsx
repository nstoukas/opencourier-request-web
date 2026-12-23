// Spec 0095 (AC-4 to AC-6): the strips under the header. They took over from AvailabilityStrip (spec 0029, AC-8) and
// DispatchBanner (spec 0014, AC-6; rows 124 and 263). The portal's real read and fetch code runs; only `fetch` is faked.
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { RestaurantStrips } from './RestaurantStrips'
import { PortalProfileProvider } from '../portalProfile'
import { createI18n } from '../../../i18n/createI18n'
import type { Language } from '../../../i18n/language'
import {
  DISABLED,
  OPEN,
  PAUSED,
  STOP,
  deferred,
  fakePartnerBackend,
  ok,
  refused,
} from '../../../test-utils/fakePartnerBackend'

let server: ReturnType<typeof fakePartnerBackend>
const originalFetch = global.fetch

beforeEach(() => {
  server = fakePartnerBackend()
})

afterAll(() => {
  global.fetch = originalFetch
})

// The page as the frame draws it: the strips, then <main> with the heading that takes the focus.
async function show(language: Language = 'en') {
  const i18n = createI18n(language)
  const view = render(
    <I18nextProvider i18n={i18n}>
      <PortalProfileProvider>
        <RestaurantStrips />
        <main id="main" tabIndex={-1}>
          <h1 tabIndex={-1}>Page</h1>
          <input aria-label="Another field" />
        </main>
      </PortalProfileProvider>
    </I18nextProvider>,
  )
  await act(async () => {})
  return { ...view, i18n }
}

const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
}

// The strips on show, in page order.
const strips = () => screen.queryAllByTestId(/^strip-/).map((el) => el.getAttribute('data-testid'))

describe('which strips show (AC-4, AC-5)', () => {
  it('shows none, and no button, when the restaurant takes orders and dispatch runs', async () => {
    await show()
    expect(strips()).toEqual([])
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows none before the first answers', async () => {
    server.set(PAUSED)
    server.answers['GET /partner/profile'] = () => new Promise<Response>(() => {})
    server.answers['GET /dispatch-state'] = () => new Promise<Response>(() => {})
    await show()
    expect(strips()).toEqual([])
  })

  it('shows paused, stopped and busy at once, in the table’s order, each a status of its own', async () => {
    server.set({ ...PAUSED, busyExtraMinutes: 15 })
    server.dispatch = { current: STOP, next: null }
    await show()

    expect(strips()).toEqual(['strip-paused', 'strip-dispatch-stopped', 'strip-busy'])
    const [paused, stopped, busy] = screen.getAllByRole('status')
    expect(paused).toHaveTextContent('Ordering is paused')
    expect(paused).toHaveTextContent('Ordering is paused until 21:30.')
    expect(stopped).toHaveTextContent('No delivery right now')
    expect(stopped).toHaveTextContent('Delivery is stopped until 17:00 (heat).')
    expect(busy).toHaveTextContent('Busy mode: +15 min on new orders')
    // Each on its own ground.
    expect(screen.getByTestId('strip-paused')).toHaveClass('bg-warning')
    expect(screen.getByTestId('strip-dispatch-stopped')).toHaveClass('bg-destructive-soft')
    expect(screen.getByTestId('strip-busy')).toHaveClass('bg-info-soft')
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Resume', 'End busy mode'])
  })

  it('disabled: the co-op’s reason stays readable beside a stop, with no button, no paused and no busy strip', async () => {
    server.set({ ...DISABLED, pausedUntil: PAUSED.pausedUntil, busyExtraMinutes: 10 })
    server.dispatch = { current: STOP, next: null }
    await show()

    expect(strips()).toEqual(['strip-disabled', 'strip-dispatch-stopped'])
    const disabled = screen.getByTestId('strip-disabled')
    expect(disabled).toHaveClass('bg-destructive-soft')
    expect(disabled).toHaveTextContent('This restaurant is disabled')
    expect(disabled).toHaveTextContent('The co-op has disabled this restaurant: Audit')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows the title alone when the server sent no sentence', async () => {
    server.set({ ...PAUSED, notAcceptingReason: null })
    await show()
    expect(screen.getByRole('status').textContent).toBe('Ordering is paused')
  })

  it.each([
    ['el', 'Οι παραγγελίες είναι σε παύση', 'Οι παραγγελίες έχουν παυθεί έως τις 21:30.'],
    ['en', 'Ordering is paused', 'Ordering is paused until 21:30.'],
  ] as const)('words the coded pause sentence in %s (row 124)', async (language, title, line) => {
    server.set({
      ...PAUSED,
      pausedUntil: '2099-11-23T19:30:00.000Z',
      notAcceptingCode: 'PARTNER_PAUSED',
      notAcceptingParams: { until: '2099-11-23T19:30:00.000Z' },
    })
    await show(language)
    expect(screen.getByRole('status')).toHaveTextContent(title)
    expect(screen.getByRole('status')).toHaveTextContent(line)
  })

  it('falls back to the server’s English for a code it does not know (row 124)', async () => {
    server.set({ ...PAUSED, notAcceptingReason: 'A newer refusal.', notAcceptingCode: 'NEW_ONE', notAcceptingParams: {} })
    await show('el')
    expect(screen.getByRole('status')).toHaveTextContent('A newer refusal.')
  })
})

describe('a strip’s own button (AC-6)', () => {
  it('Resume sends one request, takes only its own strip, and moves the focus to the heading', async () => {
    server.set(PAUSED)
    server.dispatch = { current: STOP, next: null }
    await show()

    screen.getByRole('button', { name: 'Resume' }).focus()
    await press('Resume')

    expect(server.count('DELETE /partner/availability/pause')).toBe(1)
    expect(strips()).toEqual(['strip-dispatch-stopped'])
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('End busy mode ends busy mode and moves the focus to the heading', async () => {
    server.set({ ...OPEN, busyExtraMinutes: 20 })
    await show()

    screen.getByRole('button', { name: 'End busy mode' }).focus()
    await press('End busy mode')

    expect(server.count('DELETE /partner/availability/busy')).toBe(1)
    expect(strips()).toEqual([])
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it.each([
    ['Resume', 'DELETE /partner/availability/pause', PAUSED],
    ['End busy mode', 'DELETE /partner/availability/busy', { ...OPEN, busyExtraMinutes: 5 }],
  ])('%s leaves the focus in the field the user moved to while it was sending', async (name, key, state) => {
    server.set(state)
    const answer = deferred<Response>()
    server.answers[key] = () => answer.promise
    await show()

    screen.getByRole('button', { name }).focus()
    await press(name)
    const field = screen.getByRole('textbox', { name: 'Another field' })
    act(() => field.focus())
    server.set(OPEN)
    await act(async () => answer.resolve(ok(OPEN)))

    expect(strips()).toEqual([])
    expect(field).toHaveFocus()
  })

  it('forgets a failed Resume with its pause: the next pause comes without the old alert', async () => {
    jest.useFakeTimers()
    try {
      server.set(PAUSED)
      server.answers['DELETE /partner/availability/pause'] = () => refused(409, 'The co-op says not now.')
      await show()
      await press('Resume')
      expect(screen.getByRole('alert')).toHaveTextContent('The co-op says not now.')

      const poll = async () => {
        await act(async () => {
          await jest.advanceTimersByTimeAsync(30_000)
        })
      }
      server.set(OPEN)
      await poll()
      expect(strips()).toEqual([])

      server.set(PAUSED)
      await poll()
      expect(strips()).toEqual(['strip-paused'])
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    } finally {
      jest.useRealTimers()
    }
  })

  it('is off while its request runs, so a second press sends nothing', async () => {
    server.set(PAUSED)
    const answer = deferred<Response>()
    server.answers['DELETE /partner/availability/pause'] = () => answer.promise
    await show()

    await press('Resume')
    expect(screen.getByRole('button', { name: 'Resume' })).toBeDisabled()
    await press('Resume')
    expect(server.count('DELETE /partner/availability/pause')).toBe(1)

    await act(async () => answer.resolve(refused(409, 'No.')))
    expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled()
  })

  it.each([
    ['Resume', 'DELETE /partner/availability/pause', PAUSED],
    ['End busy mode', 'DELETE /partner/availability/busy', { ...OPEN, busyExtraMinutes: 5 }],
  ])('a refused %s says the server’s words beside the strip, and the button works again', async (name, key, state) => {
    server.set(state)
    server.answers[key] = () => refused(409, 'The co-op says not now.')
    await show()

    await press(name)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('The co-op says not now.')
    // Beside the status, not inside it, or it would be read out twice.
    expect(screen.getByRole('status')).not.toContainElement(alert)
    expect(strips()).toHaveLength(1)
    const button = screen.getByRole('button', { name })
    expect(button).toBeEnabled()

    delete server.answers[key]
    await press(name)
    expect(server.count(key)).toBe(2)
    expect(strips()).toEqual([])
  })

  it('says our own words when the server has none, and they follow a switch of language', async () => {
    server.set(PAUSED)
    server.answers['DELETE /partner/availability/pause'] = () => {
      throw new TypeError('Failed to fetch')
    }
    const { i18n } = await show()

    await press('Resume')
    const english = screen.getByRole('alert').textContent
    expect(english).toBeTruthy()

    await act(async () => {
      await i18n.changeLanguage('el')
    })
    const greek = screen.getByRole('alert').textContent
    expect(greek).toMatch(/[α-ω]/)
    expect(greek).not.toBe(english)
  })

  it('words a coded refusal in the reader’s language (row 124)', async () => {
    server.set(PAUSED)
    server.answers['DELETE /partner/availability/pause'] = () =>
      refused(400, 'Ordering is paused until 21:30.', {
        code: 'PARTNER_PAUSED',
        params: { until: '2026-11-23T19:30:00.000Z' },
      })
    await show('el')

    await press('Συνέχιση')

    expect(screen.getByRole('alert')).toHaveTextContent('Οι παραγγελίες έχουν παυθεί έως τις 21:30.')
  })
})

describe('the dispatch strips (spec 0014, AC-6; spec 0095, AC-4)', () => {
  const NEXT = { ...STOP, reason: 'STORM', message: 'Delivery stops today 18:00 to 22:00 (storm).' }

  it('a stop that is on is red, with its title and sentence and no button', async () => {
    server.dispatch = { current: STOP, next: null }
    await show()
    const strip = screen.getByTestId('strip-dispatch-stopped')
    expect(strip).toHaveClass('bg-destructive-soft')
    expect(within(strip).getByRole('status')).toHaveTextContent('No delivery right now' + STOP.message)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('a stop that only starts soon is blue', async () => {
    server.dispatch = { current: null, next: NEXT }
    await show()
    const strip = screen.getByTestId('strip-dispatch-soon')
    expect(strip).toHaveClass('bg-info-soft')
    expect(strip).toHaveTextContent('Delivery stops soon' + NEXT.message)
  })

  it('a stop that is on hides the one that comes next', async () => {
    server.dispatch = { current: STOP, next: NEXT }
    await show()
    expect(strips()).toEqual(['strip-dispatch-stopped'])
    expect(screen.queryByText('Delivery stops soon')).not.toBeInTheDocument()
    expect(screen.queryByText(NEXT.message)).not.toBeInTheDocument()
  })

  it.each([
    ['el', 'Δεν γίνονται διανομές αυτή τη στιγμή', /Οι διανομές έχουν σταματήσει.*21:30.*\(καύσωνας\)\./],
    ['en', 'No delivery right now', /Delivery is stopped.*21:30.*\(heat\)\./],
  ] as const)('words the coded stop sentence in %s (row 124)', async (language, title, line) => {
    server.dispatch = {
      current: {
        ...STOP,
        message: 'Delivery is stopped until 21:30 (heat).',
        messageCode: 'DISPATCH_STOPPED_RESTAURANT',
        messageParams: { until: '2026-11-23T19:30:00.000Z', reason: 'HEAT' },
      },
      next: null,
    }
    await show(language)
    expect(screen.getByText(title)).toBeInTheDocument()
    expect(screen.getByText(line)).toBeInTheDocument()
  })

  it('falls back to the server’s English for a stop code it does not know (row 124)', async () => {
    server.dispatch = { current: { ...STOP, messageCode: 'UNKNOWN_STOP_999', messageParams: {} }, next: null }
    await show('el')
    expect(screen.getByText(STOP.message)).toBeInTheDocument()
  })

  // Row 263: the admin's written reason follows the stop sentence, untranslated.
  const WORDS = 'Road closed at the port'
  const written = {
    reason: 'OTHER',
    reasonText: WORDS,
    startsAt: '2026-12-13T10:00:00.000Z',
    endsAt: null,
    message: `Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`,
    messageCode: 'DISPATCH_STOPPED_RESTAURANT_OPEN',
    messageParams: { reason: 'OTHER', reasonText: WORDS },
  }

  it.each([
    ['en', `Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`],
    ['el', `Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (άλλοι λόγοι): ${WORDS}`],
  ] as const)('shows the written reason after the %s stop sentence (row 263)', async (language, sentence) => {
    server.dispatch = { current: written, next: null }
    await show(language)
    expect(screen.getByText(sentence)).toBeInTheDocument()
    expect(server.count('GET /dispatch-state')).toBe(1)
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/partner-proxy/dispatch-state',
      expect.objectContaining({ credentials: 'same-origin' }),
    )
  })

  it.each([
    ['en', 'Delivery stops soon', new RegExp(`until dispatch restarts \\(storm\\): ${WORDS}$`)],
    ['el', 'Οι διανομές σταματούν σύντομα', new RegExp(`\\(καταιγίδα\\): ${WORDS}$`)],
  ] as const)('shows the written reason on a stop that starts soon, in %s (row 263)', async (language, title, line) => {
    server.dispatch = {
      current: null,
      next: {
        ...written,
        reason: 'STORM',
        startsAt: '2030-01-15T10:00:00.000Z',
        message: `Delivery stops on 15 January from 12:00 until dispatch restarts (storm): ${WORDS}`,
        messageCode: 'DISPATCH_STOPS_RESTAURANT_OPEN',
        messageParams: { reason: 'STORM', startsAt: '2030-01-15T10:00:00.000Z', reasonText: WORDS },
      },
    }
    await show(language)
    expect(screen.getByText(title)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(line)
  })

  it('shows the stop sentence alone when there is no written reason (row 263)', async () => {
    server.dispatch = {
      current: { ...written, reason: 'HEAT', reasonText: null, messageParams: { reason: 'HEAT' } },
      next: null,
    }
    await show('el')
    expect(screen.getByText('Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (καύσωνας).')).toBeInTheDocument()
    expect(screen.getByRole('status')).not.toHaveTextContent(':')
  })
})
