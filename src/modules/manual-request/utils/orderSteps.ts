// Spec 0096 (AC-12, AC-13): an order's steps and the one sentence about what happens next, worked out from the delivery
// the restaurant's API sends. No component decides a step. orderTimes.ts says what each time field holds, and when.
import type { PartnerDeliveryDto } from '../types'
import { deliveredAt, pickupProven } from './orderTimes'

// done: behind us. current: where the order is now. todo: still to come. failed: where it ended without a delivery.
export type OrderStepState = 'done' | 'current' | 'todo' | 'failed'

interface OrderStep {
  // The translation key of the step's name.
  labelKey: string
  state: OrderStepState
  // Only a time a field really holds. Null means the answer does not say when.
  time: string | null
}

// `Pick` takes only the fields these functions read.
type StepFields = Pick<
  PartnerDeliveryDto,
  'status' | 'cancelledFromStatus' | 'cancelledAt' | 'createdAt' | 'pickupReadyAt' | 'dropoffReadyAt' | 'foodLeftShop'
>

// The six steps, each with the backend statuses that fold onto it.
const STEPS: { labelKey: string; statuses: string[]; timeOf?: (order: StepFields) => string | null }[] = [
  { labelKey: 'orderSteps.looking', statuses: ['CREATED', 'ASSIGNING_COURIER'], timeOf: (order) => order.createdAt ?? null },
  { labelKey: 'orderSteps.coming', statuses: ['ACCEPTED', 'DISPATCHED'] },
  { labelKey: 'orderSteps.atShop', statuses: ['COURIER_ARRIVED_AT_PICKUP_LOCATION'] },
  {
    labelKey: 'orderSteps.pickedUp',
    statuses: ['PICKED_UP', 'ON_THE_WAY'],
    // Before the pickup this field is the ready time asked, so it is shown only once the pickup is proven.
    timeOf: (order) =>
      pickupProven(order.status, order.cancelledFromStatus, order.foodLeftShop) ? order.pickupReadyAt ?? null : null,
  },
  { labelKey: 'orderSteps.atDoor', statuses: ['COURIER_ARRIVED_AT_DROPOFF_LOCATION'] },
  {
    labelKey: 'orderSteps.delivered',
    statuses: ['DROPPED_OFF'],
    timeOf: (order) => deliveredAt(order.status, order.dropoffReadyAt),
  },
]

const AT_SHOP = 2
const PICKED_UP = 3

// Which step a status folds onto, or -1 for none (missing, or a status this page does not know yet).
function stepIndexOf(status: string | null | undefined): number {
  return STEPS.findIndex((step) => step.statuses.includes(status ?? ''))
}

/**
 * Row 348: an admin gave the order to another rider after its pickup. Its status goes back to looking for a rider, or a
 * rider coming, but the food is not in the shop any more. `foodLeftShop` is absent from an older server.
 */
export function foodLeftEarlier(status: string, foodLeftShop?: boolean): boolean {
  return Boolean(foodLeftShop) && isBeforePickup(status)
}

/** The order's steps, first to last. Empty for a status this page does not know: better no steps than wrong ones. */
export function orderSteps(order: StepFields): OrderStep[] {
  if (order.status === 'CANCELED' || order.status === 'FAILED') {
    // With no status it was cancelled from, the answer does not say how far it went, so only the first step is claimed.
    // Food that left the shop got at least as far as Picked up, whatever the status said when it ended (row 348).
    const reached = Math.max(stepIndexOf(order.cancelledFromStatus), order.foodLeftShop ? PICKED_UP : 0)
    const behind = STEPS.slice(0, reached + 1).map((step) => ({
      labelKey: step.labelKey,
      state: 'done' as const,
      time: step.timeOf?.(order) ?? null,
    }))
    // A cancelled order an admin moved to Failed still holds `cancelledAt`, but that is when it was cancelled, not when
    // it failed, so Not delivered has no time.
    const end: OrderStep =
      order.status === 'CANCELED'
        ? { labelKey: 'orderSteps.cancelled', state: 'failed', time: order.cancelledAt ?? null }
        : { labelKey: 'orderSteps.notDelivered', state: 'failed', time: null }
    return [...behind, end]
  }

  // For the restaurant an order that changes rider after its pickup still stands at Picked up (row 348).
  const current = foodLeftEarlier(order.status, order.foodLeftShop) ? PICKED_UP : stepIndexOf(order.status)
  if (current === -1) return []
  const delivered = order.status === 'DROPPED_OFF'
  return STEPS.map((step, index) => ({
    labelKey: step.labelKey,
    state: index < current || delivered ? 'done' : index === current ? 'current' : 'todo',
    time: step.timeOf?.(order) ?? null,
  }))
}

// What happens next, by status (nextSentenceKey also looks at the food). nextAtShop takes the order's code as {{code}}.
const NEXT_SENTENCES: { statuses: string[]; labelKey: string }[] = [
  { statuses: ['CREATED', 'ASSIGNING_COURIER'], labelKey: 'orderSteps.nextLooking' },
  { statuses: ['ACCEPTED', 'DISPATCHED'], labelKey: 'orderSteps.nextComing' },
  { statuses: ['COURIER_ARRIVED_AT_PICKUP_LOCATION'], labelKey: 'orderSteps.nextAtShop' },
  { statuses: ['PICKED_UP', 'ON_THE_WAY'], labelKey: 'orderSteps.nextOnTheWay' },
  { statuses: ['COURIER_ARRIVED_AT_DROPOFF_LOCATION'], labelKey: 'orderSteps.nextAtDoor' },
  { statuses: ['DROPPED_OFF'], labelKey: 'orderSteps.nextDelivered' },
  { statuses: ['CANCELED'], labelKey: 'orderSteps.nextCancelled' },
  { statuses: ['FAILED'], labelKey: 'orderSteps.nextNotDelivered' },
]

/** The translation key of the sentence, or null for a status this page does not know. */
export function nextSentenceKey(status: string, foodLeftShop?: boolean, foodReady?: boolean): string | null {
  if (foodLeftEarlier(status, foodLeftShop)) {
    return stepIndexOf(status) === 0 ? 'orderSteps.nextLookingAgain' : 'orderSteps.nextTakingOver'
  }
  // Row 401: "have the order ready" is not said to a shop that already pressed Food ready.
  if (foodReady && (status === 'ACCEPTED' || status === 'DISPATCHED')) return 'orderSteps.nextComingReady'
  return NEXT_SENTENCES.find((next) => next.statuses.includes(status))?.labelKey ?? null
}

/** Whether the bag is still in the shop as far as the status says, so its code can still be written on it. */
export function isBeforePickup(status: string): boolean {
  const index = stepIndexOf(status)
  return index !== -1 && index <= AT_SHOP
}
