// Row 348: an order given to another rider after its pickup never asks the restaurant for the food again, on its page,
// its card or its badge. One not picked up yet, or from an older server that sends no `foodLeftShop`, reads as before.
import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import {
  delayDeliveryReady,
  fetchOrderLegs,
  markDeliveryFoodReady,
  useCancelManualRequestDeliveryMutation,
  useGetManualRequestDeliveryQuery,
} from '../../api/manualRequestApi'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { shownSteps } from '../../test-utils/orderPageDom'
import { formatTime } from '../../utils/format'
import { orderCodeOf } from '../../utils/orderCode'
import { legFixture } from '../legs/legFixtures'
import { OrderLegsCard } from '../legs/OrderLegsCard'
import type { PartnerDeliveryDto } from '../manual-request/types'
import { groupHistory } from '../manual-request/utils/legs'
import { OrderCard } from './OrderCard'

jest.mock('next/router', () => ({ useRouter: () => ({ query: { deliveryId: 'del-1' } }) }))
jest.mock('next/head', () => ({ __esModule: true, default: () => null }))
jest.mock('../../api/manualRequestApi', () => ({
  useGetManualRequestDeliveryQuery: jest.fn(),
  useCancelManualRequestDeliveryMutation: jest.fn(),
  delayDeliveryReady: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
  fetchOrderLegs: jest.fn(),
  cancelDelivery: jest.fn(),
  createDelivery: jest.fn(),
  requestQuote: jest.fn(),
}))
jest.mock('../complaints/RiderComplaintSection', () => ({ RiderComplaintSection: () => null }))

const PICKED_UP_AT = '2026-12-24T10:07:00.000Z'
const LOOKING = ['CREATED', 'ASSIGNING_COURIER']
const TAKING_OVER = ['ACCEPTED', 'DISPATCHED', 'COURIER_ARRIVED_AT_PICKUP_LOCATION']
const BEFORE_PICKUP = [...LOOKING, ...TAKING_OVER]

const WORDS = {
  en: {
    badge: 'Changing rider',
    lookingAgain: 'We are looking for another rider. The order has already left your shop.',
    takingOver: 'Another rider is taking over. The order has already left your shop.',
    writeCode: 'Write the code on the bag.',
    pickedUpNow: 'Picked up, now',
  },
  el: {
    badge: 'Αλλαγή διανομέα',
    lookingAgain: 'Ψάχνουμε άλλον διανομέα. Η παραγγελία έχει ήδη φύγει από το κατάστημα.',
    takingOver: 'Την αναλαμβάνει άλλος διανομέας. Η παραγγελία έχει ήδη φύγει από το κατάστημα.',
    writeCode: 'Γράψτε τον κωδικό στη σακούλα.',
    pickedUpNow: 'Παραλήφθηκε, τώρα',
  },
} as const

// What each status reads as while the food is still in the shop.
const AS_BEFORE: Record<string, { badge: string; sentence: string; step: string }> = {
  CREATED: { badge: 'Looking for a rider', sentence: 'We are looking for a rider.', step: 'Looking for a rider' },
  ASSIGNING_COURIER: { badge: 'Looking for a rider', sentence: 'We are looking for a rider.', step: 'Looking for a rider' },
  ACCEPTED: { badge: 'Rider coming', sentence: 'The rider is on the way to you. Have the order ready.', step: 'Rider coming' },
  DISPATCHED: { badge: 'Rider coming', sentence: 'The rider is on the way to you. Have the order ready.', step: 'Rider coming' },
  COURIER_ARRIVED_AT_PICKUP_LOCATION: {
    badge: 'Rider at your shop',
    sentence: `The rider is at your shop. Hand over the bag with code #${orderCodeOf('del-1')}.`,
    step: 'At your shop',
  },
}

function order(overrides: Partial<PartnerDeliveryDto> = {}): PartnerDeliveryDto {
  return legFixture('del-1', 1, {
    legNumber: null,
    legCount: null,
    // Placed just now, so every "+minutes" button is still allowed.
    createdAt: new Date().toISOString(),
    readyAt: new Date().toISOString(),
    pickupReadyAt: PICKED_UP_AT,
    ...overrides,
  })
}

function leg(id: string, legNumber: number, overrides: Partial<PartnerDeliveryDto> = {}) {
  return order({ id, legNumber, legCount: 2, ...overrides })
}

function renderIn(language: Language, ui: React.ReactElement) {
  return render(<I18nextProvider i18n={createI18n(language)}>{ui}</I18nextProvider>)
}

function showPage(data: PartnerDeliveryDto, language: Language = 'en') {
  ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue({
    data,
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  })
  return renderIn(language, <DeliveryStatusPage />)
}

