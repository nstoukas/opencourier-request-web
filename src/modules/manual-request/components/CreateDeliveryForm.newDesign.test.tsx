// Spec 0095: the order form in the new design. Its three parts (AC-11 to AC-13), the box size cards (AC-17), the focus
// after an item goes (AC-18), the bar's hint and count of refused fields (AC-22, AC-24) and the From line (AC-8).
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { CreateDeliveryForm } from './CreateDeliveryForm'
import {
  usePartnerProfileQuery,
  useCreateManualRequestQuoteMutation,
  useConfirmManualRequestDeliveryMutation,
} from '../../../api/manualRequestApi'
import { useRequestPageNavigator } from '../../../hooks/useRequestPageNavigator'
import { useSavedCustomerSearch } from '../../saved-customers/hooks/useSavedCustomerSearch'
import { ManualRequestPackageSize, PartnerProfileDto } from '../types'

// react-leaflet is ESM only; the map has its own tests.
jest.mock('./PinMapCanvas', () => ({ PinMapCanvas: () => <div data-testid="mock-pin-map-canvas" /> }))
jest.mock('../../../api/manualRequestApi', () => ({
  usePartnerProfileQuery: jest.fn(),
  useCreateManualRequestQuoteMutation: jest.fn(),
  useConfirmManualRequestDeliveryMutation: jest.fn(),
}))
jest.mock('../../../hooks/useRequestPageNavigator', () => ({ useRequestPageNavigator: jest.fn() }))
jest.mock('../../saved-customers/utils/saveAfterOrder', () => ({
  CUSTOMER_SAVE_FAILURES: ['clash', 'invalid', 'failed'],
  saveCustomerAfterOrder: jest.fn().mockResolvedValue('none'),
}))
jest.mock('../../saved-customers/hooks/useSavedCustomerSearch', () => ({ useSavedCustomerSearch: jest.fn() }))
jest.mock('../../saved-customers/hooks/useRetentionMonths', () => ({
  useRetentionMonths: jest.fn().mockReturnValue(12),
  retentionHelperText: () => 'Only your restaurant sees it.',
}))

const profile: PartnerProfileDto = {
  name: 'Nosh',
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
    formattedAddress: 'Ermou 120, Volos',
  },
}

const customer = {
  id: 'cust-1',
  name: 'Maria Papadopoulou',
  phone: '+306911223344',
  notes: null,
  addressLine1: 'Iasonos 80',
  addressLine2: null,
  floor: null,
  doorbell: null,
  city: 'Volos',
  zipCode: '38221',
  latitude: 39.361,
  longitude: 22.942,
  formattedAddress: 'Iasonos 80, Volos',
  lastUsedAt: '2026-10-26T10:00:00Z',
  createdAt: '2026-10-20T10:00:00Z',
  updatedAt: '2026-10-26T10:00:00Z',
}

const createQuote = jest.fn()
const confirmDelivery = jest.fn()
let found = customer

function profileAnswers(answer: { data?: PartnerProfileDto; isLoading?: boolean; error?: unknown }) {
  ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({ isLoading: false, error: undefined, ...answer })
}

beforeEach(() => {
  jest.resetAllMocks()
  found = customer
  profileAnswers({ data: profile })
  ;(useCreateManualRequestQuoteMutation as jest.Mock).mockReturnValue([createQuote, { isLoading: false }])
  ;(useConfirmManualRequestDeliveryMutation as jest.Mock).mockReturnValue([confirmDelivery, { isLoading: false }])
  ;(useRequestPageNavigator as jest.Mock).mockReturnValue({ goToManualRequestStatus: jest.fn() })
  ;(useSavedCustomerSearch as jest.Mock).mockImplementation(() => ({ status: 'ready', items: [found], total: 1 }))
  createQuote.mockResolvedValue({
    id: 'quote-1',
    quoteRangeFrom: 350,
    quoteRangeTo: 350,
    currency: 'EUR',
    duration: 15,
    distance: 2,
    distanceUnit: 'km',
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
    dropoffEta: null,
    createdAt: new Date().toISOString(),
  })
  confirmDelivery.mockResolvedValue({ id: 'del-1', status: 'ACCEPTED' })
})

