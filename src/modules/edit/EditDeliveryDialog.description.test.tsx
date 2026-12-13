import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import type { Language } from '../../i18n/language'
import { EditDeliveryDialog } from './EditDeliveryDialog'
import { PartnerDeliveryDto } from '../manual-request/types'

// Row 250: the Edit dialog made Radix warn "Missing `Description` or `aria-describedby={undefined}`". Its title says
// what it is, so it says on purpose that it has no description: no warning, and no aria-describedby pointing nowhere.

jest.mock('../../api/manualRequestApi', () => ({
  fetchPartnerDelivery: jest.fn(),
  useUpdateManualRequestDeliveryMutation: () => [jest.fn(), { isLoading: false }],
}))

const delivery = {
  id: 'del-250',
  status: 'ACCEPTED',
  orderReference: 'ORD-250',
  currencyCode: 'EUR',
  totalCost: 500,
  createdAt: '2026-12-13T10:00:00.000Z',
  pickupReadyAt: '2026-12-13T10:15:00.000Z',
  readyAt: null,
  foodReadyAt: null,
  dropoffEta: null,
  pickupDeadlineAt: '2026-12-13T11:00:00.000Z',
  dropoffReadyAt: '2026-12-13T10:30:00.000Z',
  dropoffDeadlineAt: '2026-12-13T11:30:00.000Z',
  pickup: {
    id: 'pic-1',
    latitude: 39.36,
    longitude: 22.94,
    formattedAddress: 'Volos',
    city: 'Volos',
    state: 'Magnesia',
    pickupName: 'Restaurant',
    pickupPhoneNumber: '2421000000',
    pickupBusinessName: 'Restaurant Co',
    pickupNotes: '',
  },
  dropoff: {
    id: 'drp-1',
    latitude: 39.36,
    longitude: 22.94,
    formattedAddress: 'Volos',
    city: 'Volos',
    state: 'Magnesia',
    dropoffName: 'Customer',
    dropoffPhoneNumber: '6900000000',
    dropoffBusinessName: '',
    dropoffNotes: '',
  },
} as unknown as PartnerDeliveryDto

describe('EditDeliveryDialog has no description on purpose (row 250)', () => {
  let warn: jest.SpyInstance
  let error: jest.SpyInstance

  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    error = jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    warn.mockRestore()
    error.mockRestore()
  })

  function radixDialogWarnings(): string[] {
    return [...warn.mock.calls, ...error.mock.calls]
      .map((args) => args.map(String).join(' '))
      .filter((text) => /Description|aria-describedby|DialogTitle/.test(text))
  }

  // Row 241 named the dialog by the order code (orders.editTitle): the last 6 characters of 'del-250' are 'el-250'.
  it.each<[Language, string]>([
    ['en', 'Edit order #el-250'],
    ['el', 'Αλλαγή παραγγελίας #el-250'],
  ])('opens in %s with no Radix description warning and no dangling aria-describedby', (language, title) => {
    const i18n = createI18n(language)
    render(
      <I18nextProvider i18n={i18n}>
        <EditDeliveryDialog delivery={delivery} onClose={jest.fn()} onSaved={jest.fn()} />
      </I18nextProvider>,
    )

    const dialog = screen.getByRole('dialog')
    // Named by its title, in the reader's language.
    expect(dialog).toHaveAccessibleName(title)
    expect(dialog).not.toHaveAttribute('aria-describedby')
    expect(radixDialogWarnings()).toEqual([])
  })
})
