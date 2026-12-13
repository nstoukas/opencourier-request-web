// Row 246 rulings, through the path the app uses: the sign in screen, the real loginPartner, and the real
// /api/partner-auth/login route handler. Only the two network edges are stood in for: the browser's call to
// its own route (handed to the handler) and the route's call to the backend (answered per test).
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import type { NextApiRequest, NextApiResponse } from 'next'
import { SignInScreen } from './SignInScreen'
import loginRoute from '../../../pages/api/partner-auth/login'
import { createI18n } from '../../../i18n/createI18n'

jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))

type BackendAnswer = { status: number; body: unknown }

const badEmailEn = "That doesn't look like an email address. Check it and try again."
const badEmailEl = 'Αυτό δεν μοιάζει με email. Ελέγξτε το και δοκιμάστε ξανά.'
const noMatchEn = "That email and password don't match. Check for typos and try again."

describe('Sign in through the real route (row 246 rulings)', () => {
  const originalFetch = global.fetch
  let backendAnswer: BackendAnswer
  let backendCalls: number

  beforeEach(() => {
    backendCalls = 0
    backendAnswer = { status: 500, body: {} }
    // The browser's fetch: its own route goes to the real handler; anything else is the route calling the backend.
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === '/api/partner-auth/login') {
        const req = {
          method: init?.method ?? 'GET',
          body: JSON.parse(String(init?.body ?? '{}')),
          headers: {},
          socket: { remoteAddress: '203.0.113.7' },
        } as unknown as NextApiRequest
        let status = 200
        let json: unknown
        const res = {
          status(code: number) {
            status = code
            return res
          },
          setHeader() {
            return res
          },
          json(data: unknown) {
            json = data
            return res
          },
        } as unknown as NextApiResponse
        await loginRoute(req, res)
        return { ok: status >= 200 && status < 300, status, json: async () => json } as Response
      }
      backendCalls += 1
      const answer = backendAnswer
      return {
        ok: answer.status >= 200 && answer.status < 300,
        status: answer.status,
        json: async () => answer.body,
      } as Response
    }) as typeof fetch
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  function signIn(language: 'en' | 'el', email: string, password: string) {
    const view = render(
      <I18nextProvider i18n={createI18n(language)}>
        <SignInScreen onSignedIn={jest.fn()} />
      </I18nextProvider>,
    )
    fireEvent.change(screen.getByLabelText(/^Email/i), { target: { value: email } })
    fireEvent.change(screen.getByLabelText(language === 'el' ? 'Κωδικός πρόσβασης' : 'Password'), {
      target: { value: password },
    })
    fireEvent.click(screen.getByRole('button', { name: language === 'el' ? 'Σύνδεση' : /^Sign In$/i }))
    return view
  }

  it('an email the page accepts but the route refuses ("ana@shop..gr") reads as a bad email, never "don\'t match"', async () => {
    const en = signIn('en', 'ana@shop..gr', 'secretpass')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(badEmailEn)
    expect(alert.textContent).not.toMatch(/don't match/)
    expect(backendCalls).toBe(0)
    en.unmount()

    signIn('el', 'ana@shop..gr', 'secretpass')
    expect(await screen.findByRole('alert')).toHaveTextContent(badEmailEl)
  })

  it('a backend 400 that names the email reads as a bad email', async () => {
    backendAnswer = {
      status: 400,
      body: { statusCode: 400, message: ['email must be an email'], error: 'Bad Request' },
    }
    signIn('en', 'ana@shop.gr', 'secretpass')
    expect(await screen.findByRole('alert')).toHaveTextContent(badEmailEn)
    expect(backendCalls).toBe(1)
  })

  it('a backend 400 about a too short password still reads "don\'t match"', async () => {
    backendAnswer = {
      status: 400,
      body: { statusCode: 400, message: ['password must be longer than or equal to 8 characters'], error: 'Bad Request' },
    }
    signIn('en', 'ana@shop.gr', 'short')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(noMatchEn))
    expect(screen.queryByText(badEmailEn)).not.toBeInTheDocument()
  })

  it('a backend 401 reads "don\'t match"', async () => {
    backendAnswer = { status: 401, body: { result: [{ message: 'Invalid credentials provided.', code: 'UNAUTHORIZED' }] } }
    signIn('en', 'ana@shop.gr', 'wrongpassword')
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(noMatchEn))
  })
})
