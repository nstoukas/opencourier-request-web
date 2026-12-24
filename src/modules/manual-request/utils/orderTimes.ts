// Row 242: what the order's time fields hold depends on how far the order has gone, because the backend
// reuses two of them (its delivery-event.service.ts, the PICKED_UP and DROPPED_OFF cases):
// - `pickupReadyAt` is the ready time asked when the order was sent, until the rider picks the food up;
//   from then on it is the pickup moment.
// - `dropoffReadyAt` is a drop off time sent with the order (usually none), until the rider delivers;
//   from then on it is the delivered moment.
// - `dropoffEta` is the current estimated delivery time: the ready time plus the route minutes before
//   pickup, the pickup moment plus the route minutes after it (the backend keeps it current since row 242).
// The labels match adminweb's (its `deliveryTimes.ts`).

// The statuses in which the rider has the food, as the backend spells them (this repo has no status enum).
// `: string[]` lets `.includes` take the plain string the API sends.
export const PICKED_UP_STATUSES: string[] = ['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION']

// An order that is over: nothing is on its way any more, so there is no estimate to show.
const ENDED_STATUSES: string[] = ['DROPPED_OFF', 'CANCELED', 'FAILED']

// Did a rider pick the food up? The server says so in `foodLeftShop` (row 348), which also holds for an order an admin
// gave to another rider after its pickup. An older server sends no such field; then only "yes" can be proved, by the
// status, or for a cancelled order by the status it was cancelled from, and false means "not proved".
export function pickupProven(status: string, cancelledFromStatus?: string | null, foodLeftShop?: boolean): boolean {
  if (foodLeftShop) return true
  if (status === 'DROPPED_OFF' || PICKED_UP_STATUSES.includes(status)) return true
  return status === 'CANCELED' && !!cancelledFromStatus && PICKED_UP_STATUSES.includes(cancelledFromStatus)
}

// `dropoffReadyAt` split by what it holds. Nothing leaves DROPPED_OFF, so the status alone answers. Null: not known.
export function deliveredAt(status: string, dropoffReadyAt: string | null | undefined): string | null {
  return status === 'DROPPED_OFF' ? dropoffReadyAt ?? null : null
}

export function dropoffAskedAt(status: string, dropoffReadyAt: string | null | undefined): string | null {
  return status === 'DROPPED_OFF' ? null : dropoffReadyAt ?? null
}

// Is the order over (delivered, cancelled or failed)?
export function orderEnded(status: string): boolean {
  return ENDED_STATUSES.includes(status)
}

// The estimated delivery time is shown only while the order is on its way to being delivered.
export function estimateShown(status: string): boolean {
  return !orderEnded(status)
}