function showCard(delivery: PartnerDeliveryDto, language: Language = 'en') {
  return renderIn(
    language,
    <OrderCard
      delivery={delivery}
      editLoading={false}
      editError={null}
      onEdit={jest.fn()}
      onCancel={jest.fn()}
      onChanged={jest.fn()}
    />,
  )
}

function showLegsCard(legs: PartnerDeliveryDto[], language: Language = 'en') {
  const item = groupHistory(legs)[0]
  if (item.kind !== 'order') throw new Error('the fixture is not a multi leg order')
  return renderIn(language, <OrderLegsCard order={item} onChanged={jest.fn()} onCancelAll={jest.fn()} />)
}

const badges = (root: ParentNode = document) =>
  Array.from(root.querySelectorAll('[data-status]')).map((badge) => badge.textContent)

const readyButtons = () => screen.queryAllByRole('button', { name: /^(\+\d+|Food ready|Φαγητό έτοιμο)$/ })

beforeEach(() => {
  jest.resetAllMocks()
  ;(useCancelManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
  const answer = async (id: string) => ({
    id,
    status: 'ASSIGNING_COURIER',
    readyAt: '2026-12-24T10:30:00.000Z',
    foodReadyAt: null,
  })
  ;(delayDeliveryReady as jest.Mock).mockImplementation(answer)
  ;(markDeliveryFoodReady as jest.Mock).mockImplementation(answer)
})

describe.each(['en', 'el'] as const)('an order that changes rider after its pickup (%s)', (language) => {
  const words = WORDS[language]

  it.each(BEFORE_PICKUP)('%s: its page says it already left and asks for nothing', (status) => {
    showPage(order({ status, foodLeftShop: true }), language)

    expect(badges()).toEqual([words.badge])
    expect(screen.getByTestId('next-sentence')).toHaveTextContent(
      LOOKING.includes(status) ? words.lookingAgain : words.takingOver,
    )
    expect(screen.queryByText(words.writeCode)).not.toBeInTheDocument()
    expect(readyButtons()).toEqual([])

    const steps = shownSteps()
    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'done', 'current', 'todo', 'todo'])
    expect(steps[3].words).toBe(words.pickedUpNow)
    expect(steps[3].time).toContain(formatTime(PICKED_UP_AT, language))
  })

  it.each(BEFORE_PICKUP)('%s: its card in My Orders says so on the badge, with no ready buttons', (status) => {
    showCard(order({ status, foodLeftShop: true }), language)

    expect(badges()).toEqual([words.badge])
    expect(readyButtons()).toEqual([])
  })

  it('both leg lists say it on the box it is true for, and only there', async () => {
    const legs = [
      leg('del-1', 1, { status: 'ACCEPTED', foodLeftShop: true }),
      leg('del-2', 2, { status: 'PICKED_UP', foodLeftShop: true }),
    ]
    const { unmount } = showLegsCard(legs, language)
    expect(badges()[0]).toBe(words.badge)
    expect(badges()[1]).not.toBe(words.badge)
    unmount()
    ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs, missingLegNumbers: [] })
    showPage(legs[0], language)
    const section = await screen.findByTestId('order-legs')
    expect(badges(section)[0]).toBe(words.badge)
    expect(badges(section)[1]).not.toBe(words.badge)
  })
})

describe.each([
  ['not picked up yet', { foodLeftShop: false }],
  ['from an older server', {}],
])('an order %s', (_name, field) => {
  it.each(BEFORE_PICKUP)('%s: its page reads as before, ready buttons included', (status) => {
    showPage(order({ status, ...field }))

    const before = AS_BEFORE[status]
    expect(badges()).toEqual([before.badge])
    expect(screen.getByTestId('next-sentence')).toHaveTextContent(before.sentence)
    expect(screen.getByText(WORDS.en.writeCode)).toBeInTheDocument()
    expect(readyButtons().map((button) => button.textContent)).toEqual(['+5', '+10', '+15', 'Food ready'])

    const steps = shownSteps()
    expect(steps.find((step) => step.state === 'current')?.words).toBe(`${before.step}, now`)
    // The time asked is not shown as if it were a pickup.
    expect(steps[3]).toEqual({ state: 'todo', words: 'Picked up', time: null })
  })

  it('its card keeps its badge and its buttons', () => {
    showCard(order({ status: 'ACCEPTED', ...field }))

    expect(badges()).toEqual(['Rider coming'])
    expect(readyButtons()).toHaveLength(4)
  })

  it('cancelled while a rider was coming: Picked up is not claimed', () => {
    showPage(order({ status: 'CANCELED', cancelledFromStatus: 'ACCEPTED', cancelledAt: PICKED_UP_AT, ...field }))

    expect(shownSteps().map((step) => step.words)).toEqual([
      'Looking for a rider, done',
      'Rider coming, done',
      'Cancelled, failed',
    ])
  })
})

