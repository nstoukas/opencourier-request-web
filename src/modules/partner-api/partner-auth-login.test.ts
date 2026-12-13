import type { NextApiRequest, NextApiResponse } from 'next'
import handler from '../../pages/api/partner-auth/login'

// Helper to construct lightweight mock req and res objects for Next.js API routes.
function createMockReqRes(options: {
  method?: string
  body?: any
  headers?: Record<string, string | string[] | undefined>
  remoteAddress?: string
}) {
  // Real Node IncomingMessage always carries a headers object.
  const req = {
    method: options.method || 'POST',
    body: options.body,
    headers: options.headers ?? {},
    socket: options.remoteAddress !== undefined ? { remoteAddress: options.remoteAddress } : undefined,
  } as unknown as NextApiRequest

  const resState = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    jsonBody: undefined as any,
  }

  const res = {
    status(code: number) {
      resState.statusCode = code
      return res
    },
    setHeader(name: string, value: string) {
      resState.headers[name.toLowerCase()] = value
      return res
    },
    json(data: any) {
      resState.jsonBody = data
      return res
    },
  } as unknown as NextApiResponse

  return { req, res, resState }
}

describe('/api/partner-auth/login API Route', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.resetAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('rejects non-POST HTTP methods with 405 Method Not Allowed and sets Allow header without calling upstream fetch', async () => {
    const fetchSpy = jest.fn()
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({ method: 'GET' })
    await handler(req, res)

    expect(resState.statusCode).toBe(405)
    expect(resState.headers['allow']).toBe('POST')
    expect(resState.jsonBody).toEqual({ message: 'Method Not Allowed' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('rejects invalid request bodies with 400 Bad Request and does not call upstream fetch', async () => {
    const fetchSpy = jest.fn()
    global.fetch = fetchSpy

    // Case 1: Empty body
    // Row 246 rulings: the email is among what was refused, so the answer is marked BAD_EMAIL.
    const test1 = createMockReqRes({ method: 'POST', body: {} })
    await handler(test1.req, test1.res)
    expect(test1.resState.statusCode).toBe(400)
    expect(test1.resState.jsonBody).toEqual({ message: 'Enter a valid email and password.', code: 'BAD_EMAIL' })

    // Case 2: Invalid email address format
    const test2 = createMockReqRes({ method: 'POST', body: { email: 'not-an-email', password: 'secret' } })
    await handler(test2.req, test2.res)
    expect(test2.resState.statusCode).toBe(400)
    expect(test2.resState.jsonBody).toEqual({ message: 'Enter a valid email and password.', code: 'BAD_EMAIL' })

    // Case 3: Empty password string
    const test3 = createMockReqRes({ method: 'POST', body: { email: 'partner@example.com', password: '' } })
    await handler(test3.req, test3.res)
    expect(test3.resState.statusCode).toBe(400)

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('handles successful login by setting HttpOnly cookie and returning only email', async () => {
    const mockUpstreamResponse = {
      result: {
        id: 'partner-123',
        email: 'restaurant@volos.test',
        apiKey: 'SECRET_API_KEY_DO_NOT_EXPOSE',
        session: {
          accessToken: 'JWT_ACCESS_TOKEN_SECRET',
          tokenType: 'Bearer',
          expiresIn: 3153600000,
        },
      },
    }

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue(mockUpstreamResponse),
    } as any)

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'restaurant@volos.test', password: 'correctpassword' },
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(200)

    // Assert that Set-Cookie header contains HttpOnly and the session access token with Max-Age in seconds
    const cookieHeader = resState.headers['set-cookie']
    expect(cookieHeader).toBeDefined()
    expect(cookieHeader).toContain('HttpOnly')
    expect(cookieHeader).toContain('oc_partner_session=JWT_ACCESS_TOKEN_SECRET')
    expect(cookieHeader).toContain('Max-Age=3153600')
    expect(cookieHeader).not.toContain('Max-Age=3153600000')

    // Spec 0054 (cross check 2) / Decision 47.55: Response body MUST contain ONLY email and language
    // (language is null when upstream returns none).
    expect(resState.jsonBody).toEqual({ email: 'restaurant@volos.test', language: null })
    const serializedBody = JSON.stringify(resState.jsonBody)
    expect(serializedBody).not.toContain('accessToken')
    expect(serializedBody).not.toContain('apiKey')
    expect(serializedBody).not.toContain('session')
    expect(serializedBody).not.toContain('JWT_ACCESS_TOKEN_SECRET')
    expect(serializedBody).not.toContain('SECRET_API_KEY_DO_NOT_EXPOSE')
  })

  it('returns language next to email when upstream response contains a supported language (spec 0054, AC-2)', async () => {
    // When backend returns language 'el' on the user account
    const mockUpstreamResponse = {
      result: {
        id: 'partner-123',
        email: 'restaurant@volos.test',
        language: 'el',
        session: {
          accessToken: 'JWT_ACCESS_TOKEN_SECRET',
          tokenType: 'Bearer',
          expiresIn: 3600,
        },
      },
    }

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue(mockUpstreamResponse),
    } as any)

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'restaurant@volos.test', password: 'correctpassword' },
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(200)
    // Response body carries email and account language
    expect(resState.jsonBody).toEqual({ email: 'restaurant@volos.test', language: 'el' })
    const serializedBody = JSON.stringify(resState.jsonBody)
    expect(serializedBody).not.toContain('accessToken')
    expect(serializedBody).not.toContain('session')
  })

  it('normalizes unsupported upstream language to null (spec 0054, AC-2)', async () => {
    // When backend returns an unknown language (e.g. 'fr')
    const mockUpstreamResponse = {
      result: {
        id: 'partner-123',
        email: 'restaurant@volos.test',
        language: 'fr',
        session: {
          accessToken: 'JWT_ACCESS_TOKEN_SECRET',
          tokenType: 'Bearer',
          expiresIn: 3600,
        },
      },
    }

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue(mockUpstreamResponse),
    } as any)

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'restaurant@volos.test', password: 'correctpassword' },
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(200)
    // Unsupported language is sanitized to null
    expect(resState.jsonBody).toEqual({ email: 'restaurant@volos.test', language: null })
  })

  it('relays upstream 401 Unauthorized status and error message without setting a cookie', async () => {
    const mockErrorEnvelope = {
      result: [{ message: 'Invalid credentials provided.', code: 'UNAUTHORIZED' }],
    }

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: jest.fn().mockResolvedValue(mockErrorEnvelope),
    } as any)

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'restaurant@volos.test', password: 'wrongpassword' },
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(401)
    expect(resState.jsonBody).toEqual({ message: 'Invalid credentials provided.' })
    expect(resState.headers['set-cookie']).toBeUndefined()
  })

  it('returns 502 Bad Gateway when backend response is missing session accessToken', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue({ result: { email: 'test@example.com' } }),
    } as any)

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'partner@example.com', password: 'validpassword' },
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(502)
    expect(resState.jsonBody).toEqual({ message: 'Backend did not return a session.' })
    expect(resState.headers['set-cookie']).toBeUndefined()
  })

  it('returns 502 Bad Gateway when upstream fetch throws a network exception', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('Network connection failed'))

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'partner@example.com', password: 'validpassword' },
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(502)
    expect(resState.jsonBody).toEqual({ message: 'Backend unreachable.' })
    expect(resState.headers['set-cookie']).toBeUndefined()
  })

  it('sends X-Forwarded-For to the backend, forwards no other incoming header, and exposes no credential to the browser (spec 0065, AC-5)', async () => {
    const fetchSpy = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: jest.fn().mockResolvedValue({
        result: {
          email: 'restaurant@volos.test',
          apiKey: 'SECRET_API_KEY',
          session: { accessToken: 'SECRET_TOKEN', expiresIn: 3600000 },
        },
      }),
    } as any)
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'restaurant@volos.test', password: 'correctpassword' },
      remoteAddress: '::ffff:198.51.100.10',
      headers: {
        'x-forwarded-for': '203.0.113.2',
        'x-custom-header': 'must-not-forward',
        'x-real-ip': '9.9.9.9',
      },
    })

    await handler(req, res)

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [, calledInit] = fetchSpy.mock.calls[0]
    expect(calledInit.headers).toEqual({
      'Content-Type': 'application/json',
      'X-Forwarded-For': '203.0.113.2, 198.51.100.10',
    })
    expect(Object.keys(calledInit.headers).sort()).toEqual(['Content-Type', 'X-Forwarded-For'])

    // Browser receives only email/language and HttpOnly cookie, never a raw token or API key.
    expect(resState.statusCode).toBe(200)
    expect(resState.jsonBody).toEqual({ email: 'restaurant@volos.test', language: null })
    expect(resState.headers['set-cookie']).toContain('HttpOnly')
  })

  it('relays 429 from the backend without setting a cookie (spec 0065, AC-6)', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: jest.fn().mockResolvedValue({ message: 'ThrottlerException: Too Many Requests' }),
    } as any)

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'restaurant@volos.test', password: 'wrongpassword' },
      remoteAddress: '1.2.3.4',
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(429)
    expect(resState.headers['set-cookie']).toBeUndefined()
  })

  // Row 246 rulings: a refusal of the email's shape is marked `code: 'BAD_EMAIL'`, so the sign in page says the
  // email looks wrong; any other refusal (a too short password) stays unmarked and keeps "don't match".
  describe('Row 246 rulings: the route marks only a refusal of the email with BAD_EMAIL', () => {
    it('marks its own refusal of an email the page lets through ("ana@shop..gr") and calls no backend', async () => {
      const fetchSpy = jest.fn()
      global.fetch = fetchSpy
      const { req, res, resState } = createMockReqRes({ body: { email: 'ana@shop..gr', password: 'secretpass' } })
      await handler(req, res)
      expect(resState.statusCode).toBe(400)
      expect(resState.jsonBody).toEqual({ message: 'Enter a valid email and password.', code: 'BAD_EMAIL' })
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('does not mark its own refusal when only the password was refused (good email, empty password)', async () => {
      global.fetch = jest.fn()
      const { req, res, resState } = createMockReqRes({ body: { email: 'ana@shop.gr', password: '' } })
      await handler(req, res)
      expect(resState.statusCode).toBe(400)
      expect(resState.jsonBody).toEqual({ message: 'Enter a valid email and password.' })
      expect(resState.jsonBody).not.toHaveProperty('code')
    })

    it('marks a backend 400 whose message names the email ("email must be an email")', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: jest.fn().mockResolvedValue({ statusCode: 400, message: ['email must be an email'], error: 'Bad Request' }),
      } as any)
      const { req, res, resState } = createMockReqRes({ body: { email: 'ana@shop.gr', password: 'secretpass' } })
      await handler(req, res)
      expect(resState.statusCode).toBe(400)
      expect(resState.jsonBody).toEqual({ message: 'email must be an email', code: 'BAD_EMAIL' })
      expect(resState.headers['set-cookie']).toBeUndefined()
    })

    it('marks a backend 400 that names the email among other refusals', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: jest.fn().mockResolvedValue({
          statusCode: 400,
          message: ['password must be longer than or equal to 8 characters', 'email must be an email'],
          error: 'Bad Request',
        }),
      } as any)
      const { req, res, resState } = createMockReqRes({ body: { email: 'ana@shop.gr', password: 'short' } })
      await handler(req, res)
      expect(resState.jsonBody).toEqual({
        message: 'password must be longer than or equal to 8 characters; email must be an email',
        code: 'BAD_EMAIL',
      })
    })

    it('does not mark a backend 400 about a too short password', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: jest.fn().mockResolvedValue({
          statusCode: 400,
          message: ['password must be longer than or equal to 8 characters'],
          error: 'Bad Request',
        }),
      } as any)
      const { req, res, resState } = createMockReqRes({ body: { email: 'ana@shop.gr', password: 'short' } })
      await handler(req, res)
      expect(resState.statusCode).toBe(400)
      expect(resState.jsonBody).toEqual({ message: 'password must be longer than or equal to 8 characters' })
      expect(resState.jsonBody).not.toHaveProperty('code')
    })

    it('does not mark a non-400 answer even when its message starts with "email " (a 401)', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: jest.fn().mockResolvedValue({ message: 'email or password is wrong' }),
      } as any)
      const { req, res, resState } = createMockReqRes({ body: { email: 'ana@shop.gr', password: 'secretpass' } })
      await handler(req, res)
      expect(resState.statusCode).toBe(401)
      expect(resState.jsonBody).not.toHaveProperty('code')
    })
  })
})