const click = async (element: HTMLElement) => {
  await act(async () => {
    fireEvent.click(element)
  })
}
const type = async (element: HTMLElement, value: string) => {
  await act(async () => {
    fireEvent.change(element, { target: { value } })
  })
}
const getPrice = () => click(screen.getByRole('button', { name: 'Get price' }))
const card = (group: string, size: string) =>
  within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name: size })
const pickCustomer = () => click(screen.getByText(found.name).closest('[role="option"]') as HTMLElement)
const total = () => screen.getByLabelText(/Order total/)

async function fillForPickedCustomer() {
  await pickCustomer()
  await click(screen.getByRole('radio', { name: 'Now' }))
  await type(total(), '15')
}

describe('three parts (AC-11 to AC-13)', () => {
  const parts = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)

  it('Customer, Address and Order, each a named part, with the save tick in Customer', () => {
    render(<CreateDeliveryForm />)

    expect(parts()).toEqual(['Customer', 'Address', 'Order'])
    const customerPart = screen.getByRole('region', { name: 'Customer' })
    const tick = within(customerPart).getByRole('checkbox', { name: /Save this customer/ })
    const phone = within(customerPart).getByLabelText(/^Phone/)
    expect(phone.compareDocumentPosition(tick) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Order' })).toContainElement(total())
  })

  it('a picked customer’s card stands for the address part until Edit', async () => {
    render(<CreateDeliveryForm />)

    await pickCustomer()
    expect(parts()).toEqual(['Customer', 'Order'])

    await click(screen.getByRole('button', { name: 'Edit' }))
    expect(parts()).toEqual(['Customer', 'Address', 'Order'])
  })
})

describe('box size cards (AC-17)', () => {
  it.each([
    ['Small', ManualRequestPackageSize.SMALL],
    ['Medium', ManualRequestPackageSize.MEDIUM],
    ['Large', ManualRequestPackageSize.LARGE],
  ])('the %s card sends its own size', async (name, size) => {
    render(<CreateDeliveryForm />)
    await fillForPickedCustomer()
    await click(card('Box size', name))
    expect(card('Box size', name)).toBeChecked()

    await getPrice()
    await click(await screen.findByRole('button', { name: 'Send order' }))

    await waitFor(() => expect(confirmDelivery).toHaveBeenCalledTimes(1))
    expect(confirmDelivery.mock.calls[0][0].boxSize).toBe(size)
  })

  it('two boxes send two sizes, box 1’s first', async () => {
    render(<CreateDeliveryForm />)
    await fillForPickedCustomer()
    await click(screen.getByRole('radio', { name: '2' }))
    await click(card('Box 1 size', 'Large'))
    await click(card('Box 2 size', 'Small'))

    await getPrice()
    await click(await screen.findByRole('button', { name: 'Send order' }))

    await waitFor(() => expect(confirmDelivery).toHaveBeenCalledTimes(2))
    expect(confirmDelivery.mock.calls.map(([input]) => input.boxSize)).toEqual([
      ManualRequestPackageSize.LARGE,
      ManualRequestPackageSize.SMALL,
    ])
  })

  it('the arrow keys move to the next card and choose it', async () => {
    render(<CreateDeliveryForm />)
    act(() => card('Box size', 'Small').focus())

    await act(async () => {
      fireEvent.keyDown(card('Box size', 'Small'), { key: 'ArrowRight' })
      await new Promise((resolve) => setTimeout(resolve, 10))
    })

    expect(card('Box size', 'Medium')).toHaveFocus()
    expect(card('Box size', 'Medium')).toBeChecked()
    expect(card('Box size', 'Small')).not.toBeChecked()
  })
})

