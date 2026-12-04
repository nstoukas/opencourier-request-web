import { fetchPartnerSession, manualRequestFetch } from './manualRequestApi'
import { onPartnerUnauthorized } from './partnerSessionEvents'
import { TOO_MANY_REQUESTS_CODE } from '../i18n/serverText'

// Spec 0065 (AC-6): any HTTP 429 from the backend or partner proxy receives TOO_MANY_REQUESTS_CODE,
// regardless of what body (or NestJS throttler English) was returned.
describe('manualRequestFetch 429 rate-limit handling (spec 0065, AC-6)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.resetAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('sets TOO_MANY_REQUESTS_CODE when 429 carries NestJS throttler English message', async () => {
    const throttlerBody = {
      statusCode: 429,
      message: 'ThrottlerException: Too Many Requests',
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      json: jest.fn().mockResolvedValue(throttlerBody),
      text: jest.fn().mockResolvedValue(JSON.stringify(throttlerBody)),
    } as any)

    let caught: any
    try {
      await manualRequestFetch('/deliveries', { method: 'POST', body: JSON.stringify({ quoteId: 'q-1' }) })
    } catch (err) {
      caught = err
    }

    expect(caught).toBeDefined()
    expect(caught.statusCode).toBe(429)
    expect(caught.code).toBe(TOO_MANY_REQUESTS_CODE)
  })

  it('sets TOO_MANY_REQUESTS_CODE when 429 is wrapped in ResponseFormatMiddleware envelope', async () => {
    const wrappedBody = {
      error: true,
      result: [
        {
          statusCode: 429,
          code: 'ERROR',
          message: 'ThrottlerException: Too Many Requests',
        },
      ],
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      json: jest.fn().mockResolvedValue(wrappedBody),
      text: jest.fn().mockResolvedValue(JSON.stringify(wrappedBody)),
    } as any)

    let caught: any
    try {
      await manualRequestFetch('/deliveries')
    } catch (err) {
      caught = err
    }

    expect(caught).toBeDefined()
    expect(caught.statusCode).toBe(429)
    expect(caught.code).toBe(TOO_MANY_REQUESTS_CODE)
  })

  it('sets TOO_MANY_REQUESTS_CODE for a 429 with an empty or non-JSON body', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      statusText: '',
      json: jest.fn().mockRejectedValue(new SyntaxError('Unexpected end of JSON input')),
      text: jest.fn().mockResolvedValue(''),
    } as any)

    let caught: any
    try {
      await manualRequestFetch('/deliveries')
    } catch (err) {
      caught = err
    }

    expect(caught).toBeDefined()
    expect(caught.statusCode).toBe(429)
    expect(caught.code).toBe(TOO_MANY_REQUESTS_CODE)
  })

  it('sets TOO_MANY_REQUESTS_CODE for a 429 even when the body names another code', async () => {
    const body = {
      result: [{ statusCode: 429, code: 'RATE_LIMITED', message: 'Slow down' }],
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: jest.fn().mockResolvedValue(body),
      text: jest.fn().mockResolvedValue(JSON.stringify(body)),
    } as any)

    let caught: any
    try {
      await manualRequestFetch('/deliveries')
    } catch (err) {
      caught = err
    }

    expect(caught).toBeDefined()
    expect(caught.statusCode).toBe(429)
    expect(caught.code).toBe(TOO_MANY_REQUESTS_CODE)
  })

  it('does not trigger partner unauthorized listeners on 429', async () => {
    const unauthorizedListener = jest.fn()
    const unsubscribe = onPartnerUnauthorized(unauthorizedListener)

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: jest.fn().mockResolvedValue({ message: 'ThrottlerException: Too Many Requests' }),
    } as any)

    try {
      await expect(manualRequestFetch('/deliveries')).rejects.toMatchObject({
        statusCode: 429,
        code: TOO_MANY_REQUESTS_CODE,
      })
      expect(unauthorizedListener).not.toHaveBeenCalled()
    } finally {
      unsubscribe()
    }
  })

  it('does not assign TOO_MANY_REQUESTS_CODE to non-429 responses', async () => {
    const body = {
      result: [{ statusCode: 503, code: 'NO_COURIERS', message: 'No couriers available.' }],
    }
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: jest.fn().mockResolvedValue(body),
    } as any)

    await expect(manualRequestFetch('/deliveries')).rejects.toMatchObject({
      statusCode: 503,
      code: 'NO_COURIERS',
    })
  })

  it('fetchPartnerSession throws on HTTP 429 instead of reporting signed out', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: jest.fn().mockResolvedValue({ message: 'Too many requests.', code: 'TOO_MANY_REQUESTS' }),
    } as any)

    await expect(fetchPartnerSession()).rejects.toThrow('Session check failed (HTTP 429)')
  })
})
