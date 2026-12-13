import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { CustomerDialog } from './CustomerDialog'
import { createI18n } from '../../../i18n/createI18n'
import type { Language } from '../../../i18n/language'

// Row 250, in the saved customer dialog: the address search is labelled like every other field (it was an all
// capitals heading tied to nothing), floor and doorbell share their rows so their boxes line up, and their
// placeholders read as examples. JSDOM lays nothing out, so the alignment is pinned by its classes; the real proof
// stays the browser measurement in the walkthrough.

jest.mock('../../manual-request/utils/geocode', () => {
  const actual = jest.requireActual('../../manual-request/utils/geocode')
  return { ...actual, lookUpPinForAddress: jest.fn(), geocodeCoordinatesFromAddress: jest.fn() }
})

jest.mock('../../manual-request/components/PinMapCanvas', () => ({
  PinMapCanvas: () => <div data-testid="mock-pin-map-canvas" />,
}))

jest.mock('../../../api/savedCustomersApi', () => ({
  addSavedCustomer: jest.fn(),
  updateSavedCustomer: jest.fn(),
  listSavedCustomers: jest.fn(),
}))

function renderDialog(language: Language) {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <CustomerDialog customer={null} onClose={jest.fn()} onSaved={jest.fn()} onGone={jest.fn()} />
    </I18nextProvider>,
  )
}

// The field's FormItem (the input's parent) and its label (the one tied to the input).
function fieldParts(input: HTMLElement) {
  const item = input.parentElement as HTMLElement
  const label = document.querySelector(`label[for="${input.id}"]`) as HTMLElement
  return { item, label }
}

const WORDS = {
  en: {
    address: 'Address',
    searchPlaceholder: 'Search address to auto-fill',
    floor: /^Floor/,
    doorbell: /^Name on the doorbell/,
    floorPlaceholder: 'e.g. 3',
    doorbellPlaceholder: 'e.g. Papadopoulou',
  },
  el: {
    address: 'Διεύθυνση',
    searchPlaceholder: 'Αναζήτηση διεύθυνσης για αυτόματη συμπλήρωση',
    floor: /^Όροφος/,
    doorbell: /^Όνομα στο κουδούνι/,
    floorPlaceholder: 'π.χ. 3',
    doorbellPlaceholder: 'π.χ. Παπαδοπούλου',
  },
} as const

describe.each<Language>(['en', 'el'])('CustomerDialog cosmetic fixes in %s (row 250)', (language) => {
  const words = WORDS[language]

  it('labels the address search box with a plain label, not an all capitals heading', () => {
    renderDialog(language)

    const search = screen.getByLabelText(words.address)
    expect(search).toHaveAttribute('placeholder', words.searchPlaceholder)

    const label = document.querySelector(`label[for="${search.id}"]`) as HTMLElement
    expect(label).toHaveTextContent(words.address)
    expect(label).not.toHaveClass('uppercase')
    expect(screen.queryByRole('heading', { name: words.address })).not.toBeInTheDocument()
  })

  it('shows the floor and doorbell placeholders as examples', () => {
    renderDialog(language)

    expect(screen.getByLabelText(words.floor)).toHaveAttribute('placeholder', words.floorPlaceholder)
    expect(screen.getByLabelText(words.doorbell)).toHaveAttribute('placeholder', words.doorbellPlaceholder)
  })

  it('lines the floor and doorbell boxes up: both fields borrow their shared rows (subgrid), labels at the bottom', () => {
    renderDialog(language)

    const floor = fieldParts(screen.getByLabelText(words.floor))
    const doorbell = fieldParts(screen.getByLabelText(words.doorbell))

    // One shared grid holds both fields; no row gap of its own, so the subgrid rows add no space.
    const grid = floor.item.parentElement as HTMLElement
    expect(doorbell.item.parentElement).toBe(grid)
    expect(grid).toHaveClass('grid', 'grid-cols-3', 'gap-x-3')
    expect(grid).not.toHaveClass('gap-3')

    for (const { item, label } of [floor, doorbell]) {
      expect(item).toHaveClass('row-span-4', 'grid', 'grid-rows-subgrid')
      expect(label).toHaveClass('self-end')
    }
    expect(floor.item).toHaveClass('col-span-1')
    expect(doorbell.item).toHaveClass('col-span-2')
  })
})
