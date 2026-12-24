// Spec 0096 (AC-12, AC-13): an order's steps and its next sentence, worked out from the delivery alone.
// Written from the spec's table of the eleven statuses, not from the code.
import { el } from '../../../i18n/resources/el'
import { en } from '../../../i18n/resources/en'
import { createI18n } from '../../../i18n/createI18n'
import { isBeforePickup, nextSentenceKey, orderSteps } from './orderSteps'

const CREATED_AT = '2026-12-23T08:00:00.000Z'
const PICKUP_READY_AT = '2026-12-23T08:20:00.000Z'
const DROPOFF_READY_AT = '2026-12-23T08:40:00.000Z'
const CANCELLED_AT = '2026-12-23T08:30:00.000Z'

// Every time field filled, so a step shows a time only because the status proves it.
function order(status: string, cancelledFromStatus: string | null = null) {
  return {
    status,
    cancelledFromStatus,
    cancelledAt: CANCELLED_AT,
    createdAt: CREATED_AT,
    pickupReadyAt: PICKUP_READY_AT,
    dropoffReadyAt: DROPOFF_READY_AT,
  }
}

const SIX = ['looking', 'coming', 'atShop', 'pickedUp', 'atDoor', 'delivered'].map((name) => `orderSteps.${name}`)

// status, the current step (0 to 5), the sentence in English.
const OPEN_STATUSES: [string, number, string][] = [
  ['CREATED', 0, 'We are looking for a rider.'],
  ['ASSIGNING_COURIER', 0, 'We are looking for a rider.'],
  ['ACCEPTED', 1, 'The rider is on the way to you. Have the order ready.'],
  ['DISPATCHED', 1, 'The rider is on the way to you. Have the order ready.'],
  ['COURIER_ARRIVED_AT_PICKUP_LOCATION', 2, 'The rider is at your shop. Hand over the bag with code #AB12.'],
  ['PICKED_UP', 3, 'The order is on its way to the customer.'],
  ['ON_THE_WAY', 3, 'The order is on its way to the customer.'],
  ['COURIER_ARRIVED_AT_DROPOFF_LOCATION', 4, "The rider is at the customer's door."],
]

const sentence = (status: string) => createI18n('en').t(nextSentenceKey(status)!, { code: 'AB12' })

