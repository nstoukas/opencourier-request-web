// Spec 0096 (AC-8, AC-24, AC-31): the customers list's row buttons, where the focus goes around its two dialogs, and
// a delete made while the list is being read again. The real page, cards and dialogs; only the server calls are faked.
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { addSavedCustomer, deleteSavedCustomer, listSavedCustomers } from '../../../api/savedCustomersApi'
import { deferred } from '../../../test-utils/fakePartnerBackend'
import { lookUpPinForAddress } from '../../manual-request/utils/geocode'
import type { SavedCustomer, SavedCustomerList } from '../types'
import { CustomersPage } from './CustomersPage'

jest.mock('../../../api/savedCustomersApi', () => ({
  listSavedCustomers: jest.fn(),
  deleteSavedCustomer: jest.fn(),
  addSavedCustomer: jest.fn(),
  updateSavedCustomer: jest.fn(),
}))

jest.mock('../../manual-request/components/PinMapCanvas', () => ({
  PinMapCanvas: ({ onUserMove }: any) => (
    <div data-testid="mock-pin-map-canvas" onClick={() => onUserMove({ latitude: 39.365, longitude: 22.945 })}>
      Canvas
    </div>
  ),
}))
jest.mock('../../manual-request/utils/geocode', () => ({
  ...jest.requireActual('../../manual-request/utils/geocode'),
  lookUpPinForAddress: jest.fn(),
}))

function customer(id: string, name: string): SavedCustomer {
  return {
    id,
    name,
    phone: '+306911111111',
    notes: null,
    addressLine1: 'Iasonos 10',
    addressLine2: null,
    floor: null,
    doorbell: null,
    city: 'Volos',
    zipCode: '38221',
    latitude: 39.36,
    longitude: 22.94,
    formattedAddress: 'Iasonos 10, Volos',
    lastUsedAt: null,
    createdAt: '2026-10-20T10:00:00.000Z',
    updatedAt: '2026-10-20T10:00:00.000Z',
  }
}

const eleni = customer('c-1', 'Eleni')
const kostas = customer('c-2', 'Kostas')
const page = (items: SavedCustomer[]): SavedCustomerList => ({ items, total: items.length, page: 1, perPage: 20 }) as any
const list = listSavedCustomers as jest.Mock

beforeEach(() => {
  jest.resetAllMocks()
  list.mockResolvedValue(page([eleni, kostas]))
  ;(lookUpPinForAddress as jest.Mock).mockResolvedValue({
    point: { latitude: 39.36, longitude: 22.94 },
    formattedAddress: 'Ermou 120, Volos',
    message: null,
  })
  ;(deleteSavedCustomer as jest.Mock).mockResolvedValue(undefined)
})

async function show() {
  render(
    <main id="main" tabIndex={-1}>
      <CustomersPage />
    </main>,
  )
  await screen.findByRole('heading', { name: 'Eleni' })
}

const button = (name: string) => screen.getByRole('button', { name })
const listBox = () => screen.getByRole('list').parentElement!

function press(target: HTMLElement) {
  target.focus()
  fireEvent.click(target)
}

describe('the customers list (spec 0096)', () => {
  it('names each row button after its customer', async () => {
    await show()

    for (const name of ['Edit: Eleni', 'Delete: Eleni', 'Edit: Kostas', 'Delete: Kostas']) {
      expect(button(name)).toBeInTheDocument()
    }
  })

  it.each([
    ['Edit: Kostas', 'Cancel'],
    ['Delete: Kostas', 'Cancel'],
  ])('closing the dialog of "%s" gives the focus back to that button', async (name, close) => {
    await show()

    press(button(name))
    const dialog = screen.getByRole(name.startsWith('Delete') ? 'alertdialog' : 'dialog')
    if (name.startsWith('Delete')) press(within(dialog).getByRole('button', { name: close }))
    else fireEvent.keyDown(dialog, { key: 'Escape', code: 'Escape' })

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(button(name)).toHaveFocus())
  })

  it('after a delete the focus is on the list, not on the page heading', async () => {
    await show()

    press(button('Delete: Eleni'))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByRole('heading', { name: 'Delete Eleni?' })).toBeInTheDocument()
    press(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Eleni' })).not.toBeInTheDocument())
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    // Radix gives its focus back a tick after closing: wait it out before looking.
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(listBox()).toHaveFocus()
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveFocus()
  })

  it('a failed re-read says so in the box already there, whose Try again reads again and keeps the focus on the list', async () => {
    const added = customer('c-3', 'Maria')
    ;(addSavedCustomer as jest.Mock).mockResolvedValue(added)
    await show()
    const empty = screen.getAllByRole('status').filter((box) => box.textContent === '')
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()

    list.mockRejectedValueOnce(new Error('down'))
    list.mockResolvedValue(page([added, eleni, kostas]))
    press(button('Add customer'))
    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Maria' } })
    await addThroughDialog()

    const words = await screen.findByText(/Could not refresh the list just now/)
    const box = words.closest('[role="status"]') as HTMLElement
    expect(empty).toContain(box)
    expect(screen.queryByRole('heading', { name: 'Maria' })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))

    press(button('Try again'))

    expect(listBox()).toHaveFocus()
    expect(await screen.findByRole('heading', { name: 'Maria' })).toBeInTheDocument()
    expect(list).toHaveBeenCalledTimes(3)
    expect(box).toBeEmptyDOMElement()
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  })

  it('a row deleted while the list is being read again stays gone', async () => {
    const added = customer('c-3', 'Maria')
    const stale = deferred<SavedCustomerList>()
    ;(addSavedCustomer as jest.Mock).mockResolvedValue(added)
    await show()

    // The way the page reads the same list again: after an Add. That read is slow.
    list.mockReturnValueOnce(stale.promise)
    list.mockResolvedValue(page([kostas]))
    press(button('Add customer'))
    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Maria' } })
    await addThroughDialog()
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))

    press(button('Delete: Eleni'))
    press(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Eleni' })).not.toBeInTheDocument())

    // The read that started before the delete answers now, still holding the deleted row.
    await act(async () => stale.resolve(page([added, eleni, kostas])))

    expect(screen.queryByRole('heading', { name: 'Eleni' })).not.toBeInTheDocument()
    await waitFor(() => expect(list).toHaveBeenCalledTimes(3))
  })
})

// The Add dialog, filled as far as Save: a street, a town and a confirmed pin.
async function addThroughDialog() {
  fireEvent.change(screen.getByLabelText(/^Phone$/i), { target: { value: '6912345678' } })
  fireEvent.change(screen.getByLabelText(/Street and number/i), { target: { value: 'Ermou 120' } })
  fireEvent.change(screen.getByLabelText(/^City$/i), { target: { value: 'Volos' } })
  fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
  fireEvent.click(await screen.findByTestId('mock-pin-map-canvas'))
  fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
}
