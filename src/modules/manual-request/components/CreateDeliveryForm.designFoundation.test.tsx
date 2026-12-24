import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen , within } from '@testing-library/react'
import { FormProvider, useForm } from 'react-hook-form'
import { CreateDeliveryForm } from './CreateDeliveryForm'
import { AddressSection } from './AddressSection'
import { PickedCustomerCard } from '../../saved-customers/components/PickedCustomerCard'
import {
  useConfirmManualRequestDeliveryMutation,
  useCreateManualRequestQuoteMutation,
  usePartnerProfileQuery,
} from '../../../api/manualRequestApi'
import { useRequestPageNavigator } from '../../../hooks/useRequestPageNavigator'
import { useSavedCustomerSearch } from '../../saved-customers/hooks/useSavedCustomerSearch'
import { PartnerProfileDto } from '../types'
import type { SavedCustomer } from '../../saved-customers/types'

// Row 307 / spec 0006 (AC-3) / spec 0082 (AC-7):
// - Every order form control stays 48px at every width, and every text field stays 16px from 768px up
//   (carries h-12 and md:text-base, with no md:text-sm surviving through tailwind-merge).
// - Outline buttons use border-border-strong (never border-input); fields, ticks and the form's pills use border-input.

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

jest.mock('../../saved-customers/hooks/useSavedCustomerSearch', () => ({
  useSavedCustomerSearch: jest.fn().mockReturnValue({ status: 'idle' }),
}))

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
    formattedAddress: 'Ermou 120, Volos, Thessaly, 38221, GR',
  },
}

const sampleCustomer: SavedCustomer = {
  id: 'cust-1',
  name: 'Eleni Papadopoulou',
  phone: '+306900000001',
  addressLine1: 'Iasonos 12',
  addressLine2: null,
  city: 'Volos',
  zipCode: '38221',
  formattedAddress: 'Iasonos 12, Volos',
  latitude: 39.361,
  longitude: 22.942,
  floor: '3',
  doorbell: 'Papadopoulou',
  notes: null,
  createdAt: '2026-10-01T10:00:00Z',
  updatedAt: '2026-10-01T10:00:00Z',
  lastUsedAt: '2026-10-01T10:00:00Z',
}

function expectOrderFormInput48(input: HTMLElement) {
  expect(input).toHaveClass('h-12', 'text-base', 'md:text-base', 'border-input')
  expect(input).not.toHaveClass('h-9')
  expect(input).not.toHaveClass('md:text-sm')
  expect(input).not.toHaveClass('border-border-strong')
}

function expectOutlineButton48(button: HTMLElement) {
  // 48px outline buttons set h-12 as their only fixed height class (no smaller h-* left behind).
  const fixedHeights = button.className.split(/\s+/).filter((cls) => /^h-/.test(cls))
  expect(fixedHeights).toEqual(['h-12'])
  expect(button).toHaveClass('h-12', 'border-border-strong')
  expect(button).not.toHaveClass('border-input')
}

