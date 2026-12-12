// Row 248 (F14): ReadyControls hides delay buttons the backend would refuse (> 3 hours after order creation),
// shows the limit sentence beside the remaining controls, cuts buttons on a timer without waiting for a poll,
// and follows the backend's clock from X-Server-Date.
import React from 'react'
import '@testing-library/jest-dom'
import { act, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { ReadyControls } from './ReadyControls'
import { noteServerDate, resetServerClock } from '../../utils/serverClock'

jest.mock('../../api/manualRequestApi', () => ({
  delayDeliveryReady: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
}))

const MINUTE_MS = 60 * 1000
// Fixed UTC instant so every test asserts on instants, independent of TZ=UTC or TZ=Europe/Athens.
const BASE_NOW_MS = Date.parse('2026-12-12T12:00:00.000Z')

function isoOffset(offsetMinutes: number): string {
  return new Date(BASE_NOW_MS + offsetMinutes * MINUTE_MS).toISOString()
}

describe('ReadyControls delay limit, cut timer, and server clock (row 248, F14)', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    jest.useFakeTimers()
    jest.setSystemTime(BASE_NOW_MS)
    // Reset module-level server clock offset so no test leaks into another.
    resetServerClock()
  })

  afterEach(() => {
    resetServerClock()
    jest.useRealTimers()
  })

  it('a fresh order shows +5, +10, +15 and Food ready, with no limit line', () => {
    render(
      <ReadyControls
        deliveryId="del-fresh"
        order={{
          status: 'ACCEPTED',
          createdAt: isoOffset(-10),
          readyAt: isoOffset(15),
          foodReadyAt: null,
        }}
      />,
    )

    expect(screen.getByRole('button', { name: '+5' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '+10' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '+15' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Food ready' })).toBeEnabled()
    expect(screen.queryByTestId('ready-delay-limit')).not.toBeInTheDocument()
  })

  it('an order placed over 3 hours ago hides +5/+10/+15, keeps Food ready, and shows the English limit line', () => {
    render(
      <ReadyControls
        deliveryId="del-old"
        order={{
          status: 'ACCEPTED',
          createdAt: isoOffset(-185),
          readyAt: isoOffset(-170),
          foodReadyAt: null,
        }}
      />,
    )

    expect(screen.queryByRole('button', { name: '+5' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+10' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+15' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Food ready' })).toBeEnabled()
    expect(screen.getByTestId('ready-delay-limit')).toHaveTextContent(
      'Ready time: at most 3 hours after the order.',
    )
  })

  it('shows the Greek limit line ("Ώρα ετοιμότητας: έως 3 ώρες μετά την παραγγελία.") when delays are hidden', () => {
    const elI18n = createI18n('el')

    render(
      <I18nextProvider i18n={elI18n}>
        <ReadyControls
          deliveryId="del-old-el"
          order={{
            status: 'ACCEPTED',
            createdAt: isoOffset(-185),
            readyAt: isoOffset(-170),
            foodReadyAt: null,
          }}
        />
      </I18nextProvider>,
    )

    expect(screen.queryByRole('button', { name: '+5' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+10' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+15' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Φαγητό έτοιμο' })).toBeEnabled()
    expect(screen.getByTestId('ready-delay-limit')).toHaveTextContent(
      'Ώρα ετοιμότητας: έως 3 ώρες μετά την παραγγελία.',
    )
  })

  it('with only some delays left, shows only those buttons alongside Food ready and the limit line', () => {
    // Placed 168 min ago -> 12 min left before the 180 min limit -> +5 and +10 pass, +15 does not.
    const { rerender } = render(
      <ReadyControls
        deliveryId="del-partial"
        order={{
          status: 'ACCEPTED',
          createdAt: isoOffset(-168),
          readyAt: isoOffset(-150),
          foodReadyAt: null,
        }}
      />,
    )

    expect(screen.getByRole('button', { name: '+5' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '+10' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: '+15' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Food ready' })).toBeEnabled()
    expect(screen.getByTestId('ready-delay-limit')).toHaveTextContent(
      'Ready time: at most 3 hours after the order.',
    )

    // Placed 175 min ago -> exactly 5 min left -> only +5 passes.
    rerender(
      <ReadyControls
        deliveryId="del-partial"
        order={{
          status: 'ACCEPTED',
          createdAt: isoOffset(-175),
          readyAt: isoOffset(-150),
          foodReadyAt: null,
        }}
      />,
    )

    expect(screen.getByRole('button', { name: '+5' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: '+10' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+15' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Food ready' })).toBeEnabled()
    expect(screen.getByTestId('ready-delay-limit')).toBeInTheDocument()
  })

  it('does not show the limit line once food is marked ready or the order is picked up', () => {
    const { rerender } = render(
      <ReadyControls
        deliveryId="del-done"
        order={{
          status: 'ACCEPTED',
          createdAt: isoOffset(-190),
          readyAt: isoOffset(-170),
          foodReadyAt: isoOffset(-160),
        }}
      />,
    )
    expect(screen.queryByTestId('ready-delay-limit')).not.toBeInTheDocument()

    rerender(
      <ReadyControls
        deliveryId="del-done"
        order={{
          status: 'PICKED_UP',
          createdAt: isoOffset(-190),
          readyAt: isoOffset(-170),
          foodReadyAt: null,
        }}
      />,
    )
    expect(screen.queryByTestId('ready-delay-limit')).not.toBeInTheDocument()
  })

  it('hides each delay button the moment its cut passes, with no new poll or prop change', () => {
    // Placed 164 min ago -> 16 min left. +15 cut is in 1 min, +10 cut in 6 min, +5 cut in 11 min.
    render(
      <ReadyControls
        deliveryId="del-timer"
        order={{
          status: 'ACCEPTED',
          createdAt: isoOffset(-164),
          readyAt: isoOffset(-150),
          foodReadyAt: null,
        }}
      />,
    )

    expect(screen.getByRole('button', { name: '+15' })).toBeInTheDocument()
    expect(screen.queryByTestId('ready-delay-limit')).not.toBeInTheDocument()

    // Landing exactly on the +15 cut (180 min) is still allowed.
    act(() => {
      jest.advanceTimersByTime(60_000)
    })
    expect(screen.getByRole('button', { name: '+15' })).toBeInTheDocument()
    expect(screen.queryByTestId('ready-delay-limit')).not.toBeInTheDocument()

    // 1 ms past the +15 cut: +15 disappears and the limit line appears, with no poll.
    act(() => {
      jest.advanceTimersByTime(1)
    })
    expect(screen.queryByRole('button', { name: '+15' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+10' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+5' })).toBeInTheDocument()
    expect(screen.getByTestId('ready-delay-limit')).toBeInTheDocument()

    // Advance 5 min to pass the +10 cut.
    act(() => {
      jest.advanceTimersByTime(5 * MINUTE_MS)
    })
    expect(screen.queryByRole('button', { name: '+10' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+5' })).toBeInTheDocument()

    // Advance another 5 min to pass the +5 cut: only Food ready remains.
    act(() => {
      jest.advanceTimersByTime(5 * MINUTE_MS)
    })
    expect(screen.queryByRole('button', { name: '+5' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Food ready' })).toBeEnabled()
  })

  it('when a cut timer fires early because the server clock offset moved back, it arms itself again and still hides the button once the cut passes', () => {
    // Placed 164 min ago -> +15 cut is at BASE_NOW_MS + 60_000 ms; initial timer waits 60_001 ms.
    render(
      <ReadyControls
        deliveryId="del-early-timer"
        order={{
          status: 'ACCEPTED',
          createdAt: isoOffset(-164),
          readyAt: isoOffset(-150),
          foodReadyAt: null,
        }}
      />,
    )

    expect(screen.getByRole('button', { name: '+15' })).toBeInTheDocument()

    // Halfway to the cut, a backend answer reveals the server clock is ~10 seconds behind the browser.
    act(() => {
      jest.advanceTimersByTime(30_000)
    })
    const browserNow = Date.now()
    // noteServerDate adds 500 ms for whole-second header rounding, so server header = browserNow - 10_500 ms
    // gives an offset of -10_000 ms (server runs 10 s behind browser).
    const serverHeader = new Date(browserNow - 10_000).toUTCString()
    noteServerDate(serverHeader, browserNow, browserNow)

    // The first timer fires at browser BASE_NOW_MS + 60_001 ms, when server time is only ~50.5 s in:
    // +15 is still allowed on the server clock, so it stays AND the effect must arm a new timer.
    act(() => {
      jest.advanceTimersByTime(30_001)
    })
    expect(screen.getByRole('button', { name: '+15' })).toBeInTheDocument()

    // Advance past the remaining ~9.5 s so the re-armed timer fires once the server clock passes the cut.
    act(() => {
      jest.advanceTimersByTime(10_000)
    })
    expect(screen.queryByRole('button', { name: '+15' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+10' })).toBeInTheDocument()
    expect(screen.getByTestId('ready-delay-limit')).toBeInTheDocument()
  })

  it('follows the server clock when X-Server-Date is 10 minutes ahead of the browser clock', () => {
    // Browser says order is 159 min old (21 min left -> all three would show),
    // but the server clock is 10 minutes ahead -> ~10.5 min left -> +15 must be hidden, +5/+10 stay.
    const tenMinAheadHeader = new Date(BASE_NOW_MS + 10 * MINUTE_MS).toUTCString()
    noteServerDate(tenMinAheadHeader, BASE_NOW_MS, BASE_NOW_MS)

    render(
      <ReadyControls
        deliveryId="del-clock-ahead"
        order={{
          status: 'ACCEPTED',
          createdAt: isoOffset(-159),
          readyAt: isoOffset(-150),
          foodReadyAt: null,
        }}
      />,
    )

    expect(screen.queryByRole('button', { name: '+15' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+10' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '+5' })).toBeEnabled()
    expect(screen.getByTestId('ready-delay-limit')).toBeInTheDocument()
  })

  it('follows the server clock when X-Server-Date is 10 minutes behind the browser clock', () => {
    // Browser says order is 178 min old (2 min left -> no delays would show),
    // but the server clock is 10 minutes behind -> 12 min left -> +5 and +10 must show.
    const tenMinBehindHeader = new Date(BASE_NOW_MS - 10 * MINUTE_MS).toUTCString()
    noteServerDate(tenMinBehindHeader, BASE_NOW_MS, BASE_NOW_MS)

    render(
      <ReadyControls
        deliveryId="del-clock-behind"
        order={{
          status: 'ACCEPTED',
          createdAt: isoOffset(-178),
          readyAt: isoOffset(-160),
          foodReadyAt: null,
        }}
      />,
    )

    expect(screen.getByRole('button', { name: '+5' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '+10' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: '+15' })).not.toBeInTheDocument()
    expect(screen.getByTestId('ready-delay-limit')).toBeInTheDocument()
  })
})
