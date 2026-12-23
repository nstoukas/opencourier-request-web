// A stand in for the partner proxy, for tests that run the portal's real fetch code: only `fetch` is replaced. It keeps
// the restaurant's profile and dispatch state, answers the availability changes the way the backend does (with the new
// availability), and records every call.
import type { PartnerAvailability, PartnerProfileDto } from '../modules/manual-request/types'

export const OPEN: PartnerAvailability = {
  busyExtraMinutes: null,
  pausedUntil: null,
  disabledAt: null,
  disabledReason: null,
  acceptingOrders: true,
  notAcceptingReason: null,
}

export const PAUSED: PartnerAvailability = {
  ...OPEN,
  pausedUntil: '2099-01-01T19:30:00.000Z',
  acceptingOrders: false,
  notAcceptingReason: 'Ordering is paused until 21:30.',
}

export const DISABLED: PartnerAvailability = {
  ...OPEN,
  disabledAt: '2026-11-09T10:00:00.000Z',
  disabledReason: 'Audit',
  acceptingOrders: false,
  notAcceptingReason: 'The co-op has disabled this restaurant: Audit',
}

export const STOP = {
  reason: 'HEAT',
  startsAt: '2026-11-01T10:00:00.000Z',
  endsAt: '2026-11-01T15:00:00.000Z',
  message: 'Delivery is stopped until 17:00 (heat).',
}

export function makeProfile(overrides: Partial<PartnerProfileDto> = {}): PartnerProfileDto {
  return {
    name: 'Volos Test Kitchen',
    phoneNumber: '+302421012345',
    pickupAddress: {
      street: 'Ermou',
      houseNumber: '120',
      city: 'Volos',
      state: 'Thessaly',
      zipCode: '38221',
      countryCode: 'GR',
      latitude: 39.3628,
      longitude: 22.9435,
      formattedAddress: 'Ermou 120, Volos, 38221, GR',
    },
    availability: OPEN,
    ...overrides,
  }
}

export function ok(result: unknown): Response {
  const body = { error: false, result }
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as unknown as Response
}

export function refused(statusCode: number, message: string, extra: Record<string, unknown> = {}): Response {
  const body = { error: true, result: [{ message, statusCode, ...extra }] }
  return {
    ok: false,
    status: statusCode,
    statusText: 'Refused',
    text: async () => JSON.stringify(body),
    json: async () => body,
  } as unknown as Response
}

export function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

type Answer = () => Response | Promise<Response>

export function fakePartnerBackend() {
  const server = {
    profile: makeProfile(),
    dispatch: { current: null as unknown, next: null as unknown },
    // Every call, as "METHOD /path", and the JSON body it sent.
    calls: [] as { key: string; body: any }[],
    // A test's own answer for one "METHOD /path", in place of the usual one.
    answers: {} as Record<string, Answer>,
    count(key: string) {
      return server.calls.filter((call) => call.key === key).length
    },
    sent(key: string) {
      return server.calls.filter((call) => call.key === key).map((call) => call.body)
    },
    set(availability: PartnerAvailability) {
      server.profile = { ...server.profile, availability }
    },
  }

  const change = (next: Partial<PartnerAvailability>) => {
    server.set({ ...server.profile.availability!, ...next })
    return ok(server.profile.availability)
  }

  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/api/partner-proxy', '')
    const key = `${init?.method ?? 'GET'} ${path}`
    const body = init?.body ? JSON.parse(init.body as string) : undefined
    server.calls.push({ key, body })
    const own = server.answers[key]
    if (own) return own()
    switch (key) {
      case 'GET /partner/profile':
        return ok(server.profile)
      case 'GET /dispatch-state':
        return ok(server.dispatch)
      case 'POST /partner/availability/pause':
        return change({ pausedUntil: PAUSED.pausedUntil, acceptingOrders: false, notAcceptingReason: PAUSED.notAcceptingReason })
      case 'DELETE /partner/availability/pause':
        return change({ pausedUntil: null, acceptingOrders: true, notAcceptingReason: null })
      case 'POST /partner/availability/busy':
        return change({ busyExtraMinutes: body.extraMinutes })
      case 'DELETE /partner/availability/busy':
        return change({ busyExtraMinutes: null })
      default:
        return ok({})
    }
  }) as unknown as typeof fetch

  return server
}
