// Spec 0096 (AC-26): the postal code has no box. A stored one is kept while the address is left alone, a new typed
// street or town clears it, and a search result sets it. Checked on the body the dialog sends.
import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ok } from '../../../test-utils/fakePartnerBackend'
import type { SavedCustomer } from '../types'
import { CustomerDialog } from './CustomerDialog'

jest.mock('../../manual-request/components/PinMapCanvas', () => ({
  PinMapCanvas: ({ onUserMove }: any) => (
    <div data-testid="mock-pin-map-canvas" onClick={() => onUserMove({ latitude: 39.365, longitude: 22.945 })}>
      Canvas
    </div>
  ),
}))

const stored: SavedCustomer = {
  id: 'cust-1',
  name: 'Eleni',
  phone: '+306912345678',
  notes: null,
  addressLine1: 'Iasonos 45',
  addressLine2: null,
  floor: null,
  doorbell: null,
  city: 'Volos',
  zipCode: '38221',
  latitude: 39.362,
  longitude: 22.945,
  formattedAddress: 'Iasonos 45, Volos, 38221',
  lastUsedAt: null,
  createdAt: '2026-10-20T10:00:00.000Z',
  updatedAt: '2026-10-26T12:00:00.000Z',
}

const found = {
  place_id: 1,
  lat: '39.3601',
  lon: '22.9412',
  display_name: 'Ermou 7, Volos, 38333, Greece',
  address: { road: 'Ermou', house_number: '7', city: 'Volos', postcode: '38333', country_code: 'gr' },
}

const originalFetch = global.fetch
// The partner proxy: the address search answers one result, a save answers the customer, and each body sent is kept.
let saved: Record<string, unknown>[]

beforeEach(() => {
  saved = []
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes('/address-search')) return ok([found])
    const body = JSON.parse(init!.body as string)
    saved.push(body)
    return ok({ customer: { ...stored, ...body } })
  }) as unknown as typeof fetch
})

afterEach(() => {
  global.fetch = originalFetch
})

const open = () =>
  render(<CustomerDialog customer={stored} onClose={jest.fn()} onSaved={jest.fn()} onGone={jest.fn()} />)

const street = () => screen.getByLabelText(/Street and number/i)
const town = () => screen.getByLabelText(/^City$/i)

async function savedBody() {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(saved).toHaveLength(1))
  return saved[0]!
}

async function confirmNewPin() {
  fireEvent.click(screen.getByRole('button', { name: 'Show on map' }))
  fireEvent.click(await screen.findByTestId('mock-pin-map-canvas'))
  fireEvent.click(screen.getByRole('button', { name: 'Pin is on the entrance' }))
}

describe('the postal code in the saved customer dialog (spec 0096, AC-26)', () => {
  it('has no box of its own', () => {
    open()

    expect(screen.queryByLabelText(/postal|zip/i)).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue('38221')).not.toBeInTheDocument()
  })

  it('an untouched address keeps the stored one, also after focus and blur and a change of name', async () => {
    open()
    for (const box of [street(), town()]) {
      fireEvent.focus(box)
      fireEvent.blur(box)
    }
    // A space at the end and a capital letter are not a new address: the pin stays, and so does the code.
    fireEvent.change(street(), { target: { value: 'IASONOS 45 ' } })
    fireEvent.change(screen.getByLabelText(/^Name$/i), { target: { value: 'Eleni F.' } })

    expect(await savedBody()).toMatchObject({ name: 'Eleni F.', zipCode: '38221' })
  })

  it.each([
    ['street', () => fireEvent.change(street(), { target: { value: 'Ermou 120' } })],
    ['town', () => fireEvent.change(town(), { target: { value: 'Nea Ionia' } })],
  ])('a retyped %s clears it', async (_what, retype) => {
    open()
    retype()
    await confirmNewPin()

    expect((await savedBody()).zipCode).toBeNull()
  })

  it('a search result sets it again after a retyped street', async () => {
    open()
    fireEvent.change(street(), { target: { value: 'Ermou 1' } })
    fireEvent.change(screen.getByPlaceholderText('Search address'), { target: { value: 'Ermou 7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))
    fireEvent.click(await screen.findByRole('button', { name: /Ermou 7/ }))
    // A picked result's point is still looked at before it is saved.
    fireEvent.click(await screen.findByRole('button', { name: 'Pin is on the entrance' }))

    expect(await savedBody()).toMatchObject({ addressLine1: 'Ermou 7', zipCode: '38333' })
  })
})
