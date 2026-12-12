// Row 248 (F14): tracking the backend's clock from X-Server-Date headers.
import {
  SERVER_DATE_HEADER,
  noteServerDate,
  resetServerClock,
  serverNow,
} from './serverClock'

const MINUTE_MS = 60 * 1000
const BASE_NOW_MS = Date.parse('2026-12-12T12:00:00.000Z')

describe('serverClock (row 248)', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(BASE_NOW_MS)
    resetServerClock()
  })

  afterEach(() => {
    resetServerClock()
    jest.useRealTimers()
  })

  it('uses X-Server-Date as the header name', () => {
    expect(SERVER_DATE_HEADER).toBe('X-Server-Date')
  })

  it('matches the browser clock before any server header arrives', () => {
    expect(serverNow()).toBe(BASE_NOW_MS)
  })

  it('shifts serverNow forward when X-Server-Date is 10 minutes ahead of the browser clock', () => {
    const header = new Date(BASE_NOW_MS + 10 * MINUTE_MS).toUTCString()
    // Simulated 200 ms round trip: midpoint is BASE_NOW_MS + 100 ms; header adds 500 ms for whole-second rounding.
    noteServerDate(header, BASE_NOW_MS, BASE_NOW_MS + 200)

    const expectedOffset = 10 * MINUTE_MS + 500 - 100
    expect(serverNow()).toBe(BASE_NOW_MS + expectedOffset)

    // Advancing the browser clock advances serverNow by the same amount.
    jest.advanceTimersByTime(30_000)
    expect(serverNow()).toBe(BASE_NOW_MS + 30_000 + expectedOffset)
  })

  it('shifts serverNow backward when X-Server-Date is 10 minutes behind the browser clock', () => {
    const header = new Date(BASE_NOW_MS - 10 * MINUTE_MS).toUTCString()
    noteServerDate(header, BASE_NOW_MS, BASE_NOW_MS)

    expect(serverNow()).toBe(BASE_NOW_MS - 10 * MINUTE_MS + 500)
  })

  it('leaves the existing offset unchanged when the header is missing, empty, or invalid', () => {
    const tenMinAhead = new Date(BASE_NOW_MS + 10 * MINUTE_MS).toUTCString()
    noteServerDate(tenMinAhead, BASE_NOW_MS, BASE_NOW_MS)
    const offsetNow = serverNow()

    noteServerDate(null, BASE_NOW_MS, BASE_NOW_MS)
    noteServerDate(undefined, BASE_NOW_MS, BASE_NOW_MS)
    noteServerDate('', BASE_NOW_MS, BASE_NOW_MS)
    noteServerDate('not-a-valid-date', BASE_NOW_MS, BASE_NOW_MS)

    expect(serverNow()).toBe(offsetNow)
  })

  it('resetServerClock forgets earlier offsets and returns to the browser clock', () => {
    const tenMinAhead = new Date(BASE_NOW_MS + 10 * MINUTE_MS).toUTCString()
    noteServerDate(tenMinAhead, BASE_NOW_MS, BASE_NOW_MS)
    expect(serverNow()).not.toBe(BASE_NOW_MS)

    resetServerClock()
    expect(serverNow()).toBe(BASE_NOW_MS)
  })
})
