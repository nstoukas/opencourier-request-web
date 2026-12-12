import type { NextApiRequest, NextApiResponse } from 'next'
import { PARTNER_SESSION_COOKIE } from '../../utils/partnerSession'
import handler, { forwardedBody } from '../../pages/api/partner-proxy/[...path]'

function createMockReqRes(options: {
  method?: string
  query?: Record<string, any>
  url?: string
  cookies?: Record<string, string>
  body?: any
  headers?: Record<string, string | string[] | undefined>
  remoteAddress?: string
}) {
  // Real Node IncomingMessage always carries a headers object.
  const req = {
    method: options.method || 'GET',
    query: options.query || {},
    url: options.url || '/api/partner-proxy',
    cookies: options.cookies || {},
    body: options.body,
    headers: options.headers ?? {},
    socket: options.remoteAddress !== undefined ? { remoteAddress: options.remoteAddress } : undefined,
  } as unknown as NextApiRequest

  const resState = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    sentText: undefined as any,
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
    send(text: any) {
      resState.sentText = text
      return res
    },
    json(data: any) {
      resState.jsonBody = data
      return res
    },
  } as unknown as NextApiResponse

  return { req, res, resState }
}

describe('/api/partner-proxy/[...path] API Route', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.resetAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('rejects unsupported HTTP methods with 405 Method Not Allowed and sets Allow header', async () => {
    const fetchSpy = jest.fn()
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({ method: 'OPTIONS' })
    await handler(req, res)

    expect(resState.statusCode).toBe(405)
    expect(resState.headers['allow']).toBe('GET, POST, PATCH, PUT, DELETE')
    expect(resState.jsonBody).toEqual({ message: 'Method Not Allowed' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('rejects path traversal attempts with 400 Bad Request and does not call upstream fetch', async () => {
    const fetchSpy = jest.fn()
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'GET',
      query: { path: ['..', 'admin', 'v1', 'deliveries'] },
    })
    await handler(req, res)

    expect(resState.statusCode).toBe(400)
    expect(resState.jsonBody).toEqual({ message: 'Invalid API path.' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('returns 401 Unauthorized when session cookie is missing and does not call upstream fetch', async () => {
    const fetchSpy = jest.fn()
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'GET',
      query: { path: ['deliveries'] },
      cookies: {},
    })
    await handler(req, res)

    expect(resState.statusCode).toBe(401)
    expect(resState.jsonBody).toEqual({ message: 'Not signed in.' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('proxies GET request with query params and Authorization header containing session token', async () => {
    const mockUpstreamHeaders = new Map([['content-type', 'application/json']])
    const fetchSpy = jest.fn().mockResolvedValue({
      status: 200,
      headers: mockUpstreamHeaders,
      text: jest.fn().mockResolvedValue(JSON.stringify({ result: { items: [] } })),
    } as any)
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'GET',
      query: { path: ['deliveries'] },
      url: '/api/partner-proxy/deliveries?page=2&perPage=20',
      cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
    })

    await handler(req, res)

    expect(fetchSpy).toHaveBeenCalledWith(
      'http://127.0.0.1:3000/api/partner/v1/deliveries?page=2&perPage=20',
      expect.objectContaining({
        method: 'GET',
        headers: {
          Authorization: 'Bearer COOKIE_ACCESS_TOKEN',
        },
        body: undefined,
      }),
    )

    expect(resState.statusCode).toBe(200)
    expect(resState.headers['content-type']).toBe('application/json')
    expect(resState.sentText).toBe(JSON.stringify({ result: { items: [] } }))
  })

  it('proxies POST request body and relays upstream status and response body verbatim', async () => {
    const mockPayload = { quoteId: 'q-123', orderTotalValue: 15.5 }
    const responseBodyText = JSON.stringify({ result: { id: 'del-456', status: 'ACCEPTED' } })

    const fetchSpy = jest.fn().mockResolvedValue({
      status: 201,
      headers: new Map([['content-type', 'application/json']]),
      text: jest.fn().mockResolvedValue(responseBodyText),
    } as any)
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      query: { path: ['deliveries'] },
      url: '/api/partner-proxy/deliveries',
      cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
      body: mockPayload,
    })

    await handler(req, res)

    expect(fetchSpy).toHaveBeenCalledWith(
      'http://127.0.0.1:3000/api/partner/v1/deliveries',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer COOKIE_ACCESS_TOKEN',
        },
        body: JSON.stringify(mockPayload),
      }),
    )

    expect(resState.statusCode).toBe(201)
    expect(resState.sentText).toBe(responseBodyText)
  })

  it('relays upstream 401 Unauthorized status and attaches cleared session cookie header', async () => {
    const errorText = JSON.stringify({ message: 'Token expired' })
    global.fetch = jest.fn().mockResolvedValue({
      status: 401,
      headers: new Map([['content-type', 'application/json']]),
      text: jest.fn().mockResolvedValue(errorText),
    } as any)

    const { req, res, resState } = createMockReqRes({
      method: 'GET',
      query: { path: ['deliveries'] },
      url: '/api/partner-proxy/deliveries',
      cookies: { [PARTNER_SESSION_COOKIE]: 'EXPIRED_TOKEN' },
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(401)
    expect(resState.sentText).toBe(errorText)
    expect(resState.headers['set-cookie']).toContain('Max-Age=0')
  })

  it('returns 502 Bad Gateway when upstream fetch throws an error or times out', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('Connection timed out'))

    const { req, res, resState } = createMockReqRes({
      method: 'GET',
      query: { path: ['deliveries'] },
      url: '/api/partner-proxy/deliveries',
      cookies: { [PARTNER_SESSION_COOKIE]: 'SOME_TOKEN' },
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(502)
    expect(resState.jsonBody).toEqual({ message: 'Backend unreachable.', code: 'NO_ANSWER' })
  })

  it('proxies DELETE request sending no body and no Content-Type header', async () => {
    const fetchSpy = jest.fn().mockResolvedValue({
      status: 204,
      headers: new Map(),
      text: jest.fn().mockResolvedValue(''),
    } as any)
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'DELETE',
      query: { path: ['customers', 'cust-123'] },
      url: '/api/partner-proxy/customers/cust-123',
      cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
    })

    await handler(req, res)

    expect(fetchSpy).toHaveBeenCalledWith(
      'http://127.0.0.1:3000/api/partner/v1/customers/cust-123',
      expect.objectContaining({
        method: 'DELETE',
        headers: {
          Authorization: 'Bearer COOKIE_ACCESS_TOKEN',
        },
        body: undefined,
      }),
    )
    expect(resState.statusCode).toBe(204)
  })

  it('proxies bodyless POST request sending no body and no Content-Type header', async () => {
    const fetchSpy = jest.fn().mockResolvedValue({
      status: 204,
      headers: new Map(),
      text: jest.fn().mockResolvedValue(''),
    } as any)
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      query: { path: ['customers', 'cust-123', 'used'] },
      url: '/api/partner-proxy/customers/cust-123/used',
      cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
      body: {}, // Next.js parses bodyless requests as {}
    })

    await handler(req, res)

    expect(fetchSpy).toHaveBeenCalledWith(
      'http://127.0.0.1:3000/api/partner/v1/customers/cust-123/used',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer COOKIE_ACCESS_TOKEN',
        },
        body: undefined,
      }),
    )
    expect(resState.statusCode).toBe(204)
  })

  it('sends X-Forwarded-For alongside Bearer token, forwards no other incoming header, and never returns a credential (spec 0065, AC-5)', async () => {
    const responseBodyText = JSON.stringify({ result: { items: [] } })
    const fetchSpy = jest.fn().mockResolvedValue({
      status: 200,
      headers: new Map([['content-type', 'application/json']]),
      text: jest.fn().mockResolvedValue(responseBodyText),
    } as any)
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'GET',
      query: { path: ['deliveries'] },
      url: '/api/partner-proxy/deliveries',
      cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
      remoteAddress: '::ffff:198.51.100.30',
      headers: {
        'x-forwarded-for': '203.0.113.4',
        'x-custom-header': 'must-not-forward',
        'x-real-ip': '9.9.9.9',
        authorization: 'Bearer spoofed-client-token',
      },
    })

    await handler(req, res)

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [, calledInit] = fetchSpy.mock.calls[0]
    expect(calledInit.headers).toEqual({
      Authorization: 'Bearer COOKIE_ACCESS_TOKEN',
      'X-Forwarded-For': '203.0.113.4, 198.51.100.30',
    })
    expect(Object.keys(calledInit.headers).sort()).toEqual(['Authorization', 'X-Forwarded-For'])

    expect(resState.statusCode).toBe(200)
    expect(resState.sentText).toBe(responseBodyText)
    expect(resState.headers['authorization']).toBeUndefined()
    expect(resState.headers['set-cookie']).toBeUndefined()
    expect(resState.sentText).not.toContain('COOKIE_ACCESS_TOKEN')
  })

  it('relays upstream 429 status and body verbatim without clearing the session cookie (spec 0065, AC-6)', async () => {
    const throttlerBody = JSON.stringify({
      statusCode: 429,
      message: 'ThrottlerException: Too Many Requests',
    })
    global.fetch = jest.fn().mockResolvedValue({
      status: 429,
      headers: new Map([['content-type', 'application/json']]),
      text: jest.fn().mockResolvedValue(throttlerBody),
    } as any)

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      query: { path: ['deliveries'] },
      url: '/api/partner-proxy/deliveries',
      cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
      body: { quoteId: 'q-1' },
      remoteAddress: '1.2.3.4',
    })

    await handler(req, res)

    expect(resState.statusCode).toBe(429)
    expect(resState.sentText).toBe(throttlerBody)
    expect(resState.headers['set-cookie']).toBeUndefined()
  })

  describe('X-Server-Date header forwarding (row 248, review fixes)', () => {
    const BACKEND_DATE = 'Sat, 12 Dec 2026 12:10:00 GMT'

    it('copies the backend Date header into X-Server-Date on a backend 200 response', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        status: 200,
        headers: new Map([
          ['content-type', 'application/json'],
          ['date', BACKEND_DATE],
        ]),
        text: jest.fn().mockResolvedValue(JSON.stringify({ result: { items: [] } })),
      } as any)

      const { req, res, resState } = createMockReqRes({
        method: 'GET',
        query: { path: ['deliveries'] },
        url: '/api/partner-proxy/deliveries',
        cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
      })

      await handler(req, res)

      expect(resState.statusCode).toBe(200)
      expect(resState.headers['x-server-date']).toBe(BACKEND_DATE)
      // Proxy does not overwrite Date; Node stamps its own Date on the wire.
      expect(resState.headers['date']).toBeUndefined()
    })

    it('copies the backend Date header into X-Server-Date on backend error answers too (401, 409)', async () => {
      for (const status of [401, 409]) {
        global.fetch = jest.fn().mockResolvedValue({
          status,
          headers: new Map([
            ['content-type', 'application/json'],
            ['date', BACKEND_DATE],
          ]),
          text: jest.fn().mockResolvedValue(JSON.stringify({ message: 'Refused by backend' })),
        } as any)

        const { req, res, resState } = createMockReqRes({
          method: 'POST',
          query: { path: ['deliveries', 'del-1', 'ready-delay'] },
          url: '/api/partner-proxy/deliveries/del-1/ready-delay',
          cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
          body: { minutes: 10 },
        })

        await handler(req, res)

        expect(resState.statusCode).toBe(status)
        expect(resState.headers['x-server-date']).toBe(BACKEND_DATE)
      }
    })

    it('sets no X-Server-Date when the backend answer has no Date header', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        status: 200,
        headers: new Map([['content-type', 'application/json']]),
        text: jest.fn().mockResolvedValue(JSON.stringify({ result: {} })),
      } as any)

      const { req, res, resState } = createMockReqRes({
        method: 'GET',
        query: { path: ['deliveries'] },
        url: '/api/partner-proxy/deliveries',
        cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
      })

      await handler(req, res)

      expect(resState.statusCode).toBe(200)
      expect(resState.headers['x-server-date']).toBeUndefined()
    })

    it('carries no X-Server-Date on proxy-generated 401 (no cookie), 400 (bad path), 405 (method), and 502 (backend down)', async () => {
      // 405 Method Not Allowed
      {
        const { req, res, resState } = createMockReqRes({ method: 'OPTIONS' })
        await handler(req, res)
        expect(resState.statusCode).toBe(405)
        expect(resState.headers['x-server-date']).toBeUndefined()
      }

      // 400 Bad Request (path traversal)
      {
        const { req, res, resState } = createMockReqRes({
          method: 'GET',
          query: { path: ['..', 'admin'] },
        })
        await handler(req, res)
        expect(resState.statusCode).toBe(400)
        expect(resState.headers['x-server-date']).toBeUndefined()
      }

      // 401 Unauthorized (missing session cookie)
      {
        const { req, res, resState } = createMockReqRes({
          method: 'GET',
          query: { path: ['deliveries'] },
          cookies: {},
        })
        await handler(req, res)
        expect(resState.statusCode).toBe(401)
        expect(resState.headers['x-server-date']).toBeUndefined()
      }

      // 502 Bad Gateway (backend unreachable)
      {
        global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'))
        const { req, res, resState } = createMockReqRes({
          method: 'GET',
          query: { path: ['deliveries'] },
          url: '/api/partner-proxy/deliveries',
          cookies: { [PARTNER_SESSION_COOKIE]: 'COOKIE_ACCESS_TOKEN' },
        })
        await handler(req, res)
        expect(resState.statusCode).toBe(502)
        expect(resState.headers['x-server-date']).toBeUndefined()
      }
    })
  })
})

