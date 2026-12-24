// Row 242 (test round F7): which name each time on the order page gets, decided by how far the order has gone.
// Written from the row's Done when, the review's request-web cases and decisions run9.50/run9.51, not from the code:
// "Picked up" only when the status (or the status a cancel came from) proves it, the estimate only while the order is
// on its way, "Delivered" only on a delivered order, otherwise "Drop off time asked".
import { deliveredAt, dropoffAskedAt, estimateShown, orderEnded, pickupProven } from './orderTimes'

// Every status the backend's partner answer can carry (its EnumDeliveryStatus), split by what each proves.
const RIDER_HAS_THE_FOOD = ['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION'] as const
const BEFORE_PICKUP = [
  'CREATED',
  'ASSIGNING_COURIER',
  'ACCEPTED',
  'DISPATCHED',
  'COURIER_ARRIVED_AT_PICKUP_LOCATION',
] as const
const ENDED = ['DROPPED_OFF', 'CANCELED', 'FAILED'] as const

describe('pickupProven (row 242, request-web)', () => {
  it.each([...RIDER_HAS_THE_FOOD, 'DROPPED_OFF'])('is proven for %s, whatever the cancel status says', (status) => {
    expect(pickupProven(status)).toBe(true)
    expect(pickupProven(status, null)).toBe(true)
    expect(pickupProven(status, 'ACCEPTED')).toBe(true)
  })

  it.each(BEFORE_PICKUP)('is not proven for %s (before pickup, or back to waiting after a reassign)', (status) => {
    expect(pickupProven(status)).toBe(false)
    expect(pickupProven(status, null)).toBe(false)
  })

  it.each(RIDER_HAS_THE_FOOD)('is proven for an order cancelled from %s', (from) => {
    expect(pickupProven('CANCELED', from)).toBe(true)
  })

  it.each([...BEFORE_PICKUP, null, undefined, ''])(
    'is not proven for an order cancelled from %p (no proof the rider had the food)',
    (from) => {
      expect(pickupProven('CANCELED', from as string | null | undefined)).toBe(false)
    },
  )

  it('is not proven for a FAILED order, even with a pickup status beside it', () => {
    expect(pickupProven('FAILED')).toBe(false)
    expect(pickupProven('FAILED', null)).toBe(false)
    // cancelledFromStatus belongs to a cancel only; a failed order never reads it as proof.
    expect(pickupProven('FAILED', 'PICKED_UP')).toBe(false)
  })

  it('a cancelled order with no cancel status is never guessed as picked up (no events means no pickup line)', () => {
    expect(pickupProven('CANCELED')).toBe(false)
  })
})

// Spec 0096 split the one drop off line in two: the delivered moment stands on its step, the asked time under More.
describe('deliveredAt and dropoffAskedAt (row 242, spec 0096)', () => {
  it('reads dropoffReadyAt as the delivered moment on a delivered order, never as the time asked', () => {
    expect(deliveredAt('DROPPED_OFF', '2026-12-13T10:40:00Z')).toBe('2026-12-13T10:40:00Z')
    expect(dropoffAskedAt('DROPPED_OFF', '2026-12-13T10:40:00Z')).toBeNull()
    expect(deliveredAt('DROPPED_OFF', null)).toBeNull()
  })

  it.each([...BEFORE_PICKUP, ...RIDER_HAS_THE_FOOD, 'CANCELED', 'FAILED'])(
    'reads it as the time asked for %s, never as delivered',
    (status) => {
      expect(dropoffAskedAt(status, '2026-12-13T11:00:00Z')).toBe('2026-12-13T11:00:00Z')
      expect(dropoffAskedAt(status, null)).toBeNull()
      expect(deliveredAt(status, '2026-12-13T11:00:00Z')).toBeNull()
    },
  )
})

describe('estimateShown (row 242, request-web)', () => {
  it.each([...BEFORE_PICKUP, ...RIDER_HAS_THE_FOOD])('shows the estimate while the order is live (%s)', (status) => {
    expect(estimateShown(status)).toBe(true)
  })

  it.each(ENDED)('hides the estimate once the order has ended (%s)', (status) => {
    expect(estimateShown(status)).toBe(false)
  })
})

describe('orderEnded (row 401)', () => {
  it.each(ENDED)('%s has ended', (status) => {
    expect(orderEnded(status)).toBe(true)
  })

  it.each([...BEFORE_PICKUP, ...RIDER_HAS_THE_FOOD])('%s has not', (status) => {
    expect(orderEnded(status)).toBe(false)
  })
})
