import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { CreateDeliveryForm } from './CreateDeliveryForm'
import {
  usePartnerProfileQuery,
  useCreateManualRequestQuoteMutation,
  useConfirmManualRequestDeliveryMutation,
} from '../../../api/manualRequestApi'
import { useRequestPageNavigator } from '../../../hooks/useRequestPageNavigator'
import { useSavedCustomerSearch } from '../../saved-customers/hooks/useSavedCustomerSearch'
import { createI18n } from '../../../i18n/createI18n'
import type { Language } from '../../../i18n/language'
import { PartnerProfileDto } from '../types'

// Row 250, on the order form: floor and doorbell share their rows so their boxes line up when "Όροφος (προαιρετικό)"
// wraps in its narrow column, and the floor, doorbell and rider note placeholders read as examples, not values.
// JSDOM lays nothing out, so the alignment is pinned by its classes.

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

const WORDS = {
  en: {
    floor: /^Floor/,
    doorbell: /^Name on the doorbell/,
    riderNote: /^Note for the rider/,
    floorPlaceholder: 'e.g. 3',
    doorbellPlaceholder: 'e.g. Papadopoulou',
    riderNotePlaceholder: 'e.g. Ring twice, dog in the yard',
  },
  el: {
    floor: /^Όροφος/,
    doorbell: /^Όνομα στο κουδούνι/,
    riderNote: /^Σημείωση για τον διανομέα/,
    floorPlaceholder: 'π.χ. 3',
    doorbellPlaceholder: 'π.χ. Παπαδοπούλου',
    riderNotePlaceholder: 'π.χ. Χτυπήστε δύο φορές, σκύλος στην αυλή',
  },
} as const

function renderForm(language: Language) {
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <CreateDeliveryForm />
    </I18nextProvider>,
  )
}

function fieldParts(input: HTMLElement) {
  const item = input.parentElement as HTMLElement
  const label = document.querySelector(`label[for="${input.id}"]`) as HTMLElement
  return { item, label }
}

describe.each<Language>(['en', 'el'])('CreateDeliveryForm cosmetic fixes in %s (row 250)', (language) => {
  const words = WORDS[language]
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
    ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({ data: profile, isLoading: false, error: undefined })
    ;(useCreateManualRequestQuoteMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(useConfirmManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(useRequestPageNavigator as jest.Mock).mockReturnValue({ goToManualRequestStatus: jest.fn() })
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({ status: 'idle' })
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve([]) })
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('shows the floor, doorbell and rider note placeholders as examples', () => {
    renderForm(language)

    expect(screen.getByLabelText(words.floor)).toHaveAttribute('placeholder', words.floorPlaceholder)
    expect(screen.getByLabelText(words.doorbell)).toHaveAttribute('placeholder', words.doorbellPlaceholder)
    expect(screen.getByLabelText(words.riderNote)).toHaveAttribute('placeholder', words.riderNotePlaceholder)
  })

  it('lines the floor and doorbell boxes up: both fields borrow their shared rows (subgrid), labels at the bottom', () => {
    renderForm(language)

    const floor = fieldParts(screen.getByLabelText(words.floor))
    const doorbell = fieldParts(screen.getByLabelText(words.doorbell))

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
