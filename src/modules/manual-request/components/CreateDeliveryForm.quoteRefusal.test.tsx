// Row 251: Order form Get price quote refusals in Greek and English.
// Exercises the real manualRequestFetch + useCreateManualRequestQuoteMutation path against a mocked
// HTTP 503 response from the partner quote endpoint so we verify code parsing, serverMessage lookup,
// and what the restaurant actually reads in the PriceSendBar.
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { CreateDeliveryForm } from './CreateDeliveryForm'
import { createI18n } from '../../../i18n/createI18n'
import { usePartnerProfileQuery } from '../../../api/manualRequestApi'
import { useRequestPageNavigator } from '../../../hooks/useRequestPageNavigator'
import { PartnerProfileDto } from '../types'
import { saveCustomerAfterOrder } from '../../saved-customers/utils/saveAfterOrder'
import { useSavedCustomerSearch } from '../../saved-customers/hooks/useSavedCustomerSearch'

// react-leaflet is ESM only; the map canvas is not under test here.
jest.mock('./PinMapCanvas', () => ({
  PinMapCanvas: () => <div data-testid="mock-pin-map-canvas" />,
}))

// Keep the real quote mutation and manualRequestFetch so HTTP 503 JSON envelopes flow end-to-end;
// only mock usePartnerProfileQuery so the pickup profile loads immediately without an extra fetch.
jest.mock('../../../api/manualRequestApi', () => ({
  ...jest.requireActual('../../../api/manualRequestApi'),
  usePartnerProfileQuery: jest.fn(),
}))

jest.mock('../../../hooks/useRequestPageNavigator', () => ({
  useRequestPageNavigator: jest.fn(),
}))

jest.mock('../../saved-customers/utils/saveAfterOrder', () => ({
  CUSTOMER_SAVE_FAILURES: ['clash', 'invalid', 'failed'],
  saveCustomerAfterOrder: jest.fn().mockResolvedValue('none'),
}))

jest.mock('../../saved-customers/hooks/useSavedCustomerSearch', () => ({
  useSavedCustomerSearch: jest.fn(),
}))

jest.mock('../../saved-customers/hooks/useRetentionMonths', () => ({
  useRetentionMonths: jest.fn().mockReturnValue(12),
  retentionHelperText: () => 'Only your restaurant sees it.',
}))

