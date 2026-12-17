import type { NextApiRequest, NextApiResponse } from 'next'
import handler from '../../pages/api/privacy-notice'

// Spec 0078 (AC-25): the route that reads the restaurants' notice for the browser. The tests import the handler and
// call it with a small fake request and response; the route file itself must stay under src/pages.

type FakeRes = NextApiResponse & { statusCode: number; body: unknown; headers: Record<string, string> }

function makeRes(): FakeRes {
  const res: any = { statusCode: 0, body: undefined, headers: {} }
  res.setHeader = (name: string, value: string) => {
    res.headers[name] = value
    return res
  }
  res.status = (code: number) => {
    res.statusCode = code
    return res
  }
  res.json = (body: unknown) => {
    res.body = body
    return res
  }
  return res as FakeRes
}

function makeReq(over: Record<string, unknown> = {}): NextApiRequest {
  return {
    method: 'GET',
    query: {},
    headers: {},
    socket: { remoteAddress: '203.0.113.9' },
    ...over,
  } as unknown as NextApiRequest
}

// A stand in for the backend's answer: { error, result } wrapped, as the real one does.
function backendAnswers(result: unknown, init: { ok?: boolean } = {}) {
  return jest.fn().mockResolvedValue({
    ok: init.ok ?? true,
    json: async () => ({ error: null, result }),
  })
}

describe('GET /api/privacy-notice (AC-25)', () => {
  const realFetch = (global as any).fetch
  const realTarget = process.env.MANUAL_REQUEST_PROXY_TARGET

  beforeEach(() => {
    process.env.MANUAL_REQUEST_PROXY_TARGET = 'http://backend.test:3000/'
  })
  afterEach(() => {
    ;(global as any).fetch = realFetch
    if (realTarget === undefined) delete process.env.MANUAL_REQUEST_PROXY_TARGET
    else process.env.MANUAL_REQUEST_PROXY_TARGET = realTarget
  })

  it.each(['POST', 'PUT', 'DELETE', 'PATCH'])('answers 405 with Allow: GET to a %s, and never calls the backend', async (method) => {
    const fetchSpy = jest.fn()
    ;(global as any).fetch = fetchSpy
    const res = makeRes()
    await handler(makeReq({ method }), res)
    expect(res.statusCode).toBe(405)
    expect(res.headers.Allow).toBe('GET')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('reads only the restaurants notice, in Greek by default, asking for JSON', async () => {
    const fetchSpy = backendAnswers({ content: '# Hi', isDraft: false, approvedAt: '2026-12-01T10:00:00.000Z' })
    ;(global as any).fetch = fetchSpy
    const res = makeRes()
    await handler(makeReq(), res)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy.mock.calls[0][0]).toBe('http://backend.test:3000/privacy/restaurants?lang=el')
    expect(fetchSpy.mock.calls[0][1].headers.Accept).toBe('application/json')
    expect(res.statusCode).toBe(200)
  })

  it.each([
    [undefined, 'el'],
    ['en', 'en'],
    ['el', 'el'],
    ['EN', 'el'],
    ['fr', 'el'],
    ['en,el', 'el'],
    [['en', 'el'], 'el'],
    ['', 'el'],
  ])('lang %p is asked of the backend as %s (English only when exactly en)', async (asked, sent) => {
    const fetchSpy = backendAnswers({ content: 'x' })
    ;(global as any).fetch = fetchSpy
    await handler(makeReq({ query: asked === undefined ? {} : { lang: asked } }), makeRes())
    expect(fetchSpy.mock.calls[0][0]).toBe(`http://backend.test:3000/privacy/restaurants?lang=${sent}`)
  })

  it('passes on the reader own address as X-Forwarded-For, after any chain already sent', async () => {
    const fetchSpy = backendAnswers({ content: 'x' })
    ;(global as any).fetch = fetchSpy
    await handler(
      makeReq({ headers: { 'x-forwarded-for': '198.51.100.7' }, socket: { remoteAddress: '::ffff:203.0.113.9' } }),
      makeRes(),
    )
    expect(fetchSpy.mock.calls[0][1].headers['X-Forwarded-For']).toBe('198.51.100.7, 203.0.113.9')
  })

  it('sends no cookie and no Authorization header upstream, even when the caller had them', async () => {
    const fetchSpy = backendAnswers({ content: 'x' })
    ;(global as any).fetch = fetchSpy
    await handler(
      makeReq({ headers: { cookie: 'oc_partner_session=secret', authorization: 'Bearer secret' } }),
      makeRes(),
    )
    const sent = Object.keys(fetchSpy.mock.calls[0][1].headers).map((k) => k.toLowerCase())
    expect(sent).not.toContain('cookie')
    expect(sent).not.toContain('authorization')
    expect(JSON.stringify(fetchSpy.mock.calls[0][1])).not.toContain('secret')
  })

  it('passes on only content, isDraft and approvedAt', async () => {
    ;(global as any).fetch = backendAnswers({
      content: '# Notice',
      isDraft: true,
      approvedAt: '2026-12-01T10:00:00.000Z',
      showVersion: 'v9',
      customerNoticeUrl: 'x',
      secret: 'nope',
    })
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ content: '# Notice', isDraft: true, approvedAt: '2026-12-01T10:00:00.000Z' })
  })

  it.each([
    ['true', true, true],
    ['the text "true"', 'true', false],
    ['1', 1, false],
    ['missing', undefined, false],
    ['false', false, false],
  ])('isDraft is true only when exactly true (%s)', async (_name, value, expected) => {
    ;(global as any).fetch = backendAnswers({ content: 'x', isDraft: value })
    const res = makeRes()
    await handler(makeReq(), res)
    expect((res.body as any).isDraft).toBe(expected)
  })

  it.each([
    ['a string', '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z'],
    ['null', null, null],
    ['missing', undefined, null],
    ['a number', 1764583200000, null],
  ])('approvedAt is a string or null (%s)', async (_name, value, expected) => {
    ;(global as any).fetch = backendAnswers({ content: 'x', approvedAt: value })
    const res = makeRes()
    await handler(makeReq(), res)
    expect((res.body as any).approvedAt).toBe(expected)
  })

  it('answers 502 when the backend answers with an error status', async () => {
    ;(global as any).fetch = backendAnswers({ content: 'x' }, { ok: false })
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res.statusCode).toBe(502)
    expect(res.body).not.toHaveProperty('content')
  })

  it('answers 502 when the body is not JSON', async () => {
    ;(global as any).fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => {
        throw new SyntaxError('Unexpected token <')
      },
    })
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res.statusCode).toBe(502)
  })

  it.each([
    ['no result', undefined],
    ['a result without content', { isDraft: false }],
    ['content that is not text', { content: 42 }],
    ['null content', { content: null }],
  ])('answers 502 for %s', async (_name, result) => {
    ;(global as any).fetch = backendAnswers(result)
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res.statusCode).toBe(502)
  })

  it('answers 502 when the backend cannot be reached (fetch throws)', async () => {
    ;(global as any).fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'))
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res.statusCode).toBe(502)
  })

  it('accepts empty text as content (a notice with an empty body is still text)', async () => {
    ;(global as any).fetch = backendAnswers({ content: '' })
    const res = makeRes()
    await handler(makeReq(), res)
    expect(res.statusCode).toBe(200)
  })
})