describe('orderSteps and nextSentenceKey (spec 0096, AC-12, AC-13)', () => {
  it.each(OPEN_STATUSES)('%s: six steps, step %i current, the ones before done', (status, current, words) => {
    const steps = orderSteps(order(status))

    expect(steps.map((step) => step.labelKey)).toEqual(SIX)
    expect(steps.map((step) => step.state)).toEqual(
      SIX.map((_key, index) => (index < current ? 'done' : index === current ? 'current' : 'todo')),
    )
    expect(sentence(status)).toBe(words)
  })

  it('DROPPED_OFF: all six done, none current, with its sentence', () => {
    const steps = orderSteps(order('DROPPED_OFF'))

    expect(steps.map((step) => step.state)).toEqual(SIX.map(() => 'done'))
    expect(sentence('DROPPED_OFF')).toBe('Delivered. There is nothing you need to do.')
  })

  it.each(['SOMETHING_NEW', ''])('an unknown status (%p) gives no step and no sentence', (status) => {
    expect(orderSteps(order(status))).toEqual([])
    expect(orderSteps(order(status, 'PICKED_UP'))).toEqual([])
    expect(nextSentenceKey(status)).toBeNull()
    expect(isBeforePickup(status)).toBe(false)
  })

  describe('cancelled and failed', () => {
    const shape = (status: string, from: string | null) =>
      orderSteps(order(status, from)).map((step) => [step.labelKey.replace('orderSteps.', ''), step.state])

    it('cancelled from At your shop: three done steps, then a red Cancelled with its time, and no more', () => {
      expect(shape('CANCELED', 'COURIER_ARRIVED_AT_PICKUP_LOCATION')).toEqual([
        ['looking', 'done'],
        ['coming', 'done'],
        ['atShop', 'done'],
        ['cancelled', 'failed'],
      ])
      expect(orderSteps(order('CANCELED', 'COURIER_ARRIVED_AT_PICKUP_LOCATION'))[3]!.time).toBe(CANCELLED_AT)
      expect(sentence('CANCELED')).toBe('This order was cancelled.')
    })

    it('cancelled with no from status: the first step, then Cancelled', () => {
      expect(shape('CANCELED', null)).toEqual([
        ['looking', 'done'],
        ['cancelled', 'failed'],
      ])
    })

    it('failed with a from status goes that far, ending in Not delivered; without one, one step', () => {
      expect(shape('FAILED', 'ON_THE_WAY')).toEqual([
        ['looking', 'done'],
        ['coming', 'done'],
        ['atShop', 'done'],
        ['pickedUp', 'done'],
        ['notDelivered', 'failed'],
      ])
      expect(shape('FAILED', null)).toEqual([
        ['looking', 'done'],
        ['notDelivered', 'failed'],
      ])
      expect(sentence('FAILED')).toBe('This order was not delivered.')
    })

    it('Not delivered has no time: cancelledAt says when it was cancelled, not when it failed', () => {
      const steps = orderSteps(order('FAILED', 'ACCEPTED'))

      expect(steps[steps.length - 1]!.time).toBeNull()
    })
  })

  describe('a time stands only where a field proves it', () => {
    const times = (status: string, from: string | null = null) =>
      orderSteps(order(status, from)).map((step) => step.time)

    it.each(['CREATED', 'ASSIGNING_COURIER', 'ACCEPTED', 'DISPATCHED', 'COURIER_ARRIVED_AT_PICKUP_LOCATION'])(
      '%s: only the first step has a time (pickupReadyAt is still the asked ready time)',
      (status) => {
        expect(times(status)).toEqual([CREATED_AT, null, null, null, null, null])
      },
    )

    it.each(['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION'])(
      '%s: placed and picked up, never delivered',
      (status) => {
        expect(times(status)).toEqual([CREATED_AT, null, null, PICKUP_READY_AT, null, null])
      },
    )

    it('delivered: placed, picked up and delivered', () => {
      expect(times('DROPPED_OFF')).toEqual([CREATED_AT, null, null, PICKUP_READY_AT, null, DROPOFF_READY_AT])
    })

    it('cancelled after the pickup keeps the pickup time', () => {
      expect(times('CANCELED', 'PICKED_UP')).toEqual([CREATED_AT, null, null, PICKUP_READY_AT, CANCELLED_AT])
    })
  })

  it('says the bag code can still be written only before the pickup', () => {
    const before = ['CREATED', 'ASSIGNING_COURIER', 'ACCEPTED', 'DISPATCHED', 'COURIER_ARRIVED_AT_PICKUP_LOCATION']
    const after = ['PICKED_UP', 'ON_THE_WAY', 'COURIER_ARRIVED_AT_DROPOFF_LOCATION', 'DROPPED_OFF', 'CANCELED', 'FAILED']

    expect(before.map(isBeforePickup)).toEqual(before.map(() => true))
    expect(after.map(isBeforePickup)).toEqual(after.map(() => false))
  })

  // The Greek sentences, as the spec's table writes them.
  it('keeps the Greek sentences of the table', () => {
    expect(el.orderSteps.nextLooking).toBe('Ψάχνουμε διανομέα.')
    expect(el.orderSteps.nextComing).toBe('Ο διανομέας έρχεται. Ετοιμάστε την παραγγελία.')
    expect(el.orderSteps.nextAtShop).toBe(
      'Ο διανομέας είναι στο κατάστημα. Δώστε τη σακούλα με τον κωδικό #{{code}}.',
    )
    expect(el.orderSteps.nextOnTheWay).toBe('Η παραγγελία είναι καθ’ οδόν προς τον πελάτη.')
    expect(el.orderSteps.nextAtDoor).toBe('Ο διανομέας είναι στην πόρτα του πελάτη.')
    expect(el.orderSteps.nextDelivered).toBe('Παραδόθηκε. Δεν χρειάζεται να κάνετε κάτι.')
    expect(el.orderSteps.nextCancelled).toBe('Η παραγγελία ακυρώθηκε.')
    expect(el.orderSteps.nextNotDelivered).toBe('Η παραγγελία δεν παραδόθηκε.')
    expect(el.orderSteps.writeCode).toBe('Γράψτε τον κωδικό στη σακούλα.')
    expect(en.orderSteps.writeCode).toBe('Write the code on the bag.')
  })
})

// Row 401 (J-6): "have the order ready" is not said once the restaurant has pressed Food ready.
describe('nextSentenceKey with the food ready (row 401)', () => {
  it.each(['ACCEPTED', 'DISPATCHED'])('%s: the rider is coming and the food is ready', (status) => {
    expect(nextSentenceKey(status, false, true)).toBe('orderSteps.nextComingReady')
    expect(nextSentenceKey(status, false, false)).toBe('orderSteps.nextComing')
    expect(nextSentenceKey(status)).toBe('orderSteps.nextComing')
  })

  it.each([
    'CREATED',
    'ASSIGNING_COURIER',
    'COURIER_ARRIVED_AT_PICKUP_LOCATION',
    'PICKED_UP',
    'ON_THE_WAY',
    'COURIER_ARRIVED_AT_DROPOFF_LOCATION',
    'DROPPED_OFF',
    'CANCELED',
    'FAILED',
  ])('%s: food ready changes nothing', (status) => {
    expect(nextSentenceKey(status, false, true)).toBe(nextSentenceKey(status))
  })

  it('food that already left the shop still wins', () => {
    expect(nextSentenceKey('ACCEPTED', true, true)).toBe('orderSteps.nextTakingOver')
    expect(nextSentenceKey('ASSIGNING_COURIER', true, true)).toBe('orderSteps.nextLookingAgain')
  })

  it.each([
    ['en', 'The rider is on the way to you. The food is ready.'],
    ['el', 'Ο διανομέας έρχεται. Το φαγητό είναι έτοιμο.'],
  ] as const)('the words in %s', (language, words) => {
    expect(createI18n(language).t('orderSteps.nextComingReady')).toBe(words)
  })
})
