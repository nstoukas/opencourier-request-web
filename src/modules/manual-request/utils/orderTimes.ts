// Row 242: what the order's time fields hold depends on how far the order has gone, because the backend
// reuses two of them (its delivery-event.service.ts, the PICKED_UP and DROPPED_OFF cases):
// - `pickupReadyAt` is the ready time asked when the order was sent, until the rider picks the food up;
//   from then on it is the pickup moment.
// - `dropoffReadyAt` is a drop off time sent with the order (usually none), until the rider delivers;
//   from then on it is the delivered moment.
// - `dropoffEta` is the current estimated delivery time: the ready time plus the route minutes before
//   pickup, the pickup moment plus the route minutes after it (the backend keeps it current since row 242).
// The labels match adminweb's (its `deliveryTimes.ts`).

// The statuses in which the rider has the food, as the backend spells them (this repo has no status enum; its
// `shared-types` lists event types). `: string[]` lets `.includes` take the plain string the API sends.
const PICKED_UP_STATUSES: string[] = ['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION']

// An order that is over: nothing is on its way any more, so there is no estimate to show.
const ENDED_STATUSES: string[] = ['DROPPED_OFF', 'CANCELED', 'FAILED']

// Did the rider pick the food up? Only "yes" can be proved here: by the status, or for a cancelled order by
// the status it was cancelled from. A status before pickup proves nothing, because an admin's reassign after
// pickup sends the order back to looking for a rider while `pickupReadyAt` already holds the first pickup
// moment (adminweb reads the order's events for that; the restaurant's answer has none). So false means
// "not proved", never "not picked up".
export function pickupProven(status: string, cancelledFromStatus?: string | null): boolean {
  if (status === 'DROPPED_OFF' || PICKED_UP_STATUSES.includes(status)) return true
  return status === 'CANCELED' && !!cancelledFromStatus && PICKED_UP_STATUSES.includes(cancelledFromStatus)
}

// The i18n keys under `orderPage` a time line can be named by. A union of the exact keys (a "string literal
// union"), so a misspelt one fails typecheck instead of showing the raw key on the page.
export type TimeLabelKey = 'pickedUp' | 'pickupTime' | 'dropoffAsked' | 'delivered'

// Which line a time field is shown as.
export type TimeLine = { labelKey: TimeLabelKey; value: string | null }

// The pickup time: "Picked up" once that is proved, else the neutral "Pickup time", which is true for both an
// asked ready time and an earlier pickup.
export function pickupTimeLine(pickupReadyAt: string | null, pickedUp: boolean): TimeLine {
  return { labelKey: pickedUp ? 'pickedUp' : 'pickupTime', value: pickupReadyAt }
}

// The drop off time: "Delivered" once delivered, else the drop off time asked. Nothing leaves DROPPED_OFF,
// so the status alone answers.
export function dropoffTimeLine(status: string, dropoffReadyAt: string | null): TimeLine {
  return { labelKey: status === 'DROPPED_OFF' ? 'delivered' : 'dropoffAsked', value: dropoffReadyAt }
}

// The estimated delivery time is shown only while the order is on its way to being delivered.
export function estimateShown(status: string): boolean {
  return !ENDED_STATUSES.includes(status)
}