describe('Order form controls: 48px touch size, 16px text at md+, and input vs border-strong edges (row 307)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({ data: profile, isLoading: false, error: undefined })
    ;(useCreateManualRequestQuoteMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(useConfirmManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(useRequestPageNavigator as jest.Mock).mockReturnValue({ goToManualRequestStatus: jest.fn() })
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({ status: 'idle' })
  })

  it('keeps every text input 48px (h-12) and 16px from 768px up (md:text-base, never md:text-sm) across the order form', () => {
    render(<CreateDeliveryForm />)

    // Open the typed address fallback and the optional items section so every text field is rendered.
    const typeItButton = screen.getByRole('button', { name: /Can't find it\? Type it/i })
    expect(typeItButton).toHaveClass('h-12', 'text-base')
    fireEvent.click(typeItButton)

    const addItemsButton = screen.getByRole('button', { name: 'Add items (optional)' })
    expectOutlineButton48(addItemsButton)
    fireEvent.click(addItemsButton)

    // Every single-line text field on the order form:
    const singleLineInputs = [
      screen.getByLabelText(/^Customer name/i),
      screen.getByLabelText(/^Phone/i),
      screen.getByRole('textbox', { name: /^Address/i }),
      screen.getByLabelText(/^Street and number/i),
      screen.getByLabelText(/^Town/i),
      screen.getByLabelText(/^Floor/i),
      screen.getByLabelText(/^Name on the doorbell/i),
      screen.getByRole('textbox', { name: 'Item 1' }),
      screen.getByLabelText(/^Order total/i),
    ]

    for (const input of singleLineInputs) {
      expectOrderFormInput48(input)
    }

    // Rider note textarea: at least 48px tall (min-h-16 = 64px), 16px at every width, no md:text-sm.
    const riderNote = screen.getByLabelText(/^Note for the rider/i)
    expect(riderNote).toHaveClass('min-h-16', 'text-base', 'md:text-base', 'border-input')
    expect(riderNote).not.toHaveClass('md:text-sm')
    expect(riderNote).not.toHaveClass('border-border-strong')

    // Saved customer picker combobox input: 48px and 16px text, never md:text-sm, wrapped in border-input.
    const pickerInput = screen.getByRole('combobox')
    expect(pickerInput).toHaveClass('h-12', 'text-base')
    expect(pickerInput).not.toHaveClass('md:text-sm')
    expect(pickerInput).not.toHaveClass('h-11')
    expect(pickerInput).not.toHaveClass('text-sm')
    const commandRoot = pickerInput.closest('[cmdk-root]')
    expect(commandRoot).toHaveClass(
      'border-input',
      'focus-within:border-ring',
      'focus-within:ring-[3px]',
      'focus-within:ring-ring/50',
    )
    expect(commandRoot).not.toHaveClass('border-border-strong')

    // Guard against any text input anywhere in the rendered order form slipping back to md:text-sm.
    const allInputsAndTextareas = document.querySelectorAll('input:not([type="hidden"]), textarea')
    expect(allInputsAndTextareas.length).toBeGreaterThanOrEqual(11)
    allInputsAndTextareas.forEach((field) => {
      expect(field).not.toHaveClass('md:text-sm')
      expect(field).not.toHaveClass('h-9')
    })
  })

  it('uses border-input on pills, item toggles and the save tick, and border-border-strong on outline buttons', () => {
    render(<CreateDeliveryForm />)

    // Type a street so "Show on map" appears, and open items so steppers, toggles and "Add another item" appear.
    fireEvent.click(screen.getByRole('button', { name: /Can't find it\? Type it/i }))
    fireEvent.change(screen.getByLabelText(/^Street and number/i), { target: { value: 'Iasonos 12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add items (optional)' }))

    // ChoicePills (Ready in, Boxes, Box size): every radio pill is 48px and uses border-input.
    const sizeGroup = screen.getByRole('radiogroup', { name: 'Box size' })
    // Box size is three cards since spec 0095, taller than 48 px, with the same input edge.
    for (const card of within(sizeGroup).getAllByRole('radio')) {
      expect(card).toHaveClass('border-input', 'p-3')
      expect(card).not.toHaveClass('border-border-strong')
    }
    const radios = screen.getAllByRole('radio').filter((radio) => !sizeGroup.contains(radio))
    expect(radios.length).toBeGreaterThan(5)
    for (const pill of radios) {
      // A smallest height since spec 0096, so a long choice breaks onto a second line.
      expect(pill).toHaveClass('min-h-12', 'min-w-[3rem]', 'border-input')
      expect(pill).not.toHaveClass('border-border-strong')
    }

    // OrderItemsSection Drink and Side toggles: 48px, border-input while unpressed, border-primary when pressed.
    const drinkToggle = screen.getByRole('button', { name: 'Drink' })
    const sideToggle = screen.getByRole('button', { name: 'Side' })
    expect(drinkToggle).toHaveClass('h-12', 'border-input')
    expect(drinkToggle).not.toHaveClass('border-border-strong')
    expect(sideToggle).toHaveClass('h-12', 'border-input')
    expect(sideToggle).not.toHaveClass('border-border-strong')

    fireEvent.click(drinkToggle)
    expect(drinkToggle).toHaveClass('border-primary', 'bg-primary')
    expect(drinkToggle).not.toHaveClass('border-input')

    // Save customer tick: 48px row, checkbox uses border-input (never border-border-strong).
    const saveCheckbox = screen.getByRole('checkbox', { name: /Save this customer/i })
    expect(saveCheckbox).toHaveClass('border-input')
    expect(saveCheckbox).not.toHaveClass('border-border-strong')
    expect(saveCheckbox.closest('label')).toHaveClass('min-h-12')

    // Outline buttons on the order form: 48px and border-border-strong, never border-input.
    expectOutlineButton48(screen.getByRole('button', { name: 'Search' }))
    expectOutlineButton48(screen.getByRole('button', { name: 'Show on map' }))
    // The steppers are square icon buttons since spec 0095: size-12 is 48 by 48 px.
    for (const name of ['One less', 'One more']) {
      const stepper = screen.getByRole('button', { name })
      expect(stepper).toHaveClass('size-12', 'border-border-strong')
      expect(stepper).not.toHaveClass('border-input')
    }
    expectOutlineButton48(screen.getByRole('button', { name: 'Add another item' }))

    // Primary Get price button in the bar is 48px (size="xl").
    expect(screen.getByRole('button', { name: 'Get price' })).toHaveClass('h-12')
  })

  it('PickedCustomerCard Edit and Change buttons are 48px outline buttons with border-border-strong', () => {
    render(
      <PickedCustomerCard
        customer={sampleCustomer}
        editing={false}
        onEdit={jest.fn()}
        onChange={jest.fn()}
      />,
    )

    expectOutlineButton48(screen.getByRole('button', { name: 'Edit' }))
    expectOutlineButton48(screen.getByRole('button', { name: 'Another customer' }))
  })

  it('compact AddressSection (Customers dialog) has the same 48 px controls and 16 px text (spec 0096, AC-1)', () => {
    function CompactHarness() {
      const form = useForm({
        defaultValues: {
          dropoffAddress: { streetAddress: [''], city: '', zipCode: '', state: '', countryCode: 'GR', houseNumber: '', formattedAddress: '' },
          dropoffLatitude: 0,
          dropoffLongitude: 0,
        },
      })
      return (
        <FormProvider {...form}>
          <AddressSection control={form.control} prefix="dropoff" label="Address" compact />
        </FormProvider>
      )
    }

    render(<CompactHarness />)

    const searchBtn = screen.getByRole('button', { name: 'Search' })
    expect(searchBtn).toHaveClass('h-12', 'border-border-strong')
    expect(searchBtn).not.toHaveClass('h-9')
    expect(searchBtn).not.toHaveClass('border-input')

    const searchInput = screen.getByLabelText('Address')
    expect(searchInput).toHaveClass('h-12', 'md:text-base', 'border-input')
    expect(searchInput).not.toHaveClass('h-9')
    expect(searchInput).not.toHaveClass('md:text-sm')
  })
})