describe('forwardedBody helper', () => {
  it('returns undefined for GET, DELETE, and HEAD', () => {
    expect(forwardedBody('GET', { key: 'val' })).toBeUndefined()
    expect(forwardedBody('DELETE', { key: 'val' })).toBeUndefined()
    expect(forwardedBody('HEAD', { key: 'val' })).toBeUndefined()
    expect(forwardedBody(undefined, { key: 'val' })).toBeUndefined()
  })

  it('returns undefined for POST with empty object, empty string, null, or undefined', () => {
    expect(forwardedBody('POST', {})).toBeUndefined()
    expect(forwardedBody('POST', '')).toBeUndefined()
    expect(forwardedBody('POST', null)).toBeUndefined()
    expect(forwardedBody('POST', undefined)).toBeUndefined()
  })

  it('returns JSON string for POST, PATCH, and PUT with a real body', () => {
    const payload = { name: 'Maria Papadopoulou', phone: '+306912345678' }
    expect(forwardedBody('POST', payload)).toBe(JSON.stringify(payload))
    expect(forwardedBody('PATCH', payload)).toBe(JSON.stringify(payload))
    expect(forwardedBody('PUT', payload)).toBe(JSON.stringify(payload))

    // String body is forwarded as string
    expect(forwardedBody('POST', '{"raw":"json"}')).toBe('{"raw":"json"}')
    // Array body is preserved as JSON
    expect(forwardedBody('POST', [1, 2, 3])).toBe('[1,2,3]')
  })
})
