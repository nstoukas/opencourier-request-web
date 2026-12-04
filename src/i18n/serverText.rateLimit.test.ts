import { createI18n } from './createI18n'
import { el } from './resources/el'
import { en } from './resources/en'
import {
  isTooManyRequests,
  NO_ANSWER_CODE,
  REQUEST_TIMEOUT_CODE,
  serverMessage,
  TOO_MANY_REQUESTS_CODE,
  ServerError,
} from './serverText'
import { manualRequestFetch } from '../api/manualRequestApi'

const EXPECTED_EN = 'Too many requests. Wait a minute and try again.'
const EXPECTED_EL = 'Πολλά αιτήματα. Περιμένετε ένα λεπτό και δοκιμάστε ξανά.'

// Spec 0065 (AC-6): 429 errors map to common.tooManyRequests in both English and Greek,
// never exposing NestJS throttler English ("ThrottlerException: Too Many Requests").
describe('serverMessage and translations for 429 too many requests (spec 0065, AC-6)', () => {
  const i18nEn = createI18n('en')
  const i18nEl = createI18n('el')

  it('defines common.tooManyRequests in both English and Greek translations', () => {
    expect(en.common.tooManyRequests).toBe(EXPECTED_EN)
    expect(el.common.tooManyRequests).toBe(EXPECTED_EL)
  })

  it('keeps signIn.tooManyTries in both English and Greek translations for sign in and reset', () => {
    expect(en.signIn.tooManyTries).toBe('Too many tries in a row. Wait a minute, then try again.')
    expect(el.signIn.tooManyTries).toBe('Πολλές προσπάθειες στη σειρά. Περιμένετε ένα λεπτό και δοκιμάστε ξανά.')
  })

  it('returns common.tooManyRequests in English and Greek for TOO_MANY_REQUESTS_CODE', () => {
    const throttlerError: ServerError = {
      statusCode: 429,
      code: TOO_MANY_REQUESTS_CODE,
      message: 'ThrottlerException: Too Many Requests',
    }

    expect(serverMessage(throttlerError, i18nEn)).toBe(EXPECTED_EN)
    expect(serverMessage(throttlerError, i18nEl)).toBe(EXPECTED_EL)
  })

  it('returns common.tooManyRequests even when the error has no message string', () => {
    const bareError: ServerError = { code: TOO_MANY_REQUESTS_CODE }

    expect(serverMessage(bareError, i18nEn)).toBe(EXPECTED_EN)
    expect(serverMessage(bareError, i18nEl)).toBe(EXPECTED_EL)
  })

  it('words a 429 thrown by manualRequestFetch in both languages instead of throttler English', async () => {
    const originalFetch = global.fetch
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: jest.fn().mockResolvedValue({
        statusCode: 429,
        message: 'ThrottlerException: Too Many Requests',
      }),
    } as any)

    try {
      let caught: ServerError | undefined
      try {
        await manualRequestFetch('/deliveries', { method: 'POST', body: JSON.stringify({}) })
      } catch (err) {
        caught = err as ServerError
      }

      expect(caught).toBeDefined()
      expect(caught?.code).toBe(TOO_MANY_REQUESTS_CODE)
      expect(serverMessage(caught, i18nEn)).toBe(EXPECTED_EN)
      expect(serverMessage(caught, i18nEl)).toBe(EXPECTED_EL)
    } finally {
      global.fetch = originalFetch
    }
  })

  describe('isTooManyRequests helper', () => {
    it('returns true for objects and Errors carrying TOO_MANY_REQUESTS_CODE', () => {
      expect(isTooManyRequests({ code: TOO_MANY_REQUESTS_CODE })).toBe(true)
      const err = Object.assign(new Error('ThrottlerException: Too Many Requests'), {
        statusCode: 429,
        code: TOO_MANY_REQUESTS_CODE,
      })
      expect(isTooManyRequests(err)).toBe(true)
    })

    it('returns false for other error codes, plain errors, null, undefined, and primitives', () => {
      expect(isTooManyRequests({ code: NO_ANSWER_CODE })).toBe(false)
      expect(isTooManyRequests({ code: REQUEST_TIMEOUT_CODE })).toBe(false)
      expect(isTooManyRequests({ statusCode: 429 })).toBe(false)
      expect(isTooManyRequests(new Error('Network error'))).toBe(false)
      expect(isTooManyRequests(null)).toBe(false)
      expect(isTooManyRequests(undefined)).toBe(false)
      expect(isTooManyRequests(TOO_MANY_REQUESTS_CODE)).toBe(false)
      expect(isTooManyRequests(429)).toBe(false)
    })
  })
})
