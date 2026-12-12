// Row 248 (F14, review fixes): manualRequestFetch updates the server clock ONLY from X-Server-Date,
// never from plain Date (which on proxy-generated 401/400/405/502 answers is the portal server's clock).
import { manualRequestFetch } from './manualRequestApi'
import { SERVER_DATE_HEADER, noteServerDate, resetServerClock, serverNow } from '../utils/serverClock'

const MINUTE_MS = 60 * 1000
const BASE_NOW_MS = Date.parse('2026-12-12T12:00:00.000Z')

// Minimal case-insensitive Headers stand-in, matching real Fetch Headers.get behavior.
function makeHeaders(entries: Record<string, string>) {
  const lower = new Map(Object.entries(entries).map(([k, v]) => [k.toLowerCase(), v]))
  return {
    get(name: string) {
      return lower.get(name.toLowerCase()) ?? null
    },
  }
}

describe('manualRequestFetch server clock handling (row 248)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.resetAllMocks()
    jest.useFakeTimers()
    jest.setSystemTime(BASE_NOW_MS)
    resetServerClock()
  })

  afterEach(() => {
    resetServerClock()
    jest.useRealTimers()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('updates serverNow from X-Server-Date on a backend 200 answer (10 minutes off browser clock)', async () => {
    const serverHeader = new Date(BASE_NOW_MS + 10 * MINUTE_MS).toUTCString()
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: makeHeaders({
        [SERVER_DATE_HEADER]: serverHeader,
        // Even if plain Date differs, X-Server-Date is what counts.
        Date: new Date(BASE_NOW_MS).toUTCString(),
      }),
      text: jest.fn().mockResolvedValue(JSON.stringify({ result: { ok: true } })),
    } as any)

    await manualRequestFetch('/deliveries')

    expect(serverNow()).toBe(BASE_NOW_MS + 10 * MINUTE_MS + 500)
  })

  it('updates serverNow from X-Server-Date on a backend refusal (e.g. 409)', async () => {
    const serverHeader = new Date(BASE_NOW_MS - 10 * MINUTE_MS).toUTCString()
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 409,
      headers: makeHeaders({ [SERVER_DATE_HEADER]: serverHeader }),
      json: jest.fn().mockResolvedValue({ message: 'Too late' }),
    } as any)

    await expect(manualRequestFetch('/deliveries/del-1/ready-delay', { method: 'POST' })).rejects.toThrow('Too late')

    expect(serverNow()).toBe(BASE_NOW_MS - 10 * MINUTE_MS + 500)
  })

  it.each([400, 401, 405, 502])(
    'ignores plain Date and leaves the offset unchanged when a proxy-origin %i response carries no X-Server-Date',
    async (status) => {
      // First establish a known offset from a real backend answer (+10 min).
      const backendDate = new Date(BASE_NOW_MS + 10 * MINUTE_MS).toUTCString()
      noteServerDate(backendDate, BASE_NOW_MS, BASE_NOW_MS)
      const offsetBefore = serverNow()

      // A proxy-generated error carries plain Date (e.g. portal server clock, 20 min off) and NO X-Server-Date.
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status,
        headers: makeHeaders({ Date: new Date(BASE_NOW_MS - 20 * MINUTE_MS).toUTCString() }),
        json: jest.fn().mockResolvedValue({ message: 'Proxy error' }),
      } as any)

      await expect(manualRequestFetch('/deliveries')).rejects.toThrow()

      expect(serverNow()).toBe(offsetBefore)
    },
  )

  it('does not read plain Date even before any X-Server-Date has arrived', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: makeHeaders({ Date: new Date(BASE_NOW_MS + 10 * MINUTE_MS).toUTCString() }),
      text: jest.fn().mockResolvedValue(JSON.stringify({ result: {} })),
    } as any)

    await manualRequestFetch('/deliveries')

    // Without X-Server-Date, offset stays 0 (browser clock).
    expect(serverNow()).toBe(BASE_NOW_MS)
  })

  it('handles a stand-in response with no headers object without throwing', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: jest.fn().mockResolvedValue(JSON.stringify({ result: { id: 'del-1' } })),
    } as any)

    const data = await manualRequestFetch('/deliveries/del-1')
    expect(data).toEqual({ id: 'del-1' })
    expect(serverNow()).toBe(BASE_NOW_MS)
  })
})
