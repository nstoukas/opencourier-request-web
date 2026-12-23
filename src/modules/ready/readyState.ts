// Spec 0023: what the restaurant may do about an order's ready time, from the partner API's own fields.

// The statuses in which the ready time can still move or be marked: before the rider has the food.
// The same list as the backend's READY_ACTION_STATUSES (src/domains/delivery/ready-signals.ts).
export const READY_ACTION_STATUSES: readonly string[] = [
  'CREATED',
  'ASSIGNING_COURIER',
  'ACCEPTED',
  'DISPATCHED',
  'COURIER_ARRIVED_AT_PICKUP_LOCATION',
]

export const READY_DELAY_OPTIONS = [5, 10, 15] as const

// Row 248 (F14): the latest a ready time may be, counted from when the order was placed. The same number as
// the backend's MAX_READY_AFTER_CREATION_MINUTES (src/domains/delivery/ready-signals.ts): change both together,
// or a button shows that the server refuses (or one that would work hides).
export const MAX_READY_AFTER_CREATION_MINUTES = 180

const MINUTE_MS = 60 * 1000

export type ReadyFields = {
  status: string
  readyAt: string | null
  foodReadyAt: string | null
  // When the order was placed (row 248). Optional (`?`) so a caller that has none still works: then no delay
  // is hidden, and the server's refusal says why as before.
  createdAt?: string | null
  // Row 348: the food was picked up, even if the order looks for another rider now. Absent from an older server.
  foodLeftShop?: boolean
}

// 'actions': show the ready time and the four buttons; 'ready': "Food ready at …", no buttons;
// 'none': nothing to press (picked up, ended, or an order made before ready times existed).
export function readyView(order: ReadyFields): 'actions' | 'ready' | 'none' {
  if (order.foodReadyAt) return 'ready'
  // An order made before ready times existed has none to move (spec 0023, AC-7's rule on the phone).
  if (!order.readyAt) return 'none'
  if (order.foodLeftShop || !READY_ACTION_STATUSES.includes(order.status)) return 'none'
  return 'actions'
}

// Row 248 (F14): whether "+minutes" would pass the backend's guard, by the backend's own rule: the delay counts
// from the later of the current ready time and now (`delayedReadyAt`), and may land at most
// MAX_READY_AFTER_CREATION_MINUTES after the order was placed (`pastReadyLimit`, both in the backend's
// src/domains/delivery/ready-signals.ts). `nowMs` must be the server's clock (`serverNow`), as the backend
// counts "now" on its own clock.
export function delayAllowed(order: ReadyFields, minutes: number, nowMs: number): boolean {
  if (!order.createdAt) return true
  const createdMs = Date.parse(order.createdAt)
  if (Number.isNaN(createdMs)) return true
  const readyMs = order.readyAt ? Date.parse(order.readyAt) : Number.NaN
  // A missing ready time counts from now alone, as the backend does.
  const fromMs = Number.isNaN(readyMs) ? nowMs : Math.max(readyMs, nowMs)
  return fromMs + minutes * MINUTE_MS <= createdMs + MAX_READY_AFTER_CREATION_MINUTES * MINUTE_MS
}

// The delays to show now: the ones the backend would still take.
export function allowedDelays(order: ReadyFields, nowMs: number): number[] {
  return READY_DELAY_OPTIONS.filter((minutes) => delayAllowed(order, minutes, nowMs))
}

// When the next shown delay stops being allowed, on the server's clock, or null when none will (none is
// shown, or the order has no placed time). Only "now" moves, so "+minutes" ends when now + minutes passes
// the limit. The page sets a timer for it, so a button goes away when it would start being refused.
export function nextDelayCutMs(order: ReadyFields, nowMs: number): number | null {
  if (!order.createdAt) return null
  const limitMs = Date.parse(order.createdAt) + MAX_READY_AFTER_CREATION_MINUTES * MINUTE_MS
  if (Number.isNaN(limitMs)) return null
  const cuts = allowedDelays(order, nowMs).map((minutes) => limitMs - minutes * MINUTE_MS)
  // The largest delay is shown last and goes first: its cut is the earliest.
  return cuts.length > 0 ? Math.min(...cuts) : null
}