// So the Greek "no ready buttons" above looks for buttons by their real name.
it('in Greek an order still in the shop has its four ready buttons', () => {
  showCard(order({ status: 'ACCEPTED', foodLeftShop: false }), 'el')

  expect(readyButtons().map((button) => button.textContent)).toEqual(['+5', '+10', '+15', 'Φαγητό έτοιμο'])
})

it.each(['PICKED_UP', 'ON_THE_WAY'])('%s: food on its way with its rider is not "changing rider"', (status) => {
  showPage(order({ status, foodLeftShop: true }))

  expect(badges()).not.toContain('Changing rider')
  expect(screen.getByTestId('next-sentence')).toHaveTextContent('The order is on its way to the customer.')
})

it.each([
  ['CANCELED', 'ASSIGNING_COURIER', 'Cancelled, failed'],
  ['CANCELED', 'ACCEPTED', 'Cancelled, failed'],
  ['FAILED', null, 'Not delivered, failed'],
])('%s from %s after the pickup: Picked up stands as done, with its time', (status, cancelledFromStatus, end) => {
  showPage(order({ status, cancelledFromStatus, cancelledAt: '2026-12-24T10:20:00.000Z', foodLeftShop: true }))

  const steps = shownSteps()
  expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'done', 'done', 'failed'])
  expect(steps[3].words).toBe('Picked up, done')
  expect(steps[3].time).toContain(formatTime(PICKED_UP_AT, 'en'))
  expect(steps[4].words).toBe(end)
})

describe('an order of two boxes, one already out of the shop', () => {
  const left = leg('del-1', 1, { status: 'ASSIGNING_COURIER', foodLeftShop: true, readyAt: '2026-12-24T09:50:00.000Z' })
  const inShop = leg('del-2', 2, { status: 'ACCEPTED', foodLeftShop: false })

  it.each([
    ['first', [left, inShop]],
    ['second', [leg('del-2', 1, { ...inShop, legNumber: 1 }), leg('del-1', 2, { ...left, legNumber: 2 })]],
  ])('My Orders, the box that left being the %s: the buttons act on the other box alone', async (_place, legs) => {
    showLegsCard(legs)

    fireEvent.click(screen.getByRole('button', { name: '+10' }))
    await waitFor(() => expect(delayDeliveryReady).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Food ready' })).toHaveAttribute('aria-disabled', 'false'))
    fireEvent.click(screen.getByRole('button', { name: 'Food ready' }))
    await waitFor(() => expect(markDeliveryFoodReady).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Food ready' })).toHaveAttribute('aria-disabled', 'false'))

    expect((delayDeliveryReady as jest.Mock).mock.calls).toEqual([['del-2', 10, inShop.readyAt]])
    expect((markDeliveryFoodReady as jest.Mock).mock.calls.map(([id]) => id)).toEqual(['del-2'])
  })

  it('the page of the box in the shop: the buttons act on it alone', async () => {
    const here = leg('del-1', 1, { status: 'ACCEPTED', foodLeftShop: false })
    const gone = leg('del-2', 2, { status: 'ASSIGNING_COURIER', foodLeftShop: true })
    ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs: [here, gone], missingLegNumbers: [] })
    showPage(here)

    fireEvent.click(await screen.findByRole('button', { name: 'Food ready' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Food ready' })).toHaveAttribute('aria-disabled', 'false'))

    expect((markDeliveryFoodReady as jest.Mock).mock.calls.map(([id]) => id)).toEqual(['del-1'])
  })

  it('the page of the box that left has no ready buttons', async () => {
    ;(fetchOrderLegs as jest.Mock).mockResolvedValue({ legs: [left, inShop], missingLegNumbers: [] })
    showPage(left)

    const section = await screen.findByTestId('order-legs')
    expect(within(section).getAllByRole('listitem')).toHaveLength(2)
    expect(readyButtons()).toEqual([])
  })

  it('both boxes out of the shop: My Orders offers no ready buttons', () => {
    showLegsCard([left, { ...inShop, foodLeftShop: true }])

    expect(readyButtons()).toEqual([])
  })

  it('both boxes still in the shop, or an older server: the buttons act on both', async () => {
    const { foodLeftShop: _none, ...old } = inShop
    showLegsCard([leg('del-1', 1, { status: 'ACCEPTED' }), old])

    fireEvent.click(screen.getByRole('button', { name: 'Food ready' }))
    await waitFor(() => expect(markDeliveryFoodReady).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Food ready' })).toHaveAttribute('aria-disabled', 'false'))
  })
})
