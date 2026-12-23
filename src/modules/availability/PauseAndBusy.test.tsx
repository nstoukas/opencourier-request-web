// Spec 0095 (AC-9, AC-10; spec 0029, AC-8): Pause and Busy beside the heading, each behind a dialog. The portal's real
// read and fetch code runs; only `fetch` is faked.
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { PauseAndBusy } from './PauseAndBusy'
import { ChoiceDialog } from './ChoiceDialog'
import { RestaurantStrips } from '../portal/components/RestaurantStrips'
import { PortalProfileProvider } from '../portal/portalProfile'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { DISABLED, OPEN, PAUSED, deferred, fakePartnerBackend, refused } from '../../test-utils/fakePartnerBackend'

let server: ReturnType<typeof fakePartnerBackend>
const originalFetch = global.fetch

beforeEach(() => {
  jest.useFakeTimers()
  server = fakePartnerBackend()
})

afterEach(() => {
  jest.useRealTimers()
})

afterAll(() => {
  global.fetch = originalFetch
})

// Lets answers and the dialog's own timers (where the focus goes when it closes) run.
const settle = async () => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(10)
  })
}

async function show(language: Language = 'en') {
  render(
    <I18nextProvider i18n={createI18n(language)}>
      <PortalProfileProvider>
        <RestaurantStrips />
        <main id="main" tabIndex={-1}>
          <h1 tabIndex={-1}>Page</h1>
          <PauseAndBusy />
        </main>
      </PortalProfileProvider>
    </I18nextProvider>,
  )
  await settle()
}

const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
  await settle()
}

const poll = async () => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(30_000)
  })
}

const button = (name: string) => screen.queryByRole('button', { name })
const dialog = () => screen.queryByRole('dialog')
const pills = () => within(screen.getByRole('dialog')).getAllByRole('radio')

describe('which buttons show (AC-9)', () => {
  it.each([
    ['open', OPEN, true, true],
    ['paused', PAUSED, false, true],
    ['busy', { ...OPEN, busyExtraMinutes: 10 }, true, false],
    ['disabled', DISABLED, false, false],
  ])('when %s', async (_name, state, pause, busy) => {
    server.set(state)
    await show()
    expect(button('Pause') !== null).toBe(pause)
    expect(button('Busy') !== null).toBe(busy)
  })

  it('shows neither before the state is known', async () => {
    server.answers['GET /partner/profile'] = () => new Promise<Response>(() => {})
    await show()
    expect(button('Pause')).not.toBeInTheDocument()
    expect(button('Busy')).not.toBeInTheDocument()
  })
})

