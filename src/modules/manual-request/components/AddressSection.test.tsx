import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { useForm, FormProvider } from 'react-hook-form'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../../i18n/createI18n'
import { NO_ANSWER_CODE } from '../../../i18n/serverText'
import { onPartnerUnauthorized } from '../../../api/partnerSessionEvents'
import { AddressSection } from './AddressSection'
import { addressPinKey } from '../utils/geocode'

// Helper matching the partner proxy + backend { result } envelope that manualRequestFetch reads.
function okSearchResponse(results: unknown) {
  return {
    ok: true,
    status: 200,
    text: () => Promise.resolve(JSON.stringify({ error: false, result: results })),
  }
}

// Helper matching a backend or proxy error response read by manualRequestFetch.
function errorSearchResponse(status: number, body: unknown, statusText = '') {
  return {
    ok: false,
    status,
    statusText,
    json: () => Promise.resolve(body),
  }
}

describe('AddressSection (/src/modules/manual-request/components/AddressSection.tsx)', () => {
  const originalFetch = global.fetch

  function AddressSectionWrapper({
    prefix = 'dropoff',
    label = 'Dropoff Address',
    compact = false,
    initialQuery = '',
    defaultTown = '',
    onPick,
    onFormReady,
  }: {
    prefix?: 'pickup' | 'dropoff'
    label?: string
    compact?: boolean
    initialQuery?: string
    defaultTown?: string
    onPick?: (pick: { pinKey: string; numberFromTyping: boolean }) => void
    onFormReady?: (methods: any) => void
  }) {
    const methods = useForm({
      defaultValues: {
        [`${prefix}Address`]: {
          streetAddress: [''],
          houseNumber: '',
          city: '',
          state: '',
          zipCode: '',
          countryCode: '',
          formattedAddress: '',
        },
        [`${prefix}Latitude`]: undefined,
        [`${prefix}Longitude`]: undefined,
      },
    })

    React.useEffect(() => {
      if (onFormReady) onFormReady(methods)
    }, [methods, onFormReady])

    return (
      <FormProvider {...methods}>
        <AddressSection
          control={methods.control as any}
          prefix={prefix}
          label={label}
          compact={compact}
          initialQuery={initialQuery}
          defaultTown={defaultTown}
          onPick={onPick}
        />
      </FormProvider>
    )
  }

  beforeEach(() => {
    jest.resetAllMocks()
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  // Spec 0095 (AC-13): on the order form the part's heading already says "Address", so the label is not drawn.
  describe('the search box’s label', () => {
    it('on the order form still names the box, and is for screen readers only', () => {
      render(<AddressSectionWrapper label="Address" />)
      const box = screen.getByRole('textbox', { name: 'Address' })
      expect(screen.getByText('Address', { selector: 'label' })).toHaveClass('sr-only')
      expect(screen.getByText('Address', { selector: 'label' })).toHaveAttribute('for', box.id)
    })

    it('in the customer dialog (compact) is on show', () => {
      render(<AddressSectionWrapper label="Address" compact={true} />)
      expect(screen.getByText('Address', { selector: 'label' })).not.toHaveClass('sr-only')
    })
  })

  // Row 401 (R7): on a phone the button shows the glass alone, so the box keeps room for the house number. jsdom lays
  // nothing out: this pins the classes, the width itself needs a browser.
  describe.each([
    ['the order form', false],
    ['the saved customer dialog', true],
  ])('the search button in %s', (_where, compact) => {
    it("keeps the name Search and hides the word below the sm width", () => {
      render(<AddressSectionWrapper label="Address" compact={compact} />)

      const word = screen.getByRole('button', { name: 'Search' }).querySelector('span:last-child')
      expect(word).toHaveTextContent('Search')
      expect(word).toHaveClass('sr-only', 'sm:not-sr-only')
    })
  })

  describe('orderForm mode (compact=false)', () => {
    it('does not render the clear button when the search input is empty', () => {
      render(<AddressSectionWrapper />)
      expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
    })

    it('displays the clear button with accessible name "Clear search" once search box has text', () => {
      render(<AddressSectionWrapper />)
      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')

      fireEvent.change(searchInput, { target: { value: 'Ermou 120, Volos' } })

      const clearButton = screen.getByRole('button', { name: 'Clear search' })
      expect(clearButton).toBeInTheDocument()
    })

    it('empties the search input and hides the clear button when clicked', () => {
      render(<AddressSectionWrapper />)
      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')

      fireEvent.change(searchInput, { target: { value: 'Dimitriados 50' } })
      const clearButton = screen.getByRole('button', { name: 'Clear search' })
      expect(clearButton).toBeInTheDocument()

      fireEvent.click(clearButton)

      expect(searchInput).toHaveValue('')
      expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
    })

    it('AC-10: picking a search result fills the street in Greek order (name then number: "Iasonos 12")', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okSearchResponse([
          {
            place_id: 1234,
            display_name: 'Iasonos 12, Volos 38221, Greece',
            lat: '39.362',
            lon: '22.945',
            address: { road: 'Iasonos', house_number: '12', city: 'Volos', postcode: '38221', country_code: 'gr' },
          },
        ]),
      )

      let formMethods: any
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Iasonos 12' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const resultButton = await screen.findByRole('button', { name: /Iasonos 12\s*Volos/ })
      expect(resultButton).toHaveTextContent('Iasonos 12Volos 38221')
      await act(async () => {
        fireEvent.click(resultButton)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('Iasonos 12')
      expect(formMethods.getValues('dropoffAddress.houseNumber')).toBe('')
      expect(formMethods.getValues('dropoffAddress.city')).toBe('Volos')
      expect(formMethods.getValues('dropoffAddress.zipCode')).toBe('38221')
      expect(formMethods.getValues('dropoffAddress.countryCode')).toBe('GR')
      expect(formMethods.getValues('dropoffLatitude')).toBe(39.362)
      expect(formMethods.getValues('dropoffLongitude')).toBe(22.945)
      // Spec 0071 (AC-5): search box displays short "street number, town", not display_name.
      expect(searchInput).toHaveValue('Iasonos 12, Volos')
    })

    it('Clear search empties street, formattedAddress, zipCode, and map coordinates (0, 0), and keeps city', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okSearchResponse([
          {
            place_id: 1234,
            display_name: 'Iasonos 12, Volos 38221, Greece',
            lat: '39.362',
            lon: '22.945',
            address: { road: 'Iasonos', house_number: '12', city: 'Volos', postcode: '38221', country_code: 'gr' },
          },
        ]),
      )

      let formMethods: any
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Iasonos 12' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const resultButton = await screen.findByRole('button', { name: /Iasonos 12\s*Volos/ })
      await act(async () => {
        fireEvent.click(resultButton)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('Iasonos 12')
      expect(formMethods.getValues('dropoffAddress.formattedAddress')).toBe('Iasonos 12, Volos 38221')
      expect(formMethods.getValues('dropoffAddress.zipCode')).toBe('38221')
      expect(formMethods.getValues('dropoffLatitude')).toBe(39.362)
      expect(formMethods.getValues('dropoffLongitude')).toBe(22.945)
      expect(formMethods.getValues('dropoffAddress.city')).toBe('Volos')

      const clearButton = screen.getByRole('button', { name: 'Clear search' })
      expect(clearButton).toBeInTheDocument()
      fireEvent.click(clearButton)

      expect(searchInput).toHaveValue('')
      expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('')
      expect(formMethods.getValues('dropoffAddress.formattedAddress')).toBe('')
      expect(formMethods.getValues('dropoffAddress.zipCode')).toBe('')
      expect(formMethods.getValues('dropoffLatitude')).toBe(0)
      expect(formMethods.getValues('dropoffLongitude')).toBe(0)
      expect(formMethods.getValues('dropoffAddress.city')).toBe('Volos')
    })

    it('AC-10: "Can\'t find it? Type it" opens Street and number plus Town prefilled from defaultTown', () => {
      let formMethods: any
      render(<AddressSectionWrapper defaultTown="Volos" onFormReady={(m) => (formMethods = m)} />)

      expect(screen.queryByLabelText(/Street and number/i)).not.toBeInTheDocument()
      expect(screen.queryByLabelText(/Town/i)).not.toBeInTheDocument()

      const typeLink = screen.getByRole('button', { name: "Can't find it? Type it" })
      act(() => {
        fireEvent.click(typeLink)
      })

      expect(screen.getByLabelText(/Street and number/i)).toBeInTheDocument()
      const townInput = screen.getByLabelText(/Town/i)
      expect(townInput).toBeInTheDocument()
      expect(townInput).toHaveValue('Volos')
      expect(formMethods.getValues('dropoffAddress.city')).toBe('Volos')
    })

    it('AC-10 & AC-13: street validation error displays message and automatically opens typed fields', async () => {
      function WrapperWithTrigger() {
        const methods = useForm({
          defaultValues: {
            dropoffAddress: {
              streetAddress: [''],
              houseNumber: '',
              city: '',
              state: '',
              zipCode: '',
              countryCode: '',
              formattedAddress: '',
            },
          },
        })

        return (
          <FormProvider {...methods}>
            <AddressSection control={methods.control as any} prefix="dropoff" label="Address" />
            <button
              type="button"
              onClick={() => {
                act(() => {
                  methods.setError('dropoffAddress.streetAddress.0', {
                    type: 'manual',
                    message: 'Search the address and pick a result, or type it',
                  })
                })
              }}
            >
              Trigger Error
            </button>
          </FormProvider>
        )
      }

      render(<WrapperWithTrigger />)

      // Initially typed fields are closed
      expect(screen.queryByLabelText(/Street and number/i)).not.toBeInTheDocument()

      // Trigger street error (e.g. Get price with empty street)
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Trigger Error' }))
      })

      // Shows sentence under the search box
      expect(screen.getByText('Search the address and pick a result, or type it')).toBeInTheDocument()

      // Typed fields automatically open
      expect(screen.getByLabelText(/Street and number/i)).toBeInTheDocument()
    })
  })

  describe('Spec 0073: own address service via partner proxy (AC-1 & AC-3)', () => {
    it('AC-1: calls /api/partner-proxy/address-search with encoded q (Greek, spaces, &) and limit=10, never an outside host', async () => {
      const fetchMock = jest.fn().mockResolvedValue(okSearchResponse([]))
      global.fetch = fetchMock

      render(<AddressSectionWrapper />)

      fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), {
        target: { value: 'Κουμουνδούρου & Ιάσονος 20' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      // Empty answer shows existing address.noResults and keeps typed fields closed.
      expect(await screen.findByText('Nothing found in our area. Try the street alone, or type the address.')).toBeInTheDocument()
      expect(screen.queryByLabelText(/Street and number/i)).not.toBeInTheDocument()

      expect(fetchMock).toHaveBeenCalledTimes(1)
      const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit]
      expect(calledUrl.startsWith('/api/partner-proxy/address-search?')).toBe(true)
      expect(calledUrl).not.toMatch(/^https?:\/\//i)
      const parsed = new URL(calledUrl, 'http://localhost:3090')
      expect(parsed.pathname).toBe('/api/partner-proxy/address-search')
      expect(parsed.searchParams.get('q')).toBe('Κουμουνδούρου & Ιάσονος 20')
      expect(parsed.searchParams.get('limit')).toBe('10')
      expect(parsed.searchParams.has('viewbox')).toBe(false)
      expect(init.credentials).toBe('same-origin')
    })

    it('AC-3 (order form): 503 ADDRESS_SEARCH_UNAVAILABLE shows the unavailable line (EN and EL) and opens typed fields at once', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        errorSearchResponse(503, {
          error: true,
          result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
        }),
      )

      const { unmount } = render(<AddressSectionWrapper defaultTown="Volos" />)

      expect(screen.queryByLabelText(/Street and number/i)).not.toBeInTheDocument()

      fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(
        await screen.findByText("Search isn't answering. Type the address and place the pin."),
      ).toBeInTheDocument()
      expect(screen.getByLabelText(/Street and number/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/Town/i)).toHaveValue('Volos')

      unmount()

      // Greek portal wording
      const elI18n = createI18n('el')
      render(
        <I18nextProvider i18n={elI18n}>
          <AddressSectionWrapper defaultTown="Βόλος" />
        </I18nextProvider>,
      )

      fireEvent.change(screen.getByPlaceholderText('π.χ. Ιάσονος 12'), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Αναζήτηση' }))

      expect(
        await screen.findByText('Η αναζήτηση δεν απαντά. Γράψτε τη διεύθυνση και βάλτε την πινέζα.'),
      ).toBeInTheDocument()
      expect(screen.getByLabelText(/Οδός και αριθμός/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/Πόλη/i)).toHaveValue('Βόλος')
    })

    it('AC-3 (order form): proxy 502 no answer, helper timeout (AbortError), 400, and unexpected errors each show the unavailable line and open typed fields', async () => {
      const abortErr = new Error('The operation was aborted')
      abortErr.name = 'AbortError'

      const failures: Array<{ name: string; setup: () => void }> = [
        {
          name: 'proxy 502 with NO_ANSWER',
          setup: () => {
            global.fetch = jest.fn().mockResolvedValue(
              errorSearchResponse(502, { message: 'Backend unreachable.', code: NO_ANSWER_CODE }),
            )
          },
        },
        {
          name: 'request helper timeout (AbortError)',
          setup: () => {
            global.fetch = jest.fn().mockRejectedValue(abortErr)
          },
        },
        {
          name: '400 refused query',
          setup: () => {
            global.fetch = jest.fn().mockResolvedValue(
              errorSearchResponse(400, { error: true, result: [{ message: 'q too long', statusCode: 400 }] }),
            )
          },
        },
        {
          name: 'unexpected 500 error',
          setup: () => {
            global.fetch = jest.fn().mockResolvedValue(errorSearchResponse(500, { message: 'Internal server error' }))
          },
        },
      ]

      for (const scenario of failures) {
        scenario.setup()
        const { unmount } = render(<AddressSectionWrapper defaultTown="Volos" />)

        fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: 'Ιάσονος 12' } })
        fireEvent.click(screen.getByRole('button', { name: 'Search' }))

        expect(
          await screen.findByText("Search isn't answering. Type the address and place the pin."),
        ).toBeInTheDocument()
        expect(screen.getByLabelText(/Street and number/i)).toBeInTheDocument()
        expect(screen.getByLabelText(/Town/i)).toHaveValue('Volos')
        unmount()
      }
    })

    it('AC-3 (order form): 429 shows the too many requests sentence, renders no results, and leaves typed fields closed', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        errorSearchResponse(429, { message: 'ThrottlerException: Too Many Requests' }),
      )

      const { container } = render(<AddressSectionWrapper defaultTown="Volos" />)

      fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: 'Rate Limited Street' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(await screen.findByText('Too many requests. Wait a minute and try again.')).toBeInTheDocument()
      expect(container.querySelector('ul')).not.toBeInTheDocument()
      // Typed fields stay closed on 429; the "Can't find it? Type it" link stays in place.
      expect(screen.queryByLabelText(/Street and number/i)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: "Can't find it? Type it" })).toBeInTheDocument()
    })

    it('AC-3 (order form): 401 shows nothing in the section, leaves typed fields closed, and triggers session check', async () => {
      const listener = jest.fn()
      const unsubscribe = onPartnerUnauthorized(listener)
      global.fetch = jest.fn().mockResolvedValue(errorSearchResponse(401, { message: 'Unauthorized' }))

      try {
        const { container } = render(<AddressSectionWrapper defaultTown="Volos" />)

        fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: 'Ιάσονος 12' } })
        fireEvent.click(screen.getByRole('button', { name: 'Search' }))

        await waitFor(() => expect(listener).toHaveBeenCalledTimes(1))
        expect(screen.queryByText(/Search isn't answering/i)).not.toBeInTheDocument()
        expect(screen.queryByText(/Too many requests/i)).not.toBeInTheDocument()
        expect(container.querySelector('p.text-destructive')).not.toBeInTheDocument()
        expect(screen.queryByLabelText(/Street and number/i)).not.toBeInTheDocument()
      } finally {
        unsubscribe()
      }
    })
  })

  describe('compact mode (compact=true, for Customers dialog)', () => {
    it('does not render "Floor and doorbell" (moved to CustomerDialog in spec 0016), renders Street and City, with no postal code box', () => {
      render(<AddressSectionWrapper compact={true} />)
      expect(screen.queryByLabelText(/Floor and doorbell/i)).not.toBeInTheDocument()
      expect(screen.getByLabelText(/Street and number/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^City$/i)).toBeInTheDocument()
      // Spec 0096 (AC-26): the postal code has no box.
      expect(screen.queryByLabelText(/ZIP|Postal/i)).not.toBeInTheDocument()
    })

    it('hides State and Country inputs and the helper lines, and starts with initialQuery', () => {
      render(<AddressSectionWrapper compact={true} initialQuery="Iasonos 45, Volos" />)

      const searchInput = screen.getByPlaceholderText('Search address')
      expect(searchInput).toHaveValue('Iasonos 45, Volos')

      expect(screen.queryByLabelText(/State \/ Province/i)).not.toBeInTheDocument()
      expect(screen.queryByLabelText(/Country/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Autofill uses OpenStreetMap geocoding/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Coordinates are captured automatically/i)).not.toBeInTheDocument()
    })

    it('renders search results in the page flow (relative, not absolute)', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okSearchResponse([
          {
            place_id: 1234,
            display_name: 'Iasonos 45, Volos, GR',
            lat: '39.362',
            lon: '22.945',
            address: { road: 'Iasonos', house_number: '45', city: 'Volos' },
          },
        ]),
      )

      const { container } = render(<AddressSectionWrapper compact={true} initialQuery="Iasonos 45" />)

      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const resultItem = await screen.findByRole('button', { name: /^Iasonos 45\s*Volos/ })
      expect(resultItem).toBeInTheDocument()

      const resultsList = container.querySelector('ul')
      expect(resultsList).toHaveClass('relative')
      expect(resultsList).not.toHaveClass('absolute')
    })

    it('AC-3 (compact): 503 ADDRESS_SEARCH_UNAVAILABLE shows the unavailable line only and does NOT run openTyping', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        errorSearchResponse(503, {
          error: true,
          result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
        }),
      )

      // Passing defaultTown proves openTyping is NOT invoked in compact mode (openTyping would fill city with defaultTown).
      let formMethods: any
      render(<AddressSectionWrapper compact={true} defaultTown="Volos" onFormReady={(m) => (formMethods = m)} />)

      fireEvent.change(screen.getByPlaceholderText('Search address'), {
        target: { value: 'Κουμουνδούρου 20' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(
        await screen.findByText("Search isn't answering. Type the address and place the pin."),
      ).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: "Can't find it? Type it" })).not.toBeInTheDocument()
      expect(formMethods.getValues('dropoffAddress.city')).toBe('')
    })

    it('AC-3 (compact): 429 shows too many requests and 401 shows nothing in the section', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        errorSearchResponse(429, { message: 'ThrottlerException: Too Many Requests' }),
      )

      const { container } = render(<AddressSectionWrapper compact={true} />)

      const searchInput = screen.getByPlaceholderText('Search address')
      fireEvent.change(searchInput, { target: { value: 'Rate Limited Street' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      expect(await screen.findByText('Too many requests. Wait a minute and try again.')).toBeInTheDocument()
      expect(container.querySelector('ul')).not.toBeInTheDocument()

      // Now 401: clears the section error and shows nothing
      const listener = jest.fn()
      const unsubscribe = onPartnerUnauthorized(listener)
      global.fetch = jest.fn().mockResolvedValue(errorSearchResponse(401, { message: 'Unauthorized' }))
      try {
        fireEvent.click(screen.getByRole('button', { name: 'Search' }))
        await waitFor(() => expect(listener).toHaveBeenCalledTimes(1))
        expect(container.querySelector('p.text-destructive')).not.toBeInTheDocument()
      } finally {
        unsubscribe()
      }
    })

    it('in compact mode, Clear search empties only the box and leaves the form street and point as they were', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okSearchResponse([
          {
            place_id: 1234,
            display_name: 'Iasonos 45, Volos 38221, Greece',
            lat: '39.362',
            lon: '22.945',
            address: { road: 'Iasonos', house_number: '45', city: 'Volos', postcode: '38221' },
          },
        ]),
      )

      let formMethods: any
      render(<AddressSectionWrapper compact={true} onFormReady={(m) => (formMethods = m)} />)

      const searchInput = screen.getByPlaceholderText('Search address')
      fireEvent.change(searchInput, { target: { value: 'Iasonos 45' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const resultItem = await screen.findByRole('button', { name: /Iasonos 45\s*Volos/ })
      await act(async () => {
        fireEvent.click(resultItem)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('Iasonos 45')
      expect(formMethods.getValues('dropoffLatitude')).toBe(39.362)
      expect(formMethods.getValues('dropoffLongitude')).toBe(22.945)

      const clearButton = screen.getByRole('button', { name: 'Clear search' })
      expect(clearButton).toBeInTheDocument()
      fireEvent.click(clearButton)

      expect(searchInput).toHaveValue('')
      expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('Iasonos 45')
      expect(formMethods.getValues('dropoffLatitude')).toBe(39.362)
      expect(formMethods.getValues('dropoffLongitude')).toBe(22.945)
    })
  })

  describe('Spec 0071: addresses keep their house number (AC-1, AC-3, AC-4, AC-5, AC-7)', () => {
    it('AC-3 & AC-4 (with spec 0073 AC-1): calls the same /api/partner-proxy/address-search route with limit=10 in both English and Greek portals', async () => {
      const fetchMock = jest.fn().mockResolvedValue(okSearchResponse([]))
      global.fetch = fetchMock

      // English portal
      const { unmount } = render(<AddressSectionWrapper />)
      fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
      const enUrl = new URL(fetchMock.mock.calls[0][0] as string, 'http://localhost:3090')
      expect(enUrl.pathname).toBe('/api/partner-proxy/address-search')
      expect(enUrl.searchParams.get('q')).toBe('Κουμουνδούρου 20')
      expect(enUrl.searchParams.get('limit')).toBe('10')

      unmount()

      // Greek portal
      const elI18n = createI18n('el')
      render(
        <I18nextProvider i18n={elI18n}>
          <AddressSectionWrapper />
        </I18nextProvider>,
      )
      fireEvent.change(screen.getByPlaceholderText('π.χ. Ιάσονος 12'), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Αναζήτηση' }))

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
      const elUrl = new URL(fetchMock.mock.calls[1][0] as string, 'http://localhost:3090')
      expect(elUrl.pathname).toBe('/api/partner-proxy/address-search')
      expect(elUrl.searchParams.get('q')).toBe('Κουμουνδούρου 20')
      expect(elUrl.searchParams.get('limit')).toBe('10')
    })

    it('AC-4: collapses duplicate shown lines, caps at 5, shows muted postcode, and falls back to display_name without a road', async () => {
      const rawResults = [
        // Two results with different display_name (suburb) but identical shown line must collapse to 1
        {
          place_id: 1,
          display_name: 'Κουμουνδούρου, Άγιος Νικόλαος, Βόλος, 38221, Ελλάδα',
          lat: '39.361',
          lon: '22.946',
          address: { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221' },
        },
        {
          place_id: 2,
          display_name: 'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
          lat: '39.362',
          lon: '22.947',
          address: { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221' },
        },
        // Same street in another town stays distinct
        {
          place_id: 3,
          display_name: 'Κουμουνδούρου, Νέα Ιωνία, 38446, Ελλάδα',
          lat: '39.371',
          lon: '22.930',
          address: { road: 'Κουμουνδούρου', town: 'Νέα Ιωνία', postcode: '38446' },
        },
        // Roadless result falls back to display_name
        {
          place_id: 4,
          display_name: 'Πλατεία Αγίου Νικολάου, Βόλος',
          lat: '39.360',
          lon: '22.945',
          address: { city: 'Βόλος', postcode: '38221' },
        },
        // Three more distinct streets so 6 distinct exist total; list must cap at 5
        {
          place_id: 5,
          display_name: 'Ιάσονος, Βόλος, 38221',
          lat: '39.359',
          lon: '22.944',
          address: { road: 'Ιάσονος', city: 'Βόλος', postcode: '38221' },
        },
        {
          place_id: 6,
          display_name: 'Ερμού, Βόλος, 38221',
          lat: '39.358',
          lon: '22.943',
          address: { road: 'Ερμού', city: 'Βόλος', postcode: '38221' },
        },
        {
          place_id: 7,
          display_name: 'Δημητριάδος, Βόλος, 38221',
          lat: '39.357',
          lon: '22.942',
          address: { road: 'Δημητριάδος', city: 'Βόλος', postcode: '38221' },
        },
      ]

      global.fetch = jest.fn().mockResolvedValue(okSearchResponse(rawResults))

      const { container } = render(<AddressSectionWrapper />)
      fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: 'Κουμουνδούρου' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      await screen.findByText('Πλατεία Αγίου Νικολάου, Βόλος')

      const items = container.querySelectorAll('ul > li')
      expect(items).toHaveLength(5)
      // The street over the town and postcode, muted (spec 0095, AC-13), not the long display_name
      expect(items[0].textContent).toBe('ΚουμουνδούρουΒόλος 38221')
      expect(items[0].querySelector('span.text-muted-foreground')).toHaveTextContent('Βόλος 38221')
      expect(items[1].textContent).toBe('ΚουμουνδούρουΝέα Ιωνία 38446')
      expect(items[2].textContent).toBe('Πλατεία Αγίου Νικολάου, Βόλος')
      expect(items[3].textContent).toBe('ΙάσονοςΒόλος 38221')
      expect(items[4].textContent).toBe('ΕρμούΒόλος 38221')
      // 6th distinct result (Δημητριάδος) is dropped by the cap of 5
      expect(screen.queryByText(/Δημητριάδος/)).not.toBeInTheDocument()
    })

    it('AC-1, AC-5, AC-7: picking a no-number result keeps the typed number, composes formattedAddress, shortens the box text, and calls onPick with numberFromTyping=true', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okSearchResponse([
          {
            place_id: 10,
            display_name: 'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
            lat: '39.3615',
            lon: '22.9465',
            address: { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
          },
        ]),
      )

      let formMethods: any
      const onPick = jest.fn()
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} onPick={onPick} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const option = await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ })
      await act(async () => {
        fireEvent.click(option)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('Κουμουνδούρου 20')
      expect(formMethods.getValues('dropoffAddress.houseNumber')).toBe('')
      expect(formMethods.getValues('dropoffAddress.formattedAddress')).toBe('Κουμουνδούρου 20, Βόλος 38221')
      expect(searchInput).toHaveValue('Κουμουνδούρου 20, Βόλος')
      expect(onPick).toHaveBeenCalledWith({
        pinKey: addressPinKey({ streetAddress: ['Κουμουνδούρου 20'], city: 'Βόλος', zipCode: '38221' }),
        numberFromTyping: true,
      })
    })

    it('AC-1: reads the typed number from the box at the moment of pick ("search street, add 20, then pick")', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okSearchResponse([
          {
            place_id: 11,
            display_name: 'Κουμουνδούρου, Βόλος, 38221, Ελλάδα',
            lat: '39.3615',
            lon: '22.9465',
            address: { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
          },
        ]),
      )

      let formMethods: any
      const onPick = jest.fn()
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} onPick={onPick} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const option = await screen.findByRole('button', { name: /Κουμουνδούρου\s*Βόλος/ })
      // Restaurant appends the house number after results loaded, then picks without re-searching.
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
      await act(async () => {
        fireEvent.click(option)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('Κουμουνδούρου 20')
      expect(searchInput).toHaveValue('Κουμουνδούρου 20, Βόλος')
      expect(onPick).toHaveBeenCalledWith({
        pinKey: addressPinKey({ streetAddress: ['Κουμουνδούρου 20'], city: 'Βόλος', zipCode: '38221' }),
        numberFromTyping: true,
      })
    })

    it('AC-1: when the result has its own house_number, uses it instead of the typed one and reports numberFromTyping=false', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okSearchResponse([
          {
            place_id: 12,
            display_name: 'Κουμουνδούρου 18, Βόλος, 38221, Ελλάδα',
            lat: '39.3615',
            lon: '22.9465',
            address: { road: 'Κουμουνδούρου', house_number: '18', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
          },
        ]),
      )

      let formMethods: any
      const onPick = jest.fn()
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} onPick={onPick} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const option = await screen.findByRole('button', { name: /Κουμουνδούρου 18\s*Βόλος/ })
      await act(async () => {
        fireEvent.click(option)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('Κουμουνδούρου 18')
      expect(formMethods.getValues('dropoffAddress.formattedAddress')).toBe('Κουμουνδούρου 18, Βόλος 38221')
      expect(searchInput).toHaveValue('Κουμουνδούρου 18, Βόλος')
      expect(onPick).toHaveBeenCalledWith({
        pinKey: addressPinKey({ streetAddress: ['Κουμουνδούρου 18'], city: 'Βόλος', zipCode: '38221' }),
        numberFromTyping: false,
      })
    })

    it('AC-1: when the result has no road, adds no number and reports numberFromTyping=false', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okSearchResponse([
          {
            place_id: 13,
            display_name: 'Πλατεία Αγίου Νικολάου, Βόλος',
            lat: '39.360',
            lon: '22.945',
            address: { city: 'Βόλος', postcode: '38221', country_code: 'gr' },
          },
        ]),
      )

      let formMethods: any
      const onPick = jest.fn()
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} onPick={onPick} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Πλατεία 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const option = await screen.findByRole('button', { name: 'Πλατεία Αγίου Νικολάου, Βόλος' })
      await act(async () => {
        fireEvent.click(option)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('')
      expect(formMethods.getValues('dropoffAddress.formattedAddress')).toBe('Πλατεία Αγίου Νικολάου, Βόλος')
      expect(onPick).toHaveBeenCalledWith({
        pinKey: addressPinKey({ streetAddress: [''], city: 'Βόλος', zipCode: '38221' }),
        numberFromTyping: false,
      })
    })

    it('AC-1: searching "25 Μαρτίου" and picking a numberless result does not invent 25 as the house number', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okSearchResponse([
          {
            place_id: 14,
            display_name: '25ης Μαρτίου, Βόλος, 38221, Ελλάδα',
            lat: '39.361',
            lon: '22.946',
            address: { road: '25ης Μαρτίου', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
          },
        ]),
      )

      let formMethods: any
      const onPick = jest.fn()
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} onPick={onPick} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: '25 Μαρτίου' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const option = await screen.findByRole('button', { name: /25ης Μαρτίου\s*Βόλος/ })
      await act(async () => {
        fireEvent.click(option)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('25ης Μαρτίου')
      expect(onPick).toHaveBeenCalledWith({
        pinKey: addressPinKey({ streetAddress: ['25ης Μαρτίου'], city: 'Βόλος', zipCode: '38221' }),
        numberFromTyping: false,
      })
    })
  })

  // Row 246: the street label said "Street address or PO Box" (left from the US original); a rider cannot
  // deliver food to a PO box. Both the saved customer form (compact) and the order form's typed fallback
  // say "Street and number", in English and in Greek.
  describe('Row 246: the street label is "Street and number", never a PO box', () => {
    function renderIn(language: 'en' | 'el', compact: boolean) {
      return render(
        <I18nextProvider i18n={createI18n(language)}>
          <AddressSectionWrapper compact={compact} />
        </I18nextProvider>,
      )
    }

    it('saved customer form (compact) labels the street "Street and number" in English, with no PO box anywhere', () => {
      const { container } = renderIn('en', true)
      expect(screen.getByLabelText('Street and number')).toBeInTheDocument()
      expect(container.textContent).not.toMatch(/PO Box/i)
      expect(screen.queryByLabelText(/PO Box/i)).not.toBeInTheDocument()
    })

    it('saved customer form (compact) labels the street "Οδός και αριθμός" in Greek, with no θυρίδα anywhere', () => {
      const { container } = renderIn('el', true)
      expect(screen.getByLabelText('Οδός και αριθμός')).toBeInTheDocument()
      expect(container.textContent).not.toMatch(/θυρίδα/i)
    })

    it('order form typed fallback labels the street "Street and number" in English and "Οδός και αριθμός" in Greek', () => {
      const en = renderIn('en', false)
      fireEvent.click(screen.getByRole('button', { name: "Can't find it? Type it" }))
      expect(screen.getByLabelText('Street and number')).toBeInTheDocument()
      expect(en.container.textContent).not.toMatch(/PO Box/i)
      en.unmount()

      const el = renderIn('el', false)
      fireEvent.click(screen.getByRole('button', { name: 'Δεν τη βρίσκετε; Πληκτρολογήστε την' }))
      expect(screen.getByLabelText('Οδός και αριθμός')).toBeInTheDocument()
      expect(el.container.textContent).not.toMatch(/θυρίδα/i)
    })
  })

  // Spec 0095 (AC-13): on a phone the answer can open under the fixed price bar, so it is brought into view.
  describe('the search’s answer is scrolled into view', () => {
    const scrollIntoView = jest.fn()
    const original = Element.prototype.scrollIntoView
    beforeEach(() => {
      scrollIntoView.mockClear()
      Element.prototype.scrollIntoView = scrollIntoView
    })
    afterEach(() => {
      Element.prototype.scrollIntoView = original
    })

    async function search(answer: () => Promise<unknown>) {
      global.fetch = jest.fn(answer) as unknown as typeof fetch
      render(<AddressSectionWrapper />)
      expect(scrollIntoView).not.toHaveBeenCalled()
      fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: 'Iasonos' } })
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Search' }))
      })
    }

    it('results, moving nothing that already shows', async () => {
      await search(async () =>
        okSearchResponse([
          { place_id: 1, display_name: 'Ιάσονος, Βόλος', lat: '39.36', lon: '22.94', address: { road: 'Ιάσονος', city: 'Βόλος' } },
        ]),
      )
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
      expect(scrollIntoView.mock.contexts[0]).toContainElement(screen.getByRole('button', { name: /Ιάσονος/ }))
    })

    it('a search that failed', async () => {
      await search(async () =>
        errorSearchResponse(503, {
          error: true,
          result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
        }),
      )
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
    })
  })
})
