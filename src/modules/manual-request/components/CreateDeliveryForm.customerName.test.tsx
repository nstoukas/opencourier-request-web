// Row 249: the customer's name keeps to 100 characters on the order form.
// The form refuses a longer name before Get price asks for anything, in English and Greek; a name of 100 characters
// with spaces around it goes through trimmed; the counter counts the trimmed name. If the backend refuses a name
// anyway (CUSTOMER_NAME_LENGTH), the restaurant reads the backend's sentence in its own language. The profile's name
// (sent as the pickup contact and business name) over 100 is said on the form, before the backend would refuse it.
// Exercises the real manualRequestFetch and mutations against a mocked partner proxy, as the app calls it.
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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

// Keep the real quote and delivery mutations (and manualRequestFetch), so a refusal flows from the proxy's answer.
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

const profile: PartnerProfileDto = {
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

// A saved customer with a confirmed point, so Get price runs without the map. Its phone is no fixture's.
const savedCustomer = {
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
  lastUsedAt: '2026-12-10T10:00:00Z',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-10T10:00:00Z',
}

const quote = {
  id: 'quote-249',
  quoteRangeFrom: 350,
  quoteRangeTo: 350,
  currency: 'EUR',
  duration: 12,
  distance: 1.5,
  distanceUnit: 'km',
  dropoffEta: null,
}

function okResponse(result: unknown) {
  return {
    ok: true,
    status: 200,
    text: () => Promise.resolve(JSON.stringify({ result })),
  } as unknown as Response
}

function refusalResponse(status: number, wrapped: Record<string, unknown>) {
  return {
    ok: false,
    status,
    statusText: 'Bad Request',
    json: () => Promise.resolve({ error: true, result: [wrapped] }),
  } as unknown as Response
}

// The partner proxy as the browser sees it: quotes answer a price, deliveries answer what the test chooses.
function mockProxy(deliveryAnswer: () => Response) {
  global.fetch = jest.fn().mockImplementation((url: string) => {
    if (url.includes('/delivery-quotes')) {
      return Promise.resolve(
        okResponse({ ...quote, expiresAt: new Date(Date.now() + 600_000).toISOString(), createdAt: new Date().toISOString() }),
      )
    }
    if (url.endsWith('/deliveries')) return Promise.resolve(deliveryAnswer())
    return Promise.resolve(okResponse(null))
  })
}

function callsTo(suffix: string): any[] {
  return (global.fetch as jest.Mock).mock.calls.filter(([url]) => String(url).endsWith(suffix))
}

const WORDS = {
  en: { edit: 'Edit', name: 'Customer name', small: 'Small', ready: '15 min', total: /Order total/i, getPrice: 'Get price', send: 'Send order' },
  el: { edit: 'Επεξεργασία', name: 'Όνομα πελάτη', small: 'Μικρό', ready: '15 λεπτά', total: /Σύνολο παραγγελίας/i, getPrice: 'Λήψη τιμής', send: 'Αποστολή παραγγελίας' },
}

function renderForm(lang: 'en' | 'el') {
  return render(
    <I18nextProvider i18n={createI18n(lang)}>
      <CreateDeliveryForm />
    </I18nextProvider>,
  )
}

// Picks the saved customer, opens its fields, and fills everything Get price needs except the name.
function pickCustomerAndFillOrder(lang: 'en' | 'el') {
  const words = WORDS[lang]
  fireEvent.click(screen.getByText('Maria Papadaki').closest('[role="option"]')!)
  fireEvent.click(screen.getByRole('button', { name: words.edit }))
  fireEvent.click(screen.getByRole('radio', { name: words.small }))
  fireEvent.click(screen.getByRole('radio', { name: words.ready }))
  fireEvent.change(screen.getByLabelText(words.total), { target: { value: '12,50' } })
}

function nameInput(lang: 'en' | 'el') {
  return screen.getByLabelText(WORDS[lang].name)
}

async function clickGetPrice(lang: 'en' | 'el') {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: WORDS[lang].getPrice }))
  })
}

