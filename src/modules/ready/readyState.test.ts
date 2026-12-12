// Spec 0023 (AC-8) & Row 248 (F14): which view and which delay buttons an order gets, from its status and times alone.
import {
  MAX_READY_AFTER_CREATION_MINUTES,
  READY_ACTION_STATUSES,
  READY_DELAY_OPTIONS,
  allowedDelays,
  delayAllowed,
  nextDelayCutMs,
  readyView,
} from './readyState'

describe('readyState (spec 0023, AC-8)', () => {
  const READY_AT = '2026-11-03T12:32:00.000Z'
  const FOOD_READY_AT = '2026-11-03T12:30:00.000Z'

  it('READY_ACTION_STATUSES is exactly the pre pickup set of the spec', () => {
    expect([...READY_ACTION_STATUSES].sort()).toEqual(
      ['ACCEPTED', 'ASSIGNING_COURIER', 'COURIER_ARRIVED_AT_PICKUP_LOCATION', 'CREATED', 'DISPATCHED'].sort(),
    )
  })

  it('the delay buttons are +5, +10 and +15 only', () => {
    expect([...READY_DELAY_OPTIONS]).toEqual([5, 10, 15])
  })

  it.each([...READY_ACTION_STATUSES])('%s with a ready time and no food ready: actions', (status) => {
    expect(readyView({ status, readyAt: READY_AT, foodReadyAt: null })).toBe('actions')
  })

  it.each([...READY_ACTION_STATUSES])('%s with food ready set: ready, no buttons', (status) => {
    expect(readyView({ status, readyAt: READY_AT, foodReadyAt: FOOD_READY_AT })).toBe('ready')
  })

  it.each([...READY_ACTION_STATUSES])(
    '%s with no ready time and no food ready (an order from before ready times): none',
    (status) => {
      expect(readyView({ status, readyAt: null, foodReadyAt: null })).toBe('none')
    },
  )

  it.each(['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION', 'DROPPED_OFF', 'CANCELED', 'FAILED'])(
    '%s (picked up or ended) with no food ready: none',
    (status) => {
      expect(readyView({ status, readyAt: READY_AT, foodReadyAt: null })).toBe('none')
      expect(readyView({ status, readyAt: null, foodReadyAt: null })).toBe('none')
    },
  )
})

