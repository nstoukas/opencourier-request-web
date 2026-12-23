// Spec 0095 (AC-7): one read of the profile for the whole page. A change's own answer is shown at once.
import React from 'react'
import '@testing-library/jest-dom'
import { act, renderHook } from '@testing-library/react'
import { PortalProfileProvider, usePortalProfile } from './portalProfile'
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
