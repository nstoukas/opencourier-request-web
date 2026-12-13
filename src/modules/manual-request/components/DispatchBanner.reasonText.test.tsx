// Row 263 (request-web half): the order page's stop banner shows the admin's written reason after the stop
// sentence, in English and in Greek. Goes through the real path the page uses: DispatchBanner ->
// useDispatchStateQuery -> manualRequestFetch -> GET /api/partner-proxy/dispatch-state (the browser never holds a
// credential; the proxy adds it). Only `fetch` is replaced, answering with the backend's dispatch-state shape.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { DispatchBanner } from './DispatchBanner'
import { createI18n } from '../../../i18n/createI18n'

const WORDS = 'Road closed at the port'

// The backend's DispatchStopView (dispatch-stop.service.ts `view`): `reasonText` as its own field, and the same
// words inside `messageParams` and at the end of the English `message`.
function stopView(overrides: Record<string, unknown> = {}) {
  return {
    reason: 'OTHER',
    reasonText: WORDS,
    startsAt: '2026-12-13T10:00:00.000Z',
    endsAt: null,
    message: `Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`,
    messageCode: 'DISPATCH_STOPPED_RESTAURANT_OPEN',
    messageParams: { reason: 'OTHER', reasonText: WORDS },
    ...overrides,
  }
}

function answerDispatchState(state: { current: unknown; next: unknown }) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: jest.fn().mockResolvedValue(JSON.stringify({ error: false, result: state })),
  } as unknown as Response)
}

function renderIn(language: 'en' | 'el') {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <DispatchBanner />
    </I18nextProvider>,
  )
}

describe('DispatchBanner shows a stop’s written reason (row 263)', () => {
  const originalFetch = global.fetch

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('reads the stop through the partner proxy and shows the words after the English sentence', async () => {
    answerDispatchState({ current: stopView(), next: null })
    renderIn('en')

    expect(
      await screen.findByText(`Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`),
    ).toBeInTheDocument()
    expect(screen.getByText('No delivery right now')).toBeInTheDocument()
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/partner-proxy/dispatch-state',
      expect.objectContaining({ credentials: 'same-origin' }),
    )
  })

  it('shows the words, untranslated, after the Greek sentence', async () => {
    answerDispatchState({ current: stopView(), next: null })
    renderIn('el')

    expect(
      await screen.findByText(`Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (άλλοι λόγοι): ${WORDS}`),
    ).toBeInTheDocument()
    expect(screen.getByText('Δεν γίνονται διανομές αυτή τη στιγμή')).toBeInTheDocument()
    // The server's English is not what a Greek reader sees.
    expect(screen.queryByText(`Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`)).not.toBeInTheDocument()
  })

  it('shows the words on a stop that starts soon, in English and Greek', async () => {
    const next = stopView({
      reason: 'STORM',
      startsAt: '2030-01-15T10:00:00.000Z',
      message: `Delivery stops on 15 January from 12:00 until dispatch restarts (storm): ${WORDS}`,
      messageCode: 'DISPATCH_STOPS_RESTAURANT_OPEN',
      messageParams: { reason: 'STORM', startsAt: '2030-01-15T10:00:00.000Z', reasonText: WORDS },
    })

    answerDispatchState({ current: null, next })
    const { unmount } = renderIn('en')
    expect(await screen.findByText('Delivery stops soon')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      new RegExp(`^Delivery stops soonDelivery stops .*until dispatch restarts \\(storm\\): ${WORDS}$`),
    )
    unmount()

    answerDispatchState({ current: null, next })
    renderIn('el')
    expect(await screen.findByText('Οι διανομές σταματούν σύντομα')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(new RegExp(`\\(καταιγίδα\\): ${WORDS}$`))
  })

  it('shows the stop sentence exactly as before when the stop has no written reason', async () => {
    answerDispatchState({
      current: stopView({
        reason: 'HEAT',
        reasonText: null,
        message: 'Delivery is stopped until dispatch restarts (heat).',
        messageParams: { reason: 'HEAT' },
      }),
      next: null,
    })
    renderIn('el')

    expect(
      await screen.findByText('Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (καύσωνας).'),
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('status')).not.toHaveTextContent(':'))
  })
})
