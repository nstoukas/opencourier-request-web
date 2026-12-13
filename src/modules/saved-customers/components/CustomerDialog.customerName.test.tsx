// Row 249: a saved customer's name keeps to 100 characters, counted after the trim, in English and Greek.
// A customer saved earlier with a longer name still opens with the whole name (a form rule, never maxLength).
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { CustomerDialog } from './CustomerDialog'
import { addSavedCustomer, updateSavedCustomer } from '../../../api/savedCustomersApi'
import type { SavedCustomer } from '../types'
import { createI18n } from '../../../i18n/createI18n'

// Leaflet is ESM only; the map is not under test here.
jest.mock('../../manual-request/components/PinMapCanvas', () => ({
  PinMapCanvas: () => <div data-testid="mock-pin-map-canvas" />,
}))

jest.mock('../../../api/savedCustomersApi', () => ({
  addSavedCustomer: jest.fn(),
  updateSavedCustomer: jest.fn(),
  listSavedCustomers: jest.fn(),
}))

// A saved customer as loaded: its pin counts as confirmed, so Save goes straight to the backend when the form is valid.
const customer: SavedCustomer = {
  id: 'cust-249',
  name: 'Maria Papadaki',
  phone: '+306900249249',
  notes: null,
  addressLine1: 'Iasonos 80',
  addressLine2: null,
  floor: '1',
  doorbell: 'Papadaki',
  city: 'Volos',
  zipCode: '38221',
  latitude: 39.361,
  longitude: 22.942,
  formattedAddress: 'Iasonos 80, Volos',
  lastUsedAt: '2026-12-10T10:00:00.000Z',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-10T10:00:00.000Z',
}

function renderDialog(lang: 'en' | 'el', loaded: SavedCustomer | null = customer) {
  const onSaved = jest.fn()
  render(
    <I18nextProvider i18n={createI18n(lang)}>
      <CustomerDialog customer={loaded} onClose={jest.fn()} onSaved={onSaved} onGone={jest.fn()} />
    </I18nextProvider>,
  )
  return { onSaved }
}

describe('CustomerDialog: the customer name keeps to 100 characters (row 249)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(updateSavedCustomer as jest.Mock).mockImplementation(async (_id, fields) => ({ ...customer, ...fields }))
  })

  it('refuses a name of 101 characters with "Keep this to 100 characters" and saves nothing (English)', async () => {
    renderDialog('en')
    fireEvent.change(screen.getByLabelText(/^Name$/), { target: { value: 'a'.repeat(101) } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Keep this to 100 characters')).toBeInTheDocument()
    expect(updateSavedCustomer).not.toHaveBeenCalled()
  })

  it('refuses a name of 101 characters with «Έως 100 χαρακτήρες» and saves nothing (Greek)', async () => {
    renderDialog('el')
    fireEvent.change(screen.getByLabelText(/^Όνομα$/), { target: { value: 'Ε'.repeat(101) } })
    fireEvent.click(screen.getByRole('button', { name: 'Αποθήκευση' }))

    expect(await screen.findByText('Έως 100 χαρακτήρες')).toBeInTheDocument()
    expect(updateSavedCustomer).not.toHaveBeenCalled()
  })

  it('refuses 101 characters on Add customer too, before anything is sent', async () => {
    renderDialog('en', null)
    fireEvent.change(screen.getByLabelText(/^Name$/), { target: { value: 'z'.repeat(101) } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Keep this to 100 characters')).toBeInTheDocument()
    expect(addSavedCustomer).not.toHaveBeenCalled()
  })

  it('saves a name of 100 characters with spaces around it, sent trimmed', async () => {
    const name = 'b'.repeat(100)
    const { onSaved } = renderDialog('en')
    fireEvent.change(screen.getByLabelText(/^Name$/), { target: { value: `   ${name}   ` } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(updateSavedCustomer).toHaveBeenCalledTimes(1))
    expect((updateSavedCustomer as jest.Mock).mock.calls[0][1].name).toBe(name)
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Keep this to 100 characters')).not.toBeInTheDocument()
  })

  it('counts the trimmed name: "85 / 100" for 85 with spaces around, a red "101 / 100" over the limit', () => {
    renderDialog('en')
    const input = screen.getByLabelText(/^Name$/)

    fireEvent.change(input, { target: { value: `  ${'c'.repeat(85)}  ` } })
    expect(screen.getByText('85 / 100')).toBeInTheDocument()

    fireEvent.change(input, { target: { value: 'c'.repeat(101) } })
    expect(screen.getByText('101 / 100')).toHaveClass('text-destructive')
  })

  it('opens a customer saved with a 150 character name whole, with a red counter, and refuses Save until it is cut', async () => {
    const longName = 'Ν'.repeat(150)
    renderDialog('en', { ...customer, name: longName })

    const input = screen.getByLabelText(/^Name$/)
    expect(input).toHaveValue(longName)
    expect(input).not.toHaveAttribute('maxlength')
    expect(screen.getByText('150 / 100')).toHaveClass('text-destructive')

    // Changing only the phone is refused too: the name goes with every save.
    fireEvent.change(screen.getByLabelText(/^Phone$/), { target: { value: '+306900249250' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Keep this to 100 characters')).toBeInTheDocument()
    expect(updateSavedCustomer).not.toHaveBeenCalled()
  })
})