describe('the focus after the bin (AC-18)', () => {
  const name = (number: number) => screen.getByRole('textbox', { name: `Item ${number}` })
  const bin = (number: number) => screen.getByRole('button', { name: `Remove item ${number}` })
  const settle = async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
  }

  async function threeItems() {
    render(<CreateDeliveryForm />)
    await click(screen.getByRole('button', { name: 'Add items (optional)' }))
    await type(name(1), 'Gyros')
    await click(screen.getByRole('button', { name: 'Add another item' }))
    await type(name(2), 'Fries')
    await click(screen.getByRole('button', { name: 'Add another item' }))
    await type(name(3), 'Cola')
  }

  it('goes to the name of the line that took its place', async () => {
    await threeItems()
    await click(bin(2))
    await settle()
    expect(name(2)).toHaveValue('Cola')
    expect(name(2)).toHaveFocus()
  })

  it('goes to Add after the last line, also when the list was full', async () => {
    await threeItems()
    await click(bin(3))
    await settle()
    expect(screen.getByRole('button', { name: 'Add another item' })).toHaveFocus()

    for (let lines = 2; lines < 20; lines += 1) await click(screen.getByRole('button', { name: 'Add another item' }))
    expect(screen.queryByRole('button', { name: 'Add another item' })).not.toBeInTheDocument()
    await click(bin(20))
    await settle()
    expect(screen.getByRole('button', { name: 'Add another item' })).toHaveFocus()
  })
})