const seededProfile: PartnerProfileDto = {
  name: 'Nosh',
  phoneNumber: '+302421012345',
  usualPrepMinutes: 15,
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

// Saved customer fixture with confirmed coordinates so Get price runs without opening the pin map.
const sampleCustomer = {
  id: 'cust-quote-refusal-1',
  name: 'Vassilis Spanoulis',
  phone: '+306911223344',
  notes: 'Ring twice',
  addressLine1: 'Iasonos 80',
  addressLine2: null,
  floor: '4',
  doorbell: 'Spanoulis',
  city: 'Volos',
  zipCode: '38221',
  latitude: 39.361,
  longitude: 22.942,
  formattedAddress: 'Iasonos 80, Volos',
  lastUsedAt: '2026-10-26T10:00:00Z',
  createdAt: '2026-10-20T10:00:00Z',
  updatedAt: '2026-10-26T10:00:00Z',
}

// Builds a mock HTTP 503 Response matching the backend's ResponseFormatMiddleware error envelope.
function mockQuote503Response(body: Record<string, unknown> | null) {
  return {
    ok: false,
    status: 503,
    statusText: 'Service Unavailable',
    json: jest.fn().mockImplementation(() => {
      if (body === null) return Promise.reject(new Error('empty body'))
      return Promise.resolve(body)
    }),
  } as unknown as Response
}

// Fills the minimum valid fields and clicks Get price in the given UI language.
async function fillAndClickGetPrice(lang: 'el' | 'en', options?: { boxes?: number }) {
  const customerItem = screen.getByText('Vassilis Spanoulis').closest('[role="option"]')!
  fireEvent.click(customerItem)

  const boxCount = options?.boxes ?? 1
  if (boxCount > 1) {
    fireEvent.click(screen.getByRole('radio', { name: String(boxCount) }))
    const sizeRadios = screen.getAllByRole('radio', { name: lang === 'el' ? 'Μικρό' : 'Small' })
    for (const radio of sizeRadios) {
      fireEvent.click(radio)
    }
  } else {
    fireEvent.click(screen.getByRole('radio', { name: lang === 'el' ? 'Μικρό' : 'Small' }))
  }

  fireEvent.click(screen.getByRole('radio', { name: lang === 'el' ? '15 λεπτά' : '15 min' }))
  fireEvent.change(
    screen.getByLabelText(lang === 'el' ? /Σύνολο παραγγελίας/i : /Order total/i),
    { target: { value: '12,50' } },
  )

  const submitButton = screen.getByRole('button', {
    name: lang === 'el' ? 'Λήψη τιμής' : 'Get price',
  })
  await act(async () => {
    fireEvent.click(submitButton)
  })
}

describe('CreateDeliveryForm Get price quote refusals in Greek and English (row 251)', () => {
  const originalFetch = global.fetch
  const originalApiMode = process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE

  beforeEach(() => {
    jest.resetAllMocks()
    // Partner mode routes quotes through /api/partner-proxy/delivery-quotes.
    process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE = 'partner'
    ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({
      data: seededProfile,
      isLoading: false,
      error: undefined,
    })
    ;(useRequestPageNavigator as jest.Mock).mockReturnValue({
      goToManualRequestStatus: jest.fn(),
    })
    ;(saveCustomerAfterOrder as jest.Mock).mockResolvedValue('none')
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({
      status: 'ready',
      items: [sampleCustomer],
      total: 1,
    })
  })

  afterEach(() => {
    if (originalApiMode === undefined) {
      delete process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE
    } else {
      process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE = originalApiMode
    }
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('shows the Greek sentence from serverEl.ts and never raw English when 503 carries QUOTE_NO_COURIER in Greek', async () => {
    const rawEnglish = 'No couriers are currently available to fulfill this delivery quote.'
    global.fetch = jest.fn().mockResolvedValue(
      mockQuote503Response({
        error: true,
        result: [{ statusCode: 503, code: 'QUOTE_NO_COURIER', message: rawEnglish }],
      }),
    )

    render(
      <I18nextProvider i18n={createI18n('el')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    await fillAndClickGetPrice('el')

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/partner-proxy/delivery-quotes',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(
      await screen.findByText('Δεν υπάρχει διαθέσιμος διανομέας αυτή τη στιγμή.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(rawEnglish)).not.toBeInTheDocument()
  })

  it('shows the English sentence from serverEn.ts when 503 carries QUOTE_NO_COURIER in English', async () => {
    // Pass a different raw message to confirm English renders from serverEn.ts by code, not raw message.
    const rawMessage = 'Different English message from backend'
    global.fetch = jest.fn().mockResolvedValue(
      mockQuote503Response({
        error: true,
        result: [{ statusCode: 503, code: 'QUOTE_NO_COURIER', message: rawMessage }],
      }),
    )

    render(
      <I18nextProvider i18n={createI18n('en')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    await fillAndClickGetPrice('en')

    expect(
      await screen.findByText(
        'No couriers are currently available to fulfill this delivery quote.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(rawMessage)).not.toBeInTheDocument()
  })

  it('shows the Greek sentence from serverEl.ts and never raw English when 503 carries QUOTE_OUTSIDE_AREA in Greek', async () => {
    const rawEnglish = 'Pickup or dropoff location is beyond the geo area this instance serves.'
    global.fetch = jest.fn().mockResolvedValue(
      mockQuote503Response({
        error: true,
        result: [{ statusCode: 503, code: 'QUOTE_OUTSIDE_AREA', message: rawEnglish }],
      }),
    )

    render(
      <I18nextProvider i18n={createI18n('el')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    await fillAndClickGetPrice('el')

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/partner-proxy/delivery-quotes',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(
      await screen.findByText(
        'Η παραλαβή ή η παράδοση είναι εκτός της περιοχής που εξυπηρετεί ο συνεταιρισμός.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(rawEnglish)).not.toBeInTheDocument()
  })

  it('shows the English sentence from serverEn.ts when 503 carries QUOTE_OUTSIDE_AREA in English', async () => {
    const rawEnglish = 'Pickup or dropoff location is beyond the geo area this instance serves.'
    global.fetch = jest.fn().mockResolvedValue(
      mockQuote503Response({
        error: true,
        result: [{ statusCode: 503, code: 'QUOTE_OUTSIDE_AREA', message: rawEnglish }],
      }),
    )

    render(
      <I18nextProvider i18n={createI18n('en')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    await fillAndClickGetPrice('en')

    expect(
      await screen.findByText(
        'Pickup or dropoff location is beyond the geo area this instance serves.',
      ),
    ).toBeInTheDocument()
  })

  it('shows the Greek quote refusal on a multi-box order when partner quote answers 503 QUOTE_NO_COURIER', async () => {
    const rawEnglish = 'No couriers are currently available to fulfill this delivery quote.'
    global.fetch = jest.fn().mockResolvedValue(
      mockQuote503Response({
        error: true,
        result: [{ statusCode: 503, code: 'QUOTE_NO_COURIER', message: rawEnglish }],
      }),
    )

    render(
      <I18nextProvider i18n={createI18n('el')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    await fillAndClickGetPrice('el', { boxes: 2 })

    expect(
      await screen.findByText('Δεν υπάρχει διαθέσιμος διανομέας αυτή τη στιγμή.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(rawEnglish)).not.toBeInTheDocument()
  })

  // Row 263: a quote refused during a dispatch stop shows the admin's written reason after the stop sentence,
  // joined with a colon (review ruling), in the reader's language. The 503 body is the backend's refusalBody:
  // the code, its values (reasonText among them) and the English that already ends with the words.
  const stopWords = 'Road closed at the port'
  const stopRefusal = {
    error: true,
    result: [
      {
        statusCode: 503,
        code: 'DISPATCH_STOPPED_RESTAURANT_OPEN',
        message: `Delivery is stopped until dispatch restarts (other reasons): ${stopWords}`,
        params: { reason: 'OTHER', reasonText: stopWords },
      },
    ],
  }

  it('shows a dispatch stop refusal with its written reason in English (row 263)', async () => {
    global.fetch = jest.fn().mockResolvedValue(mockQuote503Response(stopRefusal))

    render(
      <I18nextProvider i18n={createI18n('en')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    await fillAndClickGetPrice('en')

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/partner-proxy/delivery-quotes',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(
      await screen.findByText(`Delivery is stopped until dispatch restarts (other reasons): ${stopWords}`),
    ).toBeInTheDocument()
  })

  it('shows a dispatch stop refusal with its written reason, untranslated, in Greek (row 263)', async () => {
    global.fetch = jest.fn().mockResolvedValue(mockQuote503Response(stopRefusal))

    render(
      <I18nextProvider i18n={createI18n('el')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    await fillAndClickGetPrice('el')

    expect(
      await screen.findByText(`Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (άλλοι λόγοι): ${stopWords}`),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(`Delivery is stopped until dispatch restarts (other reasons): ${stopWords}`),
    ).not.toBeInTheDocument()
  })

  it('falls back to the server message when a 503 carries an unknown refusal code', async () => {
    const newerBackendEnglish = 'Service temporarily limited to scheduled orders.'
    global.fetch = jest.fn().mockResolvedValue(
      mockQuote503Response({
        error: true,
        result: [{ statusCode: 503, code: 'UNKNOWN_FUTURE_QUOTE_CODE', message: newerBackendEnglish }],
      }),
    )

    render(
      <I18nextProvider i18n={createI18n('el')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    await fillAndClickGetPrice('el')

    expect(await screen.findByText(newerBackendEnglish)).toBeInTheDocument()
  })

  it('shows the Greek form fallback when a 503 carries no error message body at all', async () => {
    global.fetch = jest.fn().mockResolvedValue(mockQuote503Response(null))

    render(
      <I18nextProvider i18n={createI18n('el')}>
        <CreateDeliveryForm />
      </I18nextProvider>,
    )

    await fillAndClickGetPrice('el')

    expect(
      await screen.findByText('Η τιμή δεν υπολογίστηκε. Δοκιμάστε ξανά.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Request failed \(HTTP 503\)/)).not.toBeInTheDocument()
  })
})