describe('CreateDeliveryForm: the customer name keeps to 100 characters (row 249)', () => {
  const originalFetch = global.fetch
  const originalApiMode = process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE
  const goToManualRequestStatus = jest.fn()

  beforeEach(() => {
    jest.resetAllMocks()
    // Partner mode: quotes and deliveries go through /api/partner-proxy.
    process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE = 'partner'
    ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({ data: profile, isLoading: false, error: undefined })
    ;(useRequestPageNavigator as jest.Mock).mockReturnValue({ goToManualRequestStatus })
    ;(saveCustomerAfterOrder as jest.Mock).mockResolvedValue('none')
    ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({ status: 'ready', items: [savedCustomer], total: 1 })
    mockProxy(() => okResponse({ id: 'del-249', status: 'WAITING_FOR_ACCEPT' }))
  })

  afterEach(() => {
    if (originalApiMode === undefined) delete process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE
    else process.env.NEXT_PUBLIC_MANUAL_REQUEST_API_MODE = originalApiMode
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  describe('a name over 100 characters is refused in the form', () => {
    it('refuses 101 characters with "Keep this to 100 characters" and asks for no price (English)', async () => {
      renderForm('en')
      pickCustomerAndFillOrder('en')
      fireEvent.change(nameInput('en'), { target: { value: 'a'.repeat(101) } })

      await clickGetPrice('en')

      expect(await screen.findByText('Keep this to 100 characters')).toBeInTheDocument()
      expect(callsTo('/delivery-quotes')).toHaveLength(0)
      expect(screen.queryByRole('button', { name: 'Send order' })).not.toBeInTheDocument()
    })

    it('refuses 101 characters with «Έως 100 χαρακτήρες» and asks for no price (Greek)', async () => {
      renderForm('el')
      pickCustomerAndFillOrder('el')
      fireEvent.change(nameInput('el'), { target: { value: 'Ε'.repeat(101) } })

      await clickGetPrice('el')

      expect(await screen.findByText('Έως 100 χαρακτήρες')).toBeInTheDocument()
      expect(callsTo('/delivery-quotes')).toHaveLength(0)
    })

    it('refuses a saved customer whose name is already over 100, and shows the whole name in the field', async () => {
      const longName = 'Ν'.repeat(150)
      ;(useSavedCustomerSearch as jest.Mock).mockReturnValue({
        status: 'ready',
        items: [{ ...savedCustomer, name: longName }],
        total: 1,
      })
      renderForm('en')
      fireEvent.click(screen.getByText(longName).closest('[role="option"]')!)
      fireEvent.click(screen.getByRole('radio', { name: 'Small' }))
      fireEvent.click(screen.getByRole('radio', { name: '15 min' }))
      fireEvent.change(screen.getByLabelText(/Order total/i), { target: { value: '12,50' } })

      await clickGetPrice('en')

      // The refusal opens the customer's fields: the name is there whole, not cut to the limit.
      expect(await screen.findByText('Keep this to 100 characters')).toBeInTheDocument()
      expect(nameInput('en')).toHaveValue(longName)
      expect(nameInput('en')).not.toHaveAttribute('maxlength')
      expect(callsTo('/delivery-quotes')).toHaveLength(0)
    })
  })

  describe('exactly 100 characters, counted after the trim, is sent', () => {
    it('a name of 100 characters with spaces around it is priced and sent trimmed', async () => {
      const name = 'b'.repeat(100)
      renderForm('en')
      pickCustomerAndFillOrder('en')
      fireEvent.change(nameInput('en'), { target: { value: `   ${name}   ` } })

      await clickGetPrice('en')
      fireEvent.click(await screen.findByRole('button', { name: 'Send order' }))

      await waitFor(() => expect(callsTo('/deliveries')).toHaveLength(1))
      const body = JSON.parse(callsTo('/deliveries')[0][1].body)
      expect(body.dropoffName).toBe(name)
      expect(screen.queryByText('Keep this to 100 characters')).not.toBeInTheDocument()
    })
  })

  describe('the counter counts the trimmed name', () => {
    it('shows nothing under 80, "85 / 100" for 85 with spaces around, and a red "101 / 100" over the limit', () => {
      renderForm('en')
      pickCustomerAndFillOrder('en')

      fireEvent.change(nameInput('en'), { target: { value: 'c'.repeat(79) } })
      expect(screen.queryByText(/\/ 100$/)).not.toBeInTheDocument()

      fireEvent.change(nameInput('en'), { target: { value: `  ${'c'.repeat(85)}  ` } })
      expect(screen.getByText('85 / 100')).toBeInTheDocument()

      fireEvent.change(nameInput('en'), { target: { value: 'c'.repeat(101) } })
      expect(screen.getByText('101 / 100')).toHaveClass('text-destructive')
    })
  })

  describe("the backend's refusal is read in the restaurant's language", () => {
    const backendEnglish = 'Write the customer name in 100 characters or fewer.'

    function backendRefusesName() {
      mockProxy(() => refusalResponse(400, { statusCode: 400, code: 'CUSTOMER_NAME_LENGTH', message: backendEnglish }))
    }

    it('shows the Greek sentence for CUSTOMER_NAME_LENGTH, never the English, when Send order is refused', async () => {
      backendRefusesName()
      renderForm('el')
      pickCustomerAndFillOrder('el')
      fireEvent.change(nameInput('el'), { target: { value: 'Μαρία' } })

      await clickGetPrice('el')
      fireEvent.click(await screen.findByRole('button', { name: WORDS.el.send }))

      expect(await screen.findByText('Γράψτε το όνομα του πελάτη σε έως 100 χαρακτήρες.')).toBeInTheDocument()
      expect(screen.queryByText(backendEnglish)).not.toBeInTheDocument()
      expect(goToManualRequestStatus).not.toHaveBeenCalled()
    })

    it('shows the English sentence for CUSTOMER_NAME_LENGTH when Send order is refused', async () => {
      backendRefusesName()
      renderForm('en')
      pickCustomerAndFillOrder('en')
      fireEvent.change(nameInput('en'), { target: { value: 'Maria' } })

      await clickGetPrice('en')
      fireEvent.click(await screen.findByRole('button', { name: 'Send order' }))

      expect(await screen.findByText(backendEnglish)).toBeInTheDocument()
      expect(goToManualRequestStatus).not.toHaveBeenCalled()
    })
  })

  describe("the profile's name over 100 is said before any price (ruling: the pickup names)", () => {
    it('says the profile name is too long in English, and Get price stays off', async () => {
      ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({
        data: { ...profile, name: 'R'.repeat(101) },
        isLoading: false,
        error: undefined,
      })
      renderForm('en')

      // Said twice on purpose: in the pickup block at the top of the form (row 249's ruling: said first, the form
      // has no box for the name), and again by the price bar beside the greyed Get price (row 248).
      const sentence = 'Your restaurant name in the profile is over 100 characters.'
      expect(within(screen.getByTestId('pickup-readonly')).getByText(sentence)).toBeInTheDocument()
      expect(screen.getByTestId('price-bar-blocked')).toHaveTextContent(sentence)
      expect(screen.getByRole('button', { name: 'Get price' })).toBeDisabled()
      expect(callsTo('/delivery-quotes')).toHaveLength(0)
    })

    it('says the profile name is too long in Greek', () => {
      ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({
        data: { ...profile, name: 'Ρ'.repeat(101) },
        isLoading: false,
        error: undefined,
      })
      renderForm('el')

      // In the pickup block, and again by the price bar beside the greyed button (row 248).
      const sentence = 'Το όνομα του καταστήματος στο προφίλ ξεπερνά τους 100 χαρακτήρες.'
      expect(within(screen.getByTestId('pickup-readonly')).getByText(sentence)).toBeInTheDocument()
      expect(screen.getByTestId('price-bar-blocked')).toHaveTextContent(sentence)
      expect(screen.getByRole('button', { name: 'Λήψη τιμής' })).toBeDisabled()
    })

    it('a profile name of 100 characters with spaces around it is usable, and both pickup names go out trimmed', async () => {
      const name = 'P'.repeat(100)
      ;(usePartnerProfileQuery as jest.Mock).mockReturnValue({
        data: { ...profile, name: `  ${name}  ` },
        isLoading: false,
        error: undefined,
      })
      renderForm('en')
      expect(screen.queryByText('Your restaurant name in the profile is over 100 characters.')).not.toBeInTheDocument()
      pickCustomerAndFillOrder('en')

      await clickGetPrice('en')
      fireEvent.click(await screen.findByRole('button', { name: 'Send order' }))

      await waitFor(() => expect(callsTo('/deliveries')).toHaveLength(1))
      const body = JSON.parse(callsTo('/deliveries')[0][1].body)
      // The backend counts the names as sent, so what goes out must be the 100 the form counted.
      expect(body.pickupName).toBe(name)
      expect(body.pickupBusinessName).toBe(name)
    })
  })
})