describe('the count of refused fields (AC-22, AC-24)', () => {
  // What the eye sees; it follows each step.
  const seen = () => screen.queryByTestId('price-bar-count')?.textContent ?? null
  // What a screen reader is told; set once.
  const spoken = () =>
    screen.getAllByRole('status').find((el) => el.classList.contains('sr-only') && el.closest('.shadow-up'))!.textContent

  it('an empty form can press Get price, and nothing is counted before that', () => {
    render(<CreateDeliveryForm />)
    expect(screen.getByRole('button', { name: 'Get price' })).toBeEnabled()
    expect(screen.getByText('Fill in the form to see the price')).toBeInTheDocument()
    expect(seen()).toBeNull()
    expect(spoken()).toBe('')
  })

  it('counts the refused fields, falls as they are filled, is spoken once, and goes at zero', async () => {
    render(<CreateDeliveryForm />)

    await getPrice()

    // Name, phone, street, Ready in, box size and total: the town is filled from the restaurant's own.
    await waitFor(() => expect(seen()).toBe('Check 6 fields'))
    await waitFor(() => expect(spoken()).toBe('Check 6 fields'))
    const said = spoken()
    expect(screen.queryByText('Fill in the form to see the price')).not.toBeInTheDocument()
    expect(createQuote).not.toHaveBeenCalled()

    await type(screen.getByLabelText(/^Customer name/), 'Maria')
    expect(seen()).toBe('Check 5 fields')
    await type(screen.getByLabelText(/^Phone/), '6912345678')
    expect(seen()).toBe('Check 4 fields')
    await click(screen.getByRole('radio', { name: 'Now' }))
    expect(seen()).toBe('Check 3 fields')
    await click(card('Box size', 'Small'))
    expect(seen()).toBe('Check 2 fields')
    await type(total(), '12')
    expect(seen()).toBe('Check 1 field')
    // Said when it appeared, not at each step down.
    expect(spoken()).toBe(said)

    await type(screen.getByLabelText(/^Street and number/), 'Iasonos 5')
    expect(seen()).toBeNull()
    expect(spoken()).toBe('')
    expect(screen.getByText('Fill in the form to see the price')).toBeInTheDocument()
  })

  // The typed fields open after the refusal and fill the town from the restaurant's own, so the count goes from 7 to 6
  // at once. Only the settled number may be read out, so every text the status ever holds is kept and checked.
  it('says to a screen reader the same number the bar shows when it appears', async () => {
    render(<CreateDeliveryForm />)
    const heard: string[] = []
    const observer = new MutationObserver(() => {
      const text = spoken()
      if (text && heard[heard.length - 1] !== text) heard.push(text)
    })
    observer.observe(document.body, { childList: true, characterData: true, subtree: true })

    await getPrice()

    await waitFor(() => expect(spoken()).toBe('Check 6 fields'))
    observer.disconnect()
    expect(seen()).toBe('Check 6 fields')
    expect(heard).toEqual(['Check 6 fields'])
  })

  it('can be read where it stands, and is said again when Get price is refused again', async () => {
    render(<CreateDeliveryForm />)

    await getPrice()
    await waitFor(() => expect(spoken()).toBe('Check 6 fields'))
    expect(screen.getByTestId('price-bar-count').closest('[aria-hidden]')).toBeNull()
    // The words go once they are said; the line on show stays.
    await waitFor(() => expect(spoken()).toBe(''), { timeout: 3_000 })
    expect(seen()).toBe('Check 6 fields')

    await getPrice()
    await waitFor(() => expect(spoken()).toBe('Check 6 fields'))
  })

  it('is shown beside a price when Send refuses an item with no name, and the price stays', async () => {
    render(<CreateDeliveryForm />)
    await fillForPickedCustomer()
    await click(card('Box size', 'Small'))
    await getPrice()
    await screen.findByRole('button', { name: 'Send order' })
    expect(seen()).toBeNull()

    await click(screen.getByRole('button', { name: 'Add items (optional)' }))
    await click(screen.getByRole('button', { name: 'Send order' }))

    await waitFor(() => expect(seen()).toBe('Check 1 field'))
    expect(screen.getByRole('button', { name: 'Send order' })).toBeInTheDocument()
    expect(screen.getByText(/Valid until/)).toBeInTheDocument()
    expect(confirmDelivery).not.toHaveBeenCalled()
  })

  it('counts each box’s size and each item’s name', async () => {
    render(<CreateDeliveryForm />)
    await fillForPickedCustomer()
    await click(screen.getByRole('radio', { name: '3' }))
    await click(card('Box 1 size', 'Small'))
    await click(screen.getByRole('button', { name: 'Add items (optional)' }))

    await getPrice()

    // Box 2, box 3 and the empty item.
    await waitFor(() => expect(seen()).toBe('Check 3 fields'))
    await click(card('Box 2 size', 'Small'))
    expect(seen()).toBe('Check 2 fields')
    await type(screen.getByRole('textbox', { name: 'Item 1' }), 'Cola')
    expect(seen()).toBe('Check 1 field')
  })

  it('counts the fields behind a picked customer’s card', async () => {
    found = { ...customer, phone: '123', name: 'N'.repeat(101) }
    render(<CreateDeliveryForm />)
    await fillForPickedCustomer()
    await click(card('Box size', 'Small'))

    await getPrice()

    await waitFor(() => expect(seen()).toBe('Check 2 fields'))
  })

  it('does not count a pin that is not confirmed, which keeps its own sentence', async () => {
    render(<CreateDeliveryForm />)
    await type(screen.getByLabelText(/^Customer name/), 'Maria')
    await type(screen.getByLabelText(/^Phone/), '6912345678')
    await click(screen.getByRole('button', { name: /Can't find it\? Type it/ }))
    await type(screen.getByLabelText(/^Street and number/), 'Iasonos 5')
    await click(screen.getByRole('radio', { name: 'Now' }))
    await click(card('Box size', 'Small'))
    await type(total(), '12')

    await getPrice()

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(seen()).toBeNull()
    expect(createQuote).not.toHaveBeenCalled()
  })
})

describe('the From line (AC-8)', () => {
  const heading = (fromLine: React.ReactNode) => <div data-testid="heading">{fromLine}</div>

  it('is handed to the page’s heading from the form’s own read', () => {
    render(<CreateDeliveryForm heading={heading} />)
    expect(screen.getByTestId('heading')).toHaveTextContent('From: Nosh, Ermou 120, Volos')
  })

  it.each([
    ['loading', { isLoading: true }, "Loading your restaurant's details…"],
    ['failed', { error: {} }, 'Your restaurant’s details could not be loaded.'],
    ['without a usable pickup', { data: { ...profile, pickupAddress: null } }, /Only a co-op admin can set/],
  ])('is not there while the profile is %s, and the form says why', (_state, answer, why) => {
    profileAnswers(answer)
    render(<CreateDeliveryForm heading={heading} />)

    // The page's heading is still drawn, with nothing under it.
    expect(screen.getByTestId('heading')).toBeEmptyDOMElement()
    if (_state !== 'loading') expect(screen.getAllByText(why).length).toBeGreaterThan(0)
  })
})
