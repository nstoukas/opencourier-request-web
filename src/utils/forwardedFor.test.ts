import type { IncomingMessage } from 'http'
import { forwardedForHeader } from './forwardedFor'

// Helper to build a minimal Node IncomingMessage shape for header/socket tests.
function makeRequest(options: {
  remoteAddress?: string
  hasSocket?: boolean
  headers?: Record<string, string | string[] | undefined>
}): IncomingMessage {
  return {
    headers: options.headers ?? {},
    socket:
      options.hasSocket === false
        ? undefined
        : { remoteAddress: options.remoteAddress },
  } as unknown as IncomingMessage
}

describe('forwardedForHeader (spec 0065, AC-5)', () => {
  it('returns X-Forwarded-For with socket address when no incoming header is present', () => {
    const req = makeRequest({ remoteAddress: '1.2.3.4' })
    expect(forwardedForHeader(req)).toEqual({ 'X-Forwarded-For': '1.2.3.4' })
  })

  it('strips Node ::ffff: prefix from IPv4-mapped IPv6 socket addresses', () => {
    const req = makeRequest({ remoteAddress: '::ffff:1.2.3.4' })
    expect(forwardedForHeader(req)).toEqual({ 'X-Forwarded-For': '1.2.3.4' })
  })

  it('preserves pure IPv6 socket addresses unchanged', () => {
    const req = makeRequest({ remoteAddress: '2001:db8::1' })
    expect(forwardedForHeader(req)).toEqual({ 'X-Forwarded-For': '2001:db8::1' })

    const loopbackReq = makeRequest({ remoteAddress: '::1' })
    expect(forwardedForHeader(loopbackReq)).toEqual({ 'X-Forwarded-For': '::1' })
  })

  it('appends the socket address to an existing incoming X-Forwarded-For chain', () => {
    const req = makeRequest({
      remoteAddress: '1.2.3.4',
      headers: { 'x-forwarded-for': 'a, b' },
    })
    expect(forwardedForHeader(req)).toEqual({ 'X-Forwarded-For': 'a, b, 1.2.3.4' })
  })

  it('trims incoming X-Forwarded-For and strips ::ffff: when appending', () => {
    const req = makeRequest({
      remoteAddress: '::ffff:1.2.3.4',
      headers: { 'x-forwarded-for': '  10.0.0.1, 10.0.0.2  ' },
    })
    expect(forwardedForHeader(req)).toEqual({
      'X-Forwarded-For': '10.0.0.1, 10.0.0.2, 1.2.3.4',
    })
  })

  it('joins an incoming array X-Forwarded-For header before appending the socket address', () => {
    const req = makeRequest({
      remoteAddress: '1.2.3.4',
      headers: { 'x-forwarded-for': ['10.0.0.1', '10.0.0.2'] },
    })
    expect(forwardedForHeader(req)).toEqual({
      'X-Forwarded-For': '10.0.0.1, 10.0.0.2, 1.2.3.4',
    })
  })

  it('returns an empty object when socket remoteAddress is missing, even if an incoming X-Forwarded-For exists', () => {
    // Row 206 review fix: without a socket address of our own, an incoming chain could be entirely forged by the browser.
    const reqString = makeRequest({
      remoteAddress: undefined,
      headers: { 'x-forwarded-for': 'a, b' },
    })
    expect(forwardedForHeader(reqString)).toEqual({})

    const reqArray = makeRequest({
      hasSocket: false,
      headers: { 'x-forwarded-for': ['10.0.0.1', '10.0.0.2'] },
    })
    expect(forwardedForHeader(reqArray)).toEqual({})

    const reqEmptyRemote = makeRequest({
      remoteAddress: '',
      headers: { 'x-forwarded-for': '203.0.113.5' },
    })
    expect(forwardedForHeader(reqEmptyRemote)).toEqual({})
  })

  it('returns an empty object when neither socket address nor incoming header is present', () => {
    expect(forwardedForHeader(makeRequest({}))).toEqual({})
    expect(forwardedForHeader(makeRequest({ hasSocket: false }))).toEqual({})
    expect(
      forwardedForHeader(makeRequest({ headers: { 'x-forwarded-for': '   ' } })),
    ).toEqual({})
  })

  it('never forwards any other incoming request header', () => {
    const req = makeRequest({
      remoteAddress: '1.2.3.4',
      headers: {
        'x-real-ip': '9.9.9.9',
        'x-custom-header': 'untrusted',
        authorization: 'Bearer should-not-forward',
        cookie: 'oc_partner_session=secret',
      },
    })
    const result = forwardedForHeader(req)
    expect(result).toEqual({ 'X-Forwarded-For': '1.2.3.4' })
    expect(Object.keys(result)).toEqual(['X-Forwarded-For'])
  })
})
