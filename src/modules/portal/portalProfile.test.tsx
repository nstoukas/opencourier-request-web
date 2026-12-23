// Spec 0095 (AC-7): one read of the profile for the whole page. A change's own answer is shown at once.
import React from 'react'
import '@testing-library/jest-dom'
import { act, renderHook } from '@testing-library/react'
import { PortalProfileProvider, usePortalProfile } from './portalProfile'
import { noteServerDate, resetServerClock } from '../../utils/serverClock'
import { OPEN, PAUSED, deferred, fakePartnerBackend, makeProfile, ok, refused } from '../../test-utils/fakePartnerBackend'

let server: ReturnType<typeof fakePartnerBackend>
const originalFetch = global.fetch
const wrapper = ({ children }: { children: React.ReactNode }) => <PortalProfileProvider>{children}</PortalProfileProvider>

beforeEach(() => {
  jest.useFakeTimers()
  jest.setSystemTime(new Date('2026-12-23T10:00:00.000Z'))
  server = fakePartnerBackend()
})

afterEach(() => {
  resetServerClock()
  jest.useRealTimers()
})

afterAll(() => {
  global.fetch = originalFetch
})

const advance = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

async function read() {
  const hook = renderHook(() => usePortalProfile(), { wrapper })
  await advance(0)
  return hook
}

describe('the frame’s one read of the profile (AC-7)', () => {
  it('hands out the name and availability, and reads again every 30 seconds', async () => {
    const { result } = await read()
    expect(result.current.profile?.name).toBe('Volos Test Kitchen')
    expect(result.current.availability).toEqual(OPEN)
    expect(server.count('GET /partner/profile')).toBe(1)

    server.profile = makeProfile({ name: 'New name' })
    await advance(30_000)
    expect(server.count('GET /partner/profile')).toBe(2)
    expect(result.current.profile?.name).toBe('New name')
  })

  it('knows nothing outside the frame, and asks for nothing', () => {
    const { result } = renderHook(() => usePortalProfile())
    expect(result.current.profile).toBeUndefined()
    expect(result.current.availability).toBeUndefined()
    result.current.applyAvailability(PAUSED)
    expect(server.calls).toEqual([])
  })

  it('shows a change’s answer at once, then reads the profile again', async () => {
    const { result } = await read()
    const later = deferred<Response>()
    server.answers['GET /partner/profile'] = () => later.promise

    act(() => result.current.applyAvailability(PAUSED))

    expect(result.current.availability).toEqual(PAUSED)
    expect(server.count('GET /partner/profile')).toBe(2)
    await act(async () => later.resolve(ok(makeProfile({ availability: { ...PAUSED, busyExtraMinutes: 5 } }))))
    expect(result.current.availability?.busyExtraMinutes).toBe(5)
  })

  it('keeps the change’s answer when the read after it fails', async () => {
    const { result } = await read()
    server.answers['GET /partner/profile'] = () => refused(500, 'Boom')

    await act(async () => result.current.applyAvailability(PAUSED))
    await advance(0)

    expect(result.current.availability).toEqual(PAUSED)
    expect(result.current.profile?.name).toBe('Volos Test Kitchen')
  })

  it('drops the answer of a read that began before the change', async () => {
    const { result } = await read()
    const old = deferred<Response>()
    server.answers['GET /partner/profile'] = () => old.promise
    await advance(30_000)
    expect(server.count('GET /partner/profile')).toBe(2)

    // The read after the change fails, so only the dropped old answer could undo the change.
    server.answers['GET /partner/profile'] = () => refused(500, 'Boom')
    await act(async () => result.current.applyAvailability(PAUSED))
    await act(async () => old.resolve(ok(makeProfile({ availability: OPEN }))))
    await advance(0)

    expect(result.current.availability).toEqual(PAUSED)
  })

  it('reads again at the moment a pause runs out, not up to 30 seconds later', async () => {
    server.set({ ...PAUSED, pausedUntil: '2026-12-23T10:00:05.000Z' })
    const { result } = await read()
    expect(server.count('GET /partner/profile')).toBe(1)

    server.set(OPEN)
    await advance(4_900)
    expect(server.count('GET /partner/profile')).toBe(1)
    await advance(1_200)
    expect(server.count('GET /partner/profile')).toBe(2)
    expect(result.current.availability).toEqual(OPEN)
  })
})

// The browser's clock reads 10:01:00 when the server's reads 10:00:00. The header counts whole seconds, so the guess of
// the server's time is half a second past it: the pause below, to the server's 10:00:10, has 9.5 seconds left.
describe('the read at a pause’s end, on the server’s clock (AC-7)', () => {
  const END = '2026-12-23T10:00:10.000Z'
  const reads = () => server.count('GET /partner/profile')

  async function readPausedWithAFastClock() {
    jest.setSystemTime(new Date('2026-12-23T10:01:00.000Z'))
    noteServerDate(new Date('2026-12-23T10:00:00.000Z').toUTCString(), Date.now(), Date.now())
    server.set({ ...PAUSED, pausedUntil: END })
    const hook = await read()
    expect(reads()).toBe(1)
    return hook
  }

  it('comes a second after the server’s end and not before', async () => {
    const { result } = await readPausedWithAFastClock()
    server.set(OPEN)

    await advance(10_300)
    expect(reads()).toBe(1)
    await advance(400)
    expect(reads()).toBe(2)
    expect(result.current.availability).toEqual(OPEN)
  })

  it('is made once more about 6 seconds after the end when the answer still says paused until then', async () => {
    const { result } = await readPausedWithAFastClock()

    await advance(10_700)
    expect(reads()).toBe(2)
    expect(result.current.availability?.pausedUntil).toBe(END)

    server.set(OPEN)
    await advance(4_600) // 15.3 s
    expect(reads()).toBe(2)
    await advance(400) // 15.7 s
    expect(reads()).toBe(3)
    expect(result.current.availability).toEqual(OPEN)

    // Nothing more before the ordinary 30 second poll.
    await advance(14_000)
    expect(reads()).toBe(3)
  })

  it('is not made again when the first answer says the pause is over', async () => {
    await readPausedWithAFastClock()
    server.set(OPEN)

    await advance(10_700)
    expect(reads()).toBe(2)
    await advance(19_000) // 29.7 s, past where the second read would be and before the poll
    expect(reads()).toBe(2)
  })
})