describe('the dialogs (AC-10)', () => {
  it.each([
    ['Pause', 'Pause orders', 'Orders already sent go on.', 'For how long', ['15 min', '30 min', '1 h', '2 h'], 'Pause'],
    [
      'Busy',
      'Busy mode',
      'Adds minutes to the ready time of every new order.',
      'Extra minutes',
      ['+5 min', '+10 min', '+15 min', '+20 min', '+30 min'],
      'Start busy mode',
    ],
  ])('%s asks how long, with the first length chosen', async (open, title, sentence, label, lengths, action) => {
    await show()
    await press(open)

    const box = screen.getByRole('dialog', { name: title })
    expect(box).toHaveAccessibleDescription(sentence)
    const group = within(box).getByRole('radiogroup', { name: label })
    expect(within(group).getAllByRole('radio').map((pill) => pill.textContent)).toEqual(lengths)
    expect(pills()[0]).toBeChecked()
    expect(within(box).getByRole('button', { name: action })).toBeEnabled()
    expect(within(box).getByRole('button', { name: 'Cancel' })).toBeEnabled()
    // Opening sends nothing.
    expect(server.calls.filter((call) => !call.key.startsWith('GET'))).toEqual([])
  })

  it.each([
    ['15 min', 15],
    ['30 min', 30],
    ['1 h', 60],
    ['2 h', 120],
  ])('Pause for %s sends %d minutes, closes, shows the strip and takes the button away', async (label, minutes) => {
    await show()
    await press('Pause')
    fireEvent.click(screen.getByRole('radio', { name: label }))
    await press('Pause')

    expect(server.sent('POST /partner/availability/pause')).toEqual([{ minutes }])
    expect(dialog()).not.toBeInTheDocument()
    expect(screen.getByTestId('strip-paused')).toBeInTheDocument()
    expect(button('Pause')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it.each([5, 10, 15, 20, 30])('Busy mode +%d min sends that many extra minutes', async (extraMinutes) => {
    await show()
    await press('Busy')
    fireEvent.click(screen.getByRole('radio', { name: `+${extraMinutes} min` }))
    await press('Start busy mode')

    expect(server.sent('POST /partner/availability/busy')).toEqual([{ extraMinutes }])
    expect(screen.getByTestId('strip-busy')).toHaveTextContent(`+${extraMinutes} min`)
    expect(button('Busy')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('sends once however often it is pressed, and cannot be closed while it sends', async () => {
    const answer = deferred<Response>()
    server.answers['POST /partner/availability/pause'] = () => answer.promise
    await show()
    await press('Pause')
    fireEvent.click(screen.getByRole('radio', { name: '1 h' }))

    const box = screen.getByRole('dialog')
    const action = within(box).getByRole('button', { name: 'Pause' })
    fireEvent.click(action)
    fireEvent.click(action)
    fireEvent.click(action)

    expect(server.sent('POST /partner/availability/pause')).toEqual([{ minutes: 60 }])
    expect(action).toBeDisabled()
    expect(within(box).getByRole('button', { name: 'Cancel' })).toBeDisabled()
    for (const pill of pills()) expect(pill).toBeDisabled()
    fireEvent.keyDown(box, { key: 'Escape' })
    fireEvent.click(within(box).getByRole('button', { name: /close/i }))
    await settle()
    expect(dialog()).toBeInTheDocument()

    await act(async () => answer.resolve(refused(409, 'No.')))
  })

  it('a refusal keeps the dialog open with the server’s words, and a second try can succeed', async () => {
    server.answers['POST /partner/availability/busy'] = () => refused(409, 'The co-op says not now.')
    await show()
    await press('Busy')
    fireEvent.click(screen.getByRole('radio', { name: '+20 min' }))
    await press('Start busy mode')

    const box = screen.getByRole('dialog')
    expect(within(box).getByRole('alert')).toHaveTextContent('The co-op says not now.')
    expect(screen.getByRole('radio', { name: '+20 min' })).toBeChecked()
    expect(within(box).getByRole('button', { name: 'Start busy mode' })).toBeEnabled()

    delete server.answers['POST /partner/availability/busy']
    await press('Start busy mode')
    expect(dialog()).not.toBeInTheDocument()
    expect(server.sent('POST /partner/availability/busy')).toEqual([{ extraMinutes: 20 }, { extraMinutes: 20 }])
  })

  it('says our own words when the server sent none', async () => {
    server.answers['POST /partner/availability/pause'] = () => {
      throw new TypeError('Failed to fetch')
    }
    await show()
    await press('Pause')
    await press('Pause')
    expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toBeTruthy()
    expect(within(screen.getByRole('dialog')).getByRole('alert')).not.toHaveTextContent('Failed to fetch')
  })

  it('words a coded refusal in Greek (row 124)', async () => {
    server.answers['POST /partner/availability/busy'] = () =>
      refused(400, 'Ordering is paused until 21:30.', {
        code: 'PARTNER_PAUSED',
        params: { until: '2026-11-23T19:30:00.000Z' },
      })
    await show('el')
    await press('Φόρτος')
    await press('Έναρξη φόρτου')
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent(
      'Οι παραγγελίες έχουν παυθεί έως τις 21:30.',
    )
  })

  it.each(['Pause', 'Busy'])('Cancel closes the %s dialog, sends nothing and gives the focus back to its button', async (name) => {
    await show()
    screen.getByRole('button', { name }).focus()
    await press(name)
    await press('Cancel')

    expect(dialog()).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name })).toHaveFocus()
    expect(server.calls.filter((call) => !call.key.startsWith('GET'))).toEqual([])
  })

  it('starts on the first length again each time it opens', async () => {
    await show()
    await press('Pause')
    fireEvent.click(screen.getByRole('radio', { name: '2 h' }))
    await press('Cancel')
    await press('Pause')
    expect(pills()[0]).toBeChecked()
  })

  it('closes when a poll says the co-op disabled the restaurant, and the strip says why', async () => {
    await show()
    await press('Pause')
    expect(dialog()).toBeInTheDocument()

    server.set(DISABLED)
    await poll()
    await settle()

    expect(dialog()).not.toBeInTheDocument()
    expect(screen.getByTestId('strip-disabled')).toHaveTextContent('The co-op has disabled this restaurant: Audit')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(server.count('POST /partner/availability/pause')).toBe(0)
  })

  it('closes when the restaurant was paused from another tab, and does not open again when the pause ends', async () => {
    await show()
    await press('Pause')

    server.set(PAUSED)
    await poll()
    await settle()
    expect(dialog()).not.toBeInTheDocument()

    server.set(OPEN)
    await poll()
    await settle()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(dialog()).not.toBeInTheDocument()
  })
})

// The dialog on its own, kept open as it is while it fades away: jsdom has no animation, so in the page it goes at once.
describe('a second press after a yes (AC-10)', () => {
  const dialogWith = (onAct: jest.Mock, open = true) => (
    <I18nextProvider i18n={createI18n('en')}>
      <ChoiceDialog
        open={open}
        title="Pause orders"
        line="Orders already sent go on."
        pillsLabel="For how long"
        options={[{ value: '15', label: '15 min' }]}
        action="Pause"
        onAct={onAct}
        onClose={() => {}}
        onClosed={() => {}}
      />
    </I18nextProvider>
  )
  // While it stays off after a yes, the spinner's name is part of the button's.
  const action = () => screen.getByRole('button', { name: /Pause$/ })
  const pressAction = async () => {
    await act(async () => {
      fireEvent.click(action())
    })
    await settle()
  }

  it('sends nothing more while the dialog is still in the page', async () => {
    const onAct = jest.fn().mockResolvedValue(null)
    render(dialogWith(onAct))

    await pressAction()
    await pressAction()

    expect(onAct).toHaveBeenCalledTimes(1)
    expect(action()).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })

  it('can be pressed again after a failure', async () => {
    const onAct = jest.fn().mockResolvedValue({ text: 'No.' })
    render(dialogWith(onAct))

    await pressAction()
    expect(action()).toBeEnabled()
    await pressAction()

    expect(onAct).toHaveBeenCalledTimes(2)
  })

  it('a dialog closed after a yes works when it is opened again', async () => {
    await show()
    await press('Pause')
    await press('Pause')
    expect(dialog()).not.toBeInTheDocument()

    await press('Resume')
    await press('Pause')
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' })).toBeEnabled()
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Pause' })).toBeEnabled()
    await press('Pause')

    expect(server.count('POST /partner/availability/pause')).toBe(2)
    expect(dialog()).not.toBeInTheDocument()
  })
})
