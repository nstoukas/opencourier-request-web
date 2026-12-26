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
import { noteServerDate, resetServerClock } from '../../../utils/serverClock'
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

describe('the harsh weather supplement strip (spec 0112, AC-7, AC-19, AC-21)', () => {
  // Pinned summer date in UTC+3 (Athens) so no test ever depends on today's date:
  // 2026-06-15T10:00:00.000Z is 13:00 in Athens; 14:00Z is 17:00 Athens on the same day.
  const NOW = '2026-06-15T10:00:00.000Z'
  const SAME_DAY_17_00 = '2026-06-15T14:00:00.000Z'
  const LATER_DAY_17_00 = '2026-06-18T14:00:00.000Z'

  const NEXT_STOP = { ...STOP, reason: 'STORM', message: 'Delivery stops today 18:00 to 22:00 (storm).' }

  // Helper to set dispatch-state including the spec 0112 weatherSupplement field without editing test-utils.
  const setDispatch = (value: Record<string, unknown>) => {
    server.dispatch = value as typeof server.dispatch
  }

  function makeSupplement(
    weather: string,
    endsAt: string | null,
    extra: Record<string, unknown> = {},
  ) {
    const isOther = weather === 'OTHER'
    const messageCode = isOther
      ? endsAt
        ? 'WEATHER_SUPPLEMENT_RESTAURANT_OTHER'
        : 'WEATHER_SUPPLEMENT_RESTAURANT_OTHER_OPEN'
      : endsAt
        ? 'WEATHER_SUPPLEMENT_RESTAURANT'
        : 'WEATHER_SUPPLEMENT_RESTAURANT_OPEN'
    return {
      weather,
      percent: 20,
      startsAt: NOW,
      endsAt,
      message: 'Harsh weather supplement is on (rain), until 17:00.',
      messageCode,
      messageParams: { weather, percent: 20, ...(endsAt ? { endsAt } : {}) },
      ...extra,
    }
  }

  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date(NOW))
    resetServerClock()
  })

  afterEach(() => {
    resetServerClock()
    jest.useRealTimers()
  })

  it.each([
    ['en', 'RAIN', SAME_DAY_17_00, 'Harsh weather supplement is on (rain), until 17:00.'],
    ['el', 'RAIN', SAME_DAY_17_00, 'Ισχύει προσαύξηση κακοκαιρίας (βροχή), έως 17:00.'],
    ['en', 'RAIN', null, 'Harsh weather supplement is on (rain).'],
    ['el', 'RAIN', null, 'Ισχύει προσαύξηση κακοκαιρίας (βροχή).'],
    ['en', 'OTHER', SAME_DAY_17_00, 'Harsh weather supplement is on, until 17:00.'],
    ['el', 'OTHER', SAME_DAY_17_00, 'Ισχύει προσαύξηση κακοκαιρίας, έως 17:00.'],
    ['en', 'OTHER', null, 'Harsh weather supplement is on.'],
    ['el', 'OTHER', null, 'Ισχύει προσαύξηση κακοκαιρίας.'],
  ] as const)(
    'words the strip verbatim in %s for %s (endsAt=%s), with no bracket for OTHER',
    async (language, weather, endsAt, expected) => {
      setDispatch({ current: null, next: null, weatherSupplement: makeSupplement(weather, endsAt) })
      await show(language)

      const strip = screen.getByTestId('strip-harsh-weather')
      expect(strip).toHaveClass('bg-info-soft')
      expect(within(strip).getByRole('status').textContent).toBe(expected)
      if (weather === 'OTHER') {
        expect(strip.textContent).not.toContain('(')
        expect(strip.textContent).not.toContain(')')
      }
      expect(screen.queryByRole('button')).not.toBeInTheDocument()
    },
  )

  it.each([
    ['RAIN', 'rain', 'βροχή'],
    ['WIND', 'wind', 'άνεμος'],
    ['COLD_SNOW', 'cold or snow', 'κρύο ή χιόνι'],
    ['HEAT', 'heat', 'ζέστη'],
  ] as const)('renders each weather word (%s) in both English and Greek', async (weather, enWord, elWord) => {
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement(weather, SAME_DAY_17_00) })

    const enView = await show('en')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      `Harsh weather supplement is on (${enWord}), until 17:00.`,
    )
    enView.unmount()

    await show('el')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      `Ισχύει προσαύξηση κακοκαιρίας (${elWord}), έως 17:00.`,
    )
  })

  it('shows the date when endsAt falls on a later Athens day, in both English and Greek', async () => {
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', LATER_DAY_17_00) })

    const enView = await show('en')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Harsh weather supplement is on (rain), until 17:00 on 18 June.',
    )
    enView.unmount()

    await show('el')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Ισχύει προσαύξηση κακοκαιρίας (βροχή), έως 17:00 στις 18 Ιουνίου.',
    )
  })

  it('shows tomorrow when endsAt crosses Athens midnight even on the same UTC date', async () => {
    // 20:30Z is 23:30 Athens (15 June); 22:00Z is 01:00 Athens (16 June, tomorrow in Athens).
    jest.setSystemTime(new Date('2026-06-15T20:30:00.000Z'))
    setDispatch({
      current: null,
      next: null,
      weatherSupplement: makeSupplement('WIND', '2026-06-15T22:00:00.000Z'),
    })

    const enView = await show('en')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Harsh weather supplement is on (wind), until 01:00 tomorrow.',
    )
    enView.unmount()

    await show('el')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Ισχύει προσαύξηση κακοκαιρίας (άνεμος), έως 01:00 αύριο.',
    )
  })

  it('falls back to the server English message for an unknown messageCode', async () => {
    setDispatch({
      current: null,
      next: null,
      weatherSupplement: {
        ...makeSupplement('RAIN', SAME_DAY_17_00),
        messageCode: 'WEATHER_SUPPLEMENT_FUTURE_CODE',
        message: 'Fallback weather notice from newer server.',
      },
    })
    await show('el')

    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Fallback weather notice from newer server.',
    )
  })

  it('shows alone when only the supplement is on, and asks GET /dispatch-state once', async () => {
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', SAME_DAY_17_00) })
    await show('en')

    expect(strips()).toEqual(['strip-harsh-weather'])
    expect(server.count('GET /dispatch-state')).toBe(1)
  })

  it('shows together with an active dispatch stop, keeping the stop strip as it was', async () => {
    setDispatch({ current: STOP, next: null, weatherSupplement: makeSupplement('RAIN', SAME_DAY_17_00) })
    await show('en')

    expect(strips()).toEqual(['strip-dispatch-stopped', 'strip-harsh-weather'])
    const stopStrip = screen.getByTestId('strip-dispatch-stopped')
    expect(stopStrip).toHaveClass('bg-destructive-soft')
    expect(within(stopStrip).getByRole('status')).toHaveTextContent('No delivery right now' + STOP.message)
    expect(screen.getByTestId('strip-harsh-weather')).toHaveTextContent(
      'Harsh weather supplement is on (rain), until 17:00.',
    )
  })

  it('shows together with a planned dispatch stop, keeping the planned stop strip as it was', async () => {
    setDispatch({ current: null, next: NEXT_STOP, weatherSupplement: makeSupplement('HEAT', SAME_DAY_17_00) })
    await show('en')

    expect(strips()).toEqual(['strip-dispatch-soon', 'strip-harsh-weather'])
    const soonStrip = screen.getByTestId('strip-dispatch-soon')
    expect(soonStrip).toHaveClass('bg-info-soft')
    expect(soonStrip).toHaveTextContent('Delivery stops soon' + NEXT_STOP.message)
    expect(screen.getByTestId('strip-harsh-weather')).toHaveTextContent(
      'Harsh weather supplement is on (heat), until 17:00.',
    )
  })

  it('shows nothing when weatherSupplement is null or omitted by an older server', async () => {
    setDispatch({ current: null, next: null, weatherSupplement: null })
    const nullView = await show('en')
    expect(strips()).toEqual([])
    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
    nullView.unmount()

    // Older server answer has no weatherSupplement property at all.
    setDispatch({ current: null, next: null })
    await show('en')
    expect(strips()).toEqual([])
    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
  })

  it('makes only one GET /dispatch-state call for both strips, on mount and on each poll', async () => {
    setDispatch({ current: STOP, next: null, weatherSupplement: makeSupplement('RAIN', SAME_DAY_17_00) })
    await show('en')

    expect(strips()).toEqual(['strip-dispatch-stopped', 'strip-harsh-weather'])
    expect(server.count('GET /dispatch-state')).toBe(1)

    // After one 60-second poll interval, total count is 2 (not 4).
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000)
    })
    expect(server.count('GET /dispatch-state')).toBe(2)
  })

  it('hides the strip by itself at the exact end time without a new server answer', async () => {
    // End 20 seconds after NOW — before both the 30-second profile poll and the 60-second dispatch-state poll.
    const endsIn20s = '2026-06-15T10:00:20.000Z'
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', endsIn20s) })
    await show('en')

    expect(screen.getByTestId('strip-harsh-weather')).toBeInTheDocument()
    expect(server.count('GET /dispatch-state')).toBe(1)
    expect(server.count('GET /partner/profile')).toBe(1)

    // One second before the end: still shown, still no second request.
    await act(async () => {
      jest.advanceTimersByTime(19_000)
    })
    expect(screen.getByTestId('strip-harsh-weather')).toBeInTheDocument()
    expect(server.count('GET /dispatch-state')).toBe(1)
    expect(server.count('GET /partner/profile')).toBe(1)

    // At the exact end time: gone on its own, with no new server answer of any kind.
    await act(async () => {
      jest.advanceTimersByTime(1_000)
    })
    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
    expect(server.count('GET /dispatch-state')).toBe(1)
    expect(server.count('GET /partner/profile')).toBe(1)
  })

  it.each([
    ['already passed', '2026-06-15T09:59:59.000Z'],
    ['exactly now (AC-3: at end time it is already off)', NOW],
  ])('never shows the strip when endsAt is %s', async (_label, endsAt) => {
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', endsAt) })
    await show('en')

    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
    expect(strips()).toEqual([])
  })

  it('AC-7: never renders an admin name or id even if the dispatch-state answer held one', async () => {
    setDispatch({
      current: null,
      next: null,
      weatherSupplement: makeSupplement('RAIN', SAME_DAY_17_00, {
        startedBy: 'Eleni Papadopoulou',
        startedByUserId: 'admin-cuid-42',
        endedBy: 'Kostas Georgiou',
        endedByUserId: 'admin-cuid-99',
        messageParams: {
          weather: 'RAIN',
          percent: 20,
          endsAt: SAME_DAY_17_00,
          startedBy: 'Eleni Papadopoulou',
          startedByUserId: 'admin-cuid-42',
        },
      }),
    })
    await show('en')

    expect(screen.getByTestId('strip-harsh-weather')).toHaveTextContent(
      'Harsh weather supplement is on (rain), until 17:00.',
    )
    expect(document.body).not.toHaveTextContent('Eleni Papadopoulou')
    expect(document.body).not.toHaveTextContent('admin-cuid-42')
    expect(document.body).not.toHaveTextContent('Kostas Georgiou')
    expect(document.body).not.toHaveTextContent('admin-cuid-99')
  })

  // The strip compares endsAt against the server's clock, not the computer's. noteServerDate adds 500 ms for the
  // whole-second Date header, so a 5-minute window on the server clock has 299,500 ms left from that moment.
  it('with the computer 10 minutes fast, still shows a strip ending in 5 minutes and drops it at the server end time', async () => {
    const serverNowIso = '2026-06-15T10:00:00.000Z'
    const browserFastIso = '2026-06-15T10:10:00.000Z'
    const endsIn5MinOnServer = '2026-06-15T10:05:00.000Z' // 13:05 Athens time

    jest.setSystemTime(new Date(browserFastIso))
    noteServerDate(new Date(serverNowIso).toUTCString(), Date.now(), Date.now())
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', endsIn5MinOnServer) })
    await show('en')

    // On the fast computer clock 10:05Z is already 5 minutes in the past, yet the strip must still show.
    expect(screen.getByTestId('strip-harsh-weather')).toHaveTextContent(
      'Harsh weather supplement is on (rain), until 13:05.',
    )

    // Half a second before the server's end time: still shown.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(299_000)
    })
    expect(screen.getByTestId('strip-harsh-weather')).toBeInTheDocument()
    const dispatchReadsBeforeEnd = server.count('GET /dispatch-state')

    // At the server's end time (500 ms later, before the 300 s poll): dropped on its own without a new server answer.
    await act(async () => {
      jest.advanceTimersByTime(500)
    })
    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
    expect(server.count('GET /dispatch-state')).toBe(dispatchReadsBeforeEnd)
  })

  it('with the computer 10 minutes slow, drops the strip at the server end time rather than 10 minutes late', async () => {
    const serverNowIso = '2026-06-15T10:00:00.000Z'
    const browserSlowIso = '2026-06-15T09:50:00.000Z'
    const endsIn5MinOnServer = '2026-06-15T10:05:00.000Z' // 13:05 Athens time

    jest.setSystemTime(new Date(browserSlowIso))
    noteServerDate(new Date(serverNowIso).toUTCString(), Date.now(), Date.now())
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', endsIn5MinOnServer) })
    await show('en')

    expect(screen.getByTestId('strip-harsh-weather')).toHaveTextContent(
      'Harsh weather supplement is on (rain), until 13:05.',
    )

    // Half a second before the server's end time: still shown.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(299_000)
    })
    expect(screen.getByTestId('strip-harsh-weather')).toBeInTheDocument()
    const dispatchReadsBeforeEnd = server.count('GET /dispatch-state')

    // At the server's end time (browser clock is still 09:54:59.5Z, over 10 minutes before endsAt): dropped on its own.
    await act(async () => {
      jest.advanceTimersByTime(500)
    })
    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
    expect(server.count('GET /dispatch-state')).toBe(dispatchReadsBeforeEnd)
  })

  it('with the computer 10 minutes slow, never shows a strip whose end time already passed on the server clock', async () => {
    const serverNowIso = '2026-06-15T10:00:00.000Z'
    const browserSlowIso = '2026-06-15T09:50:00.000Z'
    const ended2MinAgoOnServer = '2026-06-15T09:58:00.000Z' // still 8 minutes ahead on the slow computer clock

    jest.setSystemTime(new Date(browserSlowIso))
    noteServerDate(new Date(serverNowIso).toUTCString(), Date.now(), Date.now())
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', ended2MinAgoOnServer) })
    await show('en')

    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
    expect(strips()).toEqual([])
  })

  it('with the computer 10 minutes fast over Athens midnight, both the weather strip and dispatch stop strip say tomorrow in English and Greek', async () => {
    // Server is 23:55 Athens (15 June); computer is 00:05 Athens (16 June); endsAt is 01:00 Athens (16 June, tomorrow on server).
    const serverIso = '2026-06-15T20:55:00.000Z'
    const browserFastIso = '2026-06-15T21:05:00.000Z'
    const endsAt = '2026-06-15T22:00:00.000Z'

    jest.setSystemTime(new Date(browserFastIso))
    noteServerDate(new Date(serverIso).toUTCString(), Date.now(), Date.now())
    setDispatch({
      current: {
        ...STOP,
        endsAt,
        message: 'Delivery is stopped until 01:00 tomorrow (heat).',
        messageCode: 'DISPATCH_STOPPED_RESTAURANT',
        messageParams: { until: endsAt, reason: 'HEAT' },
      },
      next: null,
      weatherSupplement: makeSupplement('RAIN', endsAt),
    })

    const enView = await show('en')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Harsh weather supplement is on (rain), until 01:00 tomorrow.',
    )
    expect(within(screen.getByTestId('strip-dispatch-stopped')).getByRole('status')).toHaveTextContent(
      'Delivery is stopped until 01:00 tomorrow (heat).',
    )
    enView.unmount()

    await show('el')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Ισχύει προσαύξηση κακοκαιρίας (βροχή), έως 01:00 αύριο.',
    )
    expect(within(screen.getByTestId('strip-dispatch-stopped')).getByRole('status')).toHaveTextContent(
      'Οι διανομές έχουν σταματήσει έως τις 01:00 αύριο (καύσωνας).',
    )
  })

  it('with the computer 10 minutes slow over Athens midnight, neither the weather strip nor dispatch stop strip says tomorrow in English or Greek', async () => {
    // Mirror case: server is 00:05 Athens (16 June); computer is 23:55 Athens (15 June); endsAt is 01:00 today on the server.
    const serverIso = '2026-06-15T21:05:00.000Z'
    const browserSlowIso = '2026-06-15T20:55:00.000Z'
    const endsAt = '2026-06-15T22:00:00.000Z'

    jest.setSystemTime(new Date(browserSlowIso))
    noteServerDate(new Date(serverIso).toUTCString(), Date.now(), Date.now())
    setDispatch({
      current: {
        ...STOP,
        endsAt,
        message: 'Delivery is stopped until 01:00 (heat).',
        messageCode: 'DISPATCH_STOPPED_RESTAURANT',
        messageParams: { until: endsAt, reason: 'HEAT' },
      },
      next: null,
      weatherSupplement: makeSupplement('RAIN', endsAt),
    })

    const enView = await show('en')
    const enWeather = within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent
    const enStop = within(screen.getByTestId('strip-dispatch-stopped')).getByRole('status').textContent
    expect(enWeather).toBe('Harsh weather supplement is on (rain), until 01:00.')
    expect(enWeather).not.toContain('tomorrow')
    expect(enStop).toContain('Delivery is stopped until 01:00 (heat).')
    expect(enStop).not.toContain('tomorrow')
    enView.unmount()

    await show('el')
    const elWeather = within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent
    const elStop = within(screen.getByTestId('strip-dispatch-stopped')).getByRole('status').textContent
    expect(elWeather).toBe('Ισχύει προσαύξηση κακοκαιρίας (βροχή), έως 01:00.')
    expect(elWeather).not.toContain('αύριο')
    expect(elStop).toContain('Οι διανομές έχουν σταματήσει έως τις 01:00 (καύσωνας).')
    expect(elStop).not.toContain('αύριο')
  })

  it('a later poll that moves the end time later keeps the strip past the old end and drops it at the new end', async () => {
    // Old end is 80 s from NOW (13:01 Athens); new end is 160 s from NOW (13:02 Athens, between the 120 s and 180 s polls).
    const oldEnd = '2026-06-15T10:01:20.000Z'
    const newEnd = '2026-06-15T10:02:40.000Z'

    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', oldEnd) })
    await show('en')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Harsh weather supplement is on (rain), until 13:01.',
    )

    // Before the 60 s poll, the admin extends the end time.
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', newEnd) })
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000)
    })
    expect(server.count('GET /dispatch-state')).toBe(2)
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Harsh weather supplement is on (rain), until 13:02.',
    )

    // Past the old end time (t = 85 s > 80 s): the strip stays on screen.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(25_000)
    })
    expect(screen.getByTestId('strip-harsh-weather')).toHaveTextContent(
      'Harsh weather supplement is on (rain), until 13:02.',
    )

    // One second before the new end time (t = 159 s): still shown.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(74_000)
    })
    expect(screen.getByTestId('strip-harsh-weather')).toBeInTheDocument()
    const dispatchReadsBeforeEnd = server.count('GET /dispatch-state')

    // At the exact new end time (t = 160 s): dropped on its own without waiting for another poll.
    await act(async () => {
      jest.advanceTimersByTime(1_000)
    })
    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
    expect(server.count('GET /dispatch-state')).toBe(dispatchReadsBeforeEnd)
  })

  it('a later poll that moves the end time earlier drops the strip at the new earlier end without another poll', async () => {
    const initialEnd = '2026-06-15T10:05:00.000Z' // 13:05 Athens
    const earlierEnd = '2026-06-15T10:01:20.000Z' // 13:01 Athens (80 s from NOW)

    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', initialEnd) })
    await show('en')
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Harsh weather supplement is on (rain), until 13:05.',
    )

    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', earlierEnd) })
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000)
    })
    expect(within(screen.getByTestId('strip-harsh-weather')).getByRole('status').textContent).toBe(
      'Harsh weather supplement is on (rain), until 13:01.',
    )
    const dispatchReadsBeforeEnd = server.count('GET /dispatch-state')

    // 20 s later (t = 80 s, before the 120 s poll): drops at the shortened end time.
    await act(async () => {
      jest.advanceTimersByTime(20_000)
    })
    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
    expect(server.count('GET /dispatch-state')).toBe(dispatchReadsBeforeEnd)
  })

  it('a later poll with weatherSupplement null takes the strip away at once while keeping an active dispatch stop', async () => {
    setDispatch({ current: STOP, next: null, weatherSupplement: makeSupplement('RAIN', SAME_DAY_17_00) })
    await show('en')
    expect(strips()).toEqual(['strip-dispatch-stopped', 'strip-harsh-weather'])

    // Admin switches the supplement off early while the dispatch stop remains active.
    setDispatch({ current: STOP, next: null, weatherSupplement: null })
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000)
    })

    expect(server.count('GET /dispatch-state')).toBe(2)
    expect(screen.queryByTestId('strip-harsh-weather')).not.toBeInTheDocument()
    expect(strips()).toEqual(['strip-dispatch-stopped'])
  })

  it('keeps the strip on screen when a later dispatch-state poll fails', async () => {
    setDispatch({ current: null, next: null, weatherSupplement: makeSupplement('RAIN', SAME_DAY_17_00) })
    await show('en')
    expect(screen.getByTestId('strip-harsh-weather')).toBeInTheDocument()

    server.answers['GET /dispatch-state'] = () => {
      throw new TypeError('Failed to fetch')
    }
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000)
    })

    expect(server.count('GET /dispatch-state')).toBe(2)
    expect(screen.getByTestId('strip-harsh-weather')).toHaveTextContent(
      'Harsh weather supplement is on (rain), until 17:00.',
    )
  })
})