describe('delay limit rule (row 248, F14)', () => {
  const MINUTE_MS = 60 * 1000
  const CREATED_MS = Date.parse('2026-12-12T10:00:00.000Z')
  const CREATED_AT = new Date(CREATED_MS).toISOString()
  // Backend rule (ready-signals.ts): at most 180 minutes after createdAt.
  const LIMIT_MS = CREATED_MS + 180 * MINUTE_MS

  const baseOrder = {
    status: 'ACCEPTED',
    readyAt: new Date(CREATED_MS + 15 * MINUTE_MS).toISOString(),
    foodReadyAt: null,
    createdAt: CREATED_AT,
  }

  it('MAX_READY_AFTER_CREATION_MINUTES matches the backend guard (180 minutes)', () => {
    expect(MAX_READY_AFTER_CREATION_MINUTES).toBe(180)
  })

  describe('delayAllowed', () => {
    it('allows a delay landing exactly on createdAt + 180 min, and refuses 1 ms past', () => {
      // Ready time in the past: delay counts from now.
      const exactEdgeNowMs = LIMIT_MS - 10 * MINUTE_MS
      expect(delayAllowed(baseOrder, 10, exactEdgeNowMs)).toBe(true)
      expect(delayAllowed(baseOrder, 10, exactEdgeNowMs + 1)).toBe(false)
    })

    it('when readyAt is in the past, counts from now (not from the past readyAt)', () => {
      // readyAt is at +15 min (so readyAt + 15 min = +30 min, well inside 180 min),
      // but now is at +170 min (so now + 15 min = +185 min, past 180 min).
      const nowMs = CREATED_MS + 170 * MINUTE_MS
      expect(delayAllowed(baseOrder, 15, nowMs)).toBe(false)
      expect(delayAllowed(baseOrder, 10, nowMs)).toBe(true)
      expect(delayAllowed(baseOrder, 5, nowMs)).toBe(true)
    })

    it('when readyAt is in the future, counts from readyAt (not from now)', () => {
      // now is only +10 min after creation, but readyAt was already pushed to +170 min.
      const orderWithFutureReady = {
        ...baseOrder,
        readyAt: new Date(CREATED_MS + 170 * MINUTE_MS).toISOString(),
      }
      const nowMs = CREATED_MS + 10 * MINUTE_MS
      expect(delayAllowed(orderWithFutureReady, 15, nowMs)).toBe(false)
      expect(delayAllowed(orderWithFutureReady, 10, nowMs)).toBe(true)
      expect(delayAllowed(orderWithFutureReady, 5, nowMs)).toBe(true)
    })

    it('when readyAt is in the future at exact edge, allows exact 180 min and refuses 1 ms past', () => {
      const nowMs = CREATED_MS + 10 * MINUTE_MS
      const exactReady = new Date(LIMIT_MS - 5 * MINUTE_MS).toISOString()
      const oneMsPastReady = new Date(LIMIT_MS - 5 * MINUTE_MS + 1).toISOString()

      expect(delayAllowed({ ...baseOrder, readyAt: exactReady }, 5, nowMs)).toBe(true)
      expect(delayAllowed({ ...baseOrder, readyAt: oneMsPastReady }, 5, nowMs)).toBe(false)
    })

    it('when readyAt is missing or unparseable, counts from now', () => {
      const noReady = { ...baseOrder, readyAt: null }
      const badReady = { ...baseOrder, readyAt: 'not-a-date' }
      const nowMs = CREATED_MS + 172 * MINUTE_MS // 8 minutes left

      expect(delayAllowed(noReady, 5, nowMs)).toBe(true)
      expect(delayAllowed(noReady, 10, nowMs)).toBe(false)
      expect(delayAllowed(badReady, 5, nowMs)).toBe(true)
      expect(delayAllowed(badReady, 10, nowMs)).toBe(false)
    })

    it('when createdAt is absent, null, or unparseable, allows all delays so the server remains the authority', () => {
      const veryLateNowMs = CREATED_MS + 500 * MINUTE_MS
      expect(delayAllowed({ status: 'ACCEPTED', readyAt: baseOrder.readyAt, foodReadyAt: null }, 15, veryLateNowMs)).toBe(true)
      expect(delayAllowed({ ...baseOrder, createdAt: null }, 15, veryLateNowMs)).toBe(true)
      expect(delayAllowed({ ...baseOrder, createdAt: 'not-a-date' }, 15, veryLateNowMs)).toBe(true)
    })
  })

  describe('allowedDelays', () => {
    it('returns [5, 10, 15] for a fresh order', () => {
      expect(allowedDelays(baseOrder, CREATED_MS + 10 * MINUTE_MS)).toEqual([5, 10, 15])
    })

    it('drops delays that would cross 180 min as time approaches the limit', () => {
      // 15 min left (exact): all three allowed.
      expect(allowedDelays(baseOrder, LIMIT_MS - 15 * MINUTE_MS)).toEqual([5, 10, 15])
      // 1 ms past the +15 cut: only +5 and +10 left.
      expect(allowedDelays(baseOrder, LIMIT_MS - 15 * MINUTE_MS + 1)).toEqual([5, 10])
      // 10 min left (exact): +5 and +10 left.
      expect(allowedDelays(baseOrder, LIMIT_MS - 10 * MINUTE_MS)).toEqual([5, 10])
      // 1 ms past the +10 cut: only +5 left.
      expect(allowedDelays(baseOrder, LIMIT_MS - 10 * MINUTE_MS + 1)).toEqual([5])
      // 5 min left (exact): +5 left.
      expect(allowedDelays(baseOrder, LIMIT_MS - 5 * MINUTE_MS)).toEqual([5])
      // 1 ms past the +5 cut: none left.
      expect(allowedDelays(baseOrder, LIMIT_MS - 5 * MINUTE_MS + 1)).toEqual([])
      // Well over 3 hours old: none left.
      expect(allowedDelays(baseOrder, LIMIT_MS + 30 * MINUTE_MS)).toEqual([])
    })

    it('returns all three when createdAt is omitted', () => {
      expect(allowedDelays({ status: 'ACCEPTED', readyAt: baseOrder.readyAt, foodReadyAt: null }, LIMIT_MS + 60 * MINUTE_MS)).toEqual([
        5, 10, 15,
      ])
    })
  })

  describe('nextDelayCutMs', () => {
    it('returns when the largest currently allowed delay stops passing', () => {
      // All three allowed -> +15 stops first, at limit - 15 min.
      expect(nextDelayCutMs(baseOrder, CREATED_MS + 10 * MINUTE_MS)).toBe(LIMIT_MS - 15 * MINUTE_MS)
      // Only +5 and +10 allowed -> +10 stops next, at limit - 10 min.
      expect(nextDelayCutMs(baseOrder, LIMIT_MS - 12 * MINUTE_MS)).toBe(LIMIT_MS - 10 * MINUTE_MS)
      // Only +5 allowed -> +5 stops last, at limit - 5 min.
      expect(nextDelayCutMs(baseOrder, LIMIT_MS - 7 * MINUTE_MS)).toBe(LIMIT_MS - 5 * MINUTE_MS)
    })

    it('returns the exact cut even when readyAt is in the future (cut is never before readyAt)', () => {
      const orderWithFutureReady = {
        ...baseOrder,
        readyAt: new Date(LIMIT_MS - 10 * MINUTE_MS).toISOString(),
      }
      // At now = created + 10 min, allowed delays are [5, 10]; +10 ends at limit - 10 min.
      expect(nextDelayCutMs(orderWithFutureReady, CREATED_MS + 10 * MINUTE_MS)).toBe(LIMIT_MS - 10 * MINUTE_MS)
    })

    it('returns null when no delays remain, or when createdAt is missing or unparseable', () => {
      expect(nextDelayCutMs(baseOrder, LIMIT_MS - 4 * MINUTE_MS)).toBeNull()
      expect(nextDelayCutMs(baseOrder, LIMIT_MS + 10 * MINUTE_MS)).toBeNull()
      expect(nextDelayCutMs({ status: 'ACCEPTED', readyAt: baseOrder.readyAt, foodReadyAt: null }, CREATED_MS)).toBeNull()
      expect(nextDelayCutMs({ ...baseOrder, createdAt: null }, CREATED_MS)).toBeNull()
      expect(nextDelayCutMs({ ...baseOrder, createdAt: 'not-a-date' }, CREATED_MS)).toBeNull()
    })
  })
})
