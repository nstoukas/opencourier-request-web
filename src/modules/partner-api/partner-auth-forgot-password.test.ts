import type { NextApiRequest, NextApiResponse } from 'next'
import handler from '../../pages/api/partner-auth/forgot-password'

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

describe('/api/partner-auth/forgot-password route (Row 153)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.resetAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('forwards only email to upstream partner auth forgot-password and sets no cookie', async () => {
    const fetchSpy = jest.fn().mockResolvedValue({
      status: 202,
      text: jest.fn().mockResolvedValue(''),
      headers: new Map(),
    } as any)
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'chef@restaurant.gr', extra: 'drop-this' },
    })

    await handler(req, res)

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/auth/forgot-password'),
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'chef@restaurant.gr' }),
      }),
    )

    expect(resState.statusCode).toBe(202)
    expect(resState.headers['set-cookie']).toBeUndefined()
  })

  it('rejects GET with 405 Method Not Allowed', async () => {
    const { req, res, resState } = createMockReqRes({ method: 'GET' })
    await handler(req, res)
    expect(resState.statusCode).toBe(405)
    expect(resState.headers['allow']).toBe('POST')
  })

  it('sends X-Forwarded-For and no other new header to the backend (spec 0065, AC-5)', async () => {
    const fetchSpy = jest.fn().mockResolvedValue({
      status: 202,
      text: jest.fn().mockResolvedValue(''),
      headers: new Map(),
    } as any)
    global.fetch = fetchSpy

    const { req, res, resState } = createMockReqRes({
      method: 'POST',
      body: { email: 'chef@restaurant.gr' },
      remoteAddress: '::ffff:1.2.3.4',
      headers: {
        'x-forwarded-for': '10.0.0.5',
        'x-extra-header': 'ignore-me',
      },
    })

    await handler(req, res)

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    const [, calledInit] = fetchSpy.mock.calls[0]
    expect(calledInit.headers).toEqual({
      'Content-Type': 'application/json',
      'X-Forwarded-For': '10.0.0.5, 1.2.3.4',
    })
    expect(resState.statusCode).toBe(202)
    expect(resState.headers['set-cookie']).toBeUndefined()
  })
})
