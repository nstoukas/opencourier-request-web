// For My Orders' tests (spec 0097): a partner backend behind `fetch` that sorts, searches, counts and pages a handful of
// orders, and a stand in for Next's router that keeps the address, so the real page, links, hook and polling run.
import React, { useMemo, useState } from 'react'
import { act } from '@testing-library/react'
// The context next/router's useRouter and next/link both read.
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime'
import { legFixture } from '../modules/legs/legFixtures'
import type { PartnerDeliveryDto } from '../modules/manual-request/types'
import { deferred, ok, refused } from './fakePartnerBackend'

export const LIST = '/manual-request/deliveries'
const ENDED = ['DROPPED_OFF', 'CANCELED', 'FAILED']

// A single order (not a leg); its code is the last six characters of `id`.
export function order(id: string, name: string, extra: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  const leg = legFixture(id, 1, { status: 'ACCEPTED', legNumber: null, legCount: null, orderReference: `ref-${id}` })
  return { ...leg, createdAt: new Date(Date.now() - 600_000).toISOString(), dropoff: { ...leg.dropoff!, dropoffName: name }, ...extra }
}

export type Asked = Record<string, string>

export function ordersBackend(orders: PartnerDeliveryDto[] = []) {
  const server = {
    orders,
    historyDays: 30 as number | undefined,
    perPage: 20,
    // What each read of the list asked, in order.
    asked: [] as Asked[],
    // Every other call, as "METHOD /path", with its body.
    calls: [] as { key: string; body: unknown }[],
    // A list read this says true for is answered only when `release` is called.
    holdIf: null as null | ((asked: Asked) => boolean),
    held: [] as { asked: Asked; release: () => void }[],
    async release() {
      await act(async () => {
        server.held.splice(0).forEach((one) => one.release())
      })
    },
    signedIn: true,
    // A list read this says true for is refused.
    failIf: null as null | ((asked: Asked) => boolean),
    // What the read of an order's boxes does: answers, is refused, or waits for `releaseLegs`.
    legsRead: 'answers' as 'answers' | 'fails' | 'held',
    heldLegs: [] as (() => void)[],
    async releaseLegs() {
      await act(async () => {
        server.heldLegs.splice(0).forEach((release) => release())
      })
    },
  }

  const answerFor = (asked: Asked) => {
    const found = server.orders.filter((o) => {
      const text = (asked.search ?? '').toLowerCase().replace(/^#/, '')
      return !text || o.dropoff!.dropoffName!.toLowerCase().includes(text) || o.id.endsWith(text)
    })
    const open = found.filter((o) => !ENDED.includes(o.status))
    const ended = found.filter((o) => ENDED.includes(o.status))
    const rows = asked.state === 'ended' ? ended : open
    const page = Number(asked.page ?? 1)
    const totalPages = Math.ceil(rows.length / server.perPage)
    return ok({
      data: rows.slice((page - 1) * server.perPage, page * server.perPage),
      counts: { open: open.length, ended: ended.length },
      historyDays: server.historyDays,
      pagination: {
        currentPage: page,
        totalPages,
        prevPage: page > 1 ? page - 1 : null,
        nextPage: page < totalPages ? page + 1 : null,
      },
    })
  }

  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    const [path = '', query] = String(url).replace('/api/partner-proxy', '').split('?')
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(init.body as string) : undefined
    if (method === 'GET' && path === '/deliveries') {
      const asked = Object.fromEntries(new URLSearchParams(query))
      server.asked.push(asked)
      if (server.holdIf?.(asked)) {
        const wait = deferred<void>()
        server.held.push({ asked, release: () => wait.resolve() })
        await wait.promise
      }
      return server.failIf?.(asked) ? refused(500, '') : answerFor(asked)
    }
    server.calls.push({ key: `${method} ${path}`, body })
    const raw = (value: unknown) => ({ ok: true, status: 200, json: async () => value }) as unknown as Response
    if (path === '/api/partner-auth/session') return raw({ signedIn: server.signedIn, email: 'kitchen@example.test' })
    if (path === '/api/partner-auth/logout') {
      server.signedIn = false
      return raw({})
    }
    if (path === '/api/partner-auth/login') {
      server.signedIn = true
      return raw({ email: 'kitchen@example.test', language: null })
    }
    if (/^\/deliveries\/[^/]+\/order-legs$/.test(path)) {
      if (server.legsRead === 'fails') return refused(500, '')
      if (server.legsRead === 'held') {
        const wait = deferred<void>()
        server.heldLegs.push(() => wait.resolve())
        await wait.promise
      }
      return ok({ legs: server.orders.filter((o) => o.legCount), missingLegNumbers: [] })
    }
    const [, id, verb] = /^\/deliveries\/([^/]+)(\/cancel)?$/.exec(path) ?? []
    const found = server.orders.find((o) => o.id === id)
    if (found && method === 'POST' && verb) {
      found.status = 'CANCELED'
      return ok(found)
    }
    if (found && method === 'GET') return ok(found)
    if (path === '/partner/profile') return ok({ name: 'Volos Test Kitchen', availability: undefined })
    if (path === '/dispatch-state') return ok({ current: null, next: null })
    return ok([])
  }) as unknown as typeof fetch

  return server
}

// Lets timers and promises run for this long (fake timers).
export const tick = (ms = 0) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })

export function fakeRouter(start: string = LIST) {
  const router = {
    at: start,
    // Every address a link or the code went to.
    visited: [] as string[],
    go: (_to: string) => {},
  }
  function Provider({ children }: { children: React.ReactNode }) {
    const [at, setAt] = useState(router.at)
    router.go = (to) => {
      router.at = to
      router.visited.push(to)
      setAt(to)
    }
    const value = useMemo(() => {
      const [path = '', query] = at.split('?')
      const id = /^\/manual-request\/([^/]+)\/status$/.exec(path)?.[1]
      const to = async (href: unknown) => {
        router.go(String(href))
        return true
      }
      return {
        pathname: id ? '/manual-request/[deliveryId]/status' : path,
        asPath: at,
        query: { ...Object.fromEntries(new URLSearchParams(query)), ...(id ? { deliveryId: id } : {}) },
        isReady: true,
        basePath: '',
        push: to,
        replace: to,
        prefetch: async () => undefined,
        events: { on: () => undefined, off: () => undefined, emit: () => undefined },
      }
    }, [at])
    // `as never`: the page and its links use only these parts of Next's router.
    return <RouterContext.Provider value={value as never}>{children}</RouterContext.Provider>
  }
  return { router, Provider }
}
