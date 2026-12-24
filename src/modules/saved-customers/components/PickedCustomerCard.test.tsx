import React, { useRef } from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent } from '@testing-library/react'
import { createI18n } from '../../../i18n/createI18n'
import { PickedCustomerCard, floorAndDoorbellLine } from './PickedCustomerCard'
import type { SavedCustomer } from '../types'

const t = createI18n('en').t

describe('PickedCustomerCard (spec 0006, AC-11 & spec 0016, AC-3)', () => {
  const sampleCustomer: SavedCustomer = {
    id: 'cust-10',
    name: 'Katerina Sakellaropoulou',
    phone: '+306912345678',
    notes: 'Do not knock',
    addressLine1: 'Politechniou 12',
    addressLine2: null,
    floor: '2',
    doorbell: 'Sakellaropoulou',
    city: 'Volos',
    zipCode: '38221',
    latitude: 39.362,
    longitude: 22.945,
    formattedAddress: 'Politechniou 12, Volos, 38221',
    lastUsedAt: '2026-10-26T12:00:00.000Z',
    createdAt: '2026-10-20T10:00:00.000Z',
    updatedAt: '2026-10-26T12:00:00.000Z',
  }

  describe('floorAndDoorbellLine (spec 0016, AC-3)', () => {
    it('formats both floor and doorbell as "Floor <floor> · Doorbell <doorbell>"', () => {
      expect(floorAndDoorbellLine({ floor: '3', doorbell: 'Papadopoulou' }, t)).toBe('Floor 3 · Doorbell Papadopoulou')
    })

    it('formats floor only when doorbell is empty or null', () => {
      expect(floorAndDoorbellLine({ floor: '3', doorbell: null }, t)).toBe('Floor 3')
      expect(floorAndDoorbellLine({ floor: '3', doorbell: '' }, t)).toBe('Floor 3')
      expect(floorAndDoorbellLine({ floor: '  3  ', doorbell: '   ' }, t)).toBe('Floor 3')
    })

    it('formats doorbell only when floor is empty or null', () => {
      expect(floorAndDoorbellLine({ floor: null, doorbell: 'Papadopoulou' }, t)).toBe('Doorbell Papadopoulou')
      expect(floorAndDoorbellLine({ floor: '', doorbell: 'Papadopoulou' }, t)).toBe('Doorbell Papadopoulou')
      expect(floorAndDoorbellLine({ floor: '   ', doorbell: '  Papadopoulou  ' }, t)).toBe('Doorbell Papadopoulou')
    })

    it('returns empty string when both floor and doorbell are empty, null or undefined', () => {
      expect(floorAndDoorbellLine({ floor: null, doorbell: null }, t)).toBe('')
      expect(floorAndDoorbellLine({ floor: '', doorbell: '' }, t)).toBe('')
      expect(floorAndDoorbellLine({ floor: '   ', doorbell: '   ' }, t)).toBe('')
    })
  })

  it('renders customer name, phone, street, floorAndDoorbellLine, and Edit and Change buttons', () => {
    const onEdit = jest.fn()
    const onChange = jest.fn()

    render(
      <PickedCustomerCard
        customer={sampleCustomer}
        editing={false}
        onEdit={onEdit}
        onChange={onChange}
      />,
    )

    expect(screen.getByText('Katerina Sakellaropoulou')).toBeInTheDocument()
    expect(screen.getByText('+306912345678')).toBeInTheDocument()
    // Spec 0071 (AC-8): shows "addressLine1, city", not the longer formattedAddress.
    expect(screen.getByText('Politechniou 12, Volos')).toBeInTheDocument()
    expect(screen.queryByText('Politechniou 12, Volos, 38221')).not.toBeInTheDocument()
    expect(screen.getByText('Floor 2 · Doorbell Sakellaropoulou')).toBeInTheDocument()

    const editBtn = screen.getByRole('button', { name: 'Edit' })
    const changeBtn = screen.getByRole('button', { name: 'Another customer' })
    expect(editBtn).toBeInTheDocument()
    expect(changeBtn).toBeInTheDocument()

    fireEvent.click(editBtn)
    expect(onEdit).toHaveBeenCalledTimes(1)

    fireEvent.click(changeBtn)
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('when editing is true: shows "Saved customer. Edit the details below.", hides details and Edit button', () => {
    render(
      <PickedCustomerCard
        customer={sampleCustomer}
        editing={true}
        onEdit={jest.fn()}
        onChange={jest.fn()}
      />,
    )

    expect(screen.getByText('Katerina Sakellaropoulou')).toBeInTheDocument()
    expect(screen.getByText('Saved customer. Edit the details below.')).toBeInTheDocument()

    // Details are hidden
    expect(screen.queryByText('+306912345678')).not.toBeInTheDocument()
    expect(screen.queryByText('Politechniou 12, Volos')).not.toBeInTheDocument()
    expect(screen.queryByText('Floor 2 · Doorbell Sakellaropoulou')).not.toBeInTheDocument()

    // Edit button is hidden, Change button remains
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Another customer' })).toBeInTheDocument()
  })

  it('forwards changeRef to Change button so it can receive focus (AC-11)', () => {
    function TestWrapper() {
      const changeRef = useRef<HTMLButtonElement>(null)
      return (
        <div>
          <PickedCustomerCard
            customer={sampleCustomer}
            editing={false}
            onEdit={jest.fn()}
            onChange={jest.fn()}
            changeRef={changeRef}
          />
          <button type="button" onClick={() => changeRef.current?.focus()}>
            Focus Change
          </button>
        </div>
      )
    }

    render(<TestWrapper />)
    const changeBtn = screen.getByRole('button', { name: 'Another customer' })
    expect(changeBtn).not.toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: 'Focus Change' }))
    expect(changeBtn).toHaveFocus()
  })
})

// Row 401 (R8): the button that swaps the customer no longer reads like the one that edits.
describe('the words of the two buttons (row 401)', () => {
  it.each([
    ['en', 'Another customer'],
    ['el', 'Άλλος πελάτης'],
  ] as const)('customers.change in %s is "%s"', (language, words) => {
    expect(createI18n(language).t('customers.change')).toBe(words)
  })
})
