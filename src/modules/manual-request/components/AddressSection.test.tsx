import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { useForm, FormProvider } from 'react-hook-form'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../../i18n/createI18n'
import { AddressSection } from './AddressSection'
import { addressPinKey } from '../utils/geocode'
import { GeoPoint } from '../utils/orderForm'

describe('AddressSection (/src/modules/manual-request/components/AddressSection.tsx)', () => {
  function AddressSectionWrapper({
    prefix = 'dropoff',
    label = 'Dropoff Address',
    compact = false,
    initialQuery = '',
    near,
    defaultTown = '',
    onPick,
    onFormReady,
  }: {
    prefix?: 'pickup' | 'dropoff'
    label?: string
    compact?: boolean
    initialQuery?: string
    near?: GeoPoint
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
          near={near}
          defaultTown={defaultTown}
          onPick={onPick}
        />
      </FormProvider>
    )
  }

  beforeEach(() => {
    jest.resetAllMocks()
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
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              place_id: 1234,
              display_name: 'Iasonos 12, Volos 38221, Greece',
              lat: '39.362',
              lon: '22.945',
              address: { road: 'Iasonos', house_number: '12', city: 'Volos', postcode: '38221', country_code: 'gr' },
            },
          ]),
      })

      let formMethods: any
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Iasonos 12' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const resultButton = await screen.findByRole('button', { name: /Iasonos 12, Volos/ })
      expect(resultButton).toHaveTextContent('Iasonos 12, Volos38221')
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
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              place_id: 1234,
              display_name: 'Iasonos 12, Volos 38221, Greece',
              lat: '39.362',
              lon: '22.945',
              address: { road: 'Iasonos', house_number: '12', city: 'Volos', postcode: '38221', country_code: 'gr' },
            },
          ]),
      })

      let formMethods: any
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Iasonos 12' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const resultButton = await screen.findByRole('button', { name: /Iasonos 12, Volos/ })
      await act(async () => {
        fireEvent.click(resultButton)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('Iasonos 12')
      expect(formMethods.getValues('dropoffAddress.formattedAddress')).toBe('Iasonos 12, Volos 38221, Greece')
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

    it('AC-10: search sends viewbox around pickup point and does not send bounded', async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        json: () => Promise.resolve([]),
      })
      global.fetch = fetchMock

      const nearPoint = { latitude: 39.3628, longitude: 22.9435 }
      render(<AddressSectionWrapper near={nearPoint} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Iasonos' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
      const url = fetchMock.mock.calls[0][0] as string

      expect(url).toContain('viewbox=')
      // ~15 km box around 39.3628, 22.9435: minLon, maxLat, maxLon, minLat
      expect(url).toContain('22.76350,39.50280,23.12350,39.22280')
      expect(url).not.toContain('bounded=')
    })

    it('AC-10: search timeout displays exact message "Search did not answer. Try again, or type the address."', async () => {
      const timeoutError = new Error('The operation was aborted due to timeout')
      timeoutError.name = 'TimeoutError'
      global.fetch = jest.fn().mockRejectedValue(timeoutError)

      render(<AddressSectionWrapper />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Timeout Street' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const errorText = await screen.findByText('Search did not answer. Try again, or type the address.')
      expect(errorText).toBeInTheDocument()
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

  describe('compact mode (compact=true, for Customers dialog)', () => {
    it('does not render "Floor and doorbell" (moved to CustomerDialog in spec 0016), renders Street, City and Zip', () => {
      render(<AddressSectionWrapper compact={true} />)
      expect(screen.queryByLabelText(/Floor and doorbell/i)).not.toBeInTheDocument()
      expect(screen.getByLabelText(/Street address or PO Box/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^City$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/ZIP \/ Postal code/i)).toBeInTheDocument()
    })

    it('hides State and Country inputs and the helper lines, and starts with initialQuery', () => {
      render(<AddressSectionWrapper compact={true} initialQuery="Iasonos 45, Volos" />)

      const searchInput = screen.getByPlaceholderText('Search address to auto-fill')
      expect(searchInput).toHaveValue('Iasonos 45, Volos')

      expect(screen.queryByLabelText(/State \/ Province/i)).not.toBeInTheDocument()
      expect(screen.queryByLabelText(/Country/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Autofill uses OpenStreetMap geocoding/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Coordinates are captured automatically/i)).not.toBeInTheDocument()
    })

    it('renders search results in the page flow (relative, not absolute)', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              place_id: 1234,
              display_name: 'Iasonos 45, Volos, GR',
              lat: '39.362',
              lon: '22.945',
              address: { road: 'Iasonos', house_number: '45', city: 'Volos' },
            },
          ]),
      })

      const { container } = render(<AddressSectionWrapper compact={true} initialQuery="Iasonos 45" />)

      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const resultItem = await screen.findByRole('button', { name: 'Iasonos 45, Volos' })
      expect(resultItem).toBeInTheDocument()

      const resultsList = container.querySelector('ul')
      expect(resultsList).toHaveClass('relative')
      expect(resultsList).not.toHaveClass('absolute')
    })

    it('Search refusal: HTTP non-ok (e.g. 429) shows "Search failed. Check your connection and try again." and no results', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: () => Promise.resolve({ error: 'x' }),
      })

      const { container } = render(<AddressSectionWrapper />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Rate Limited Street' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const errorMsg = await screen.findByText('Search failed. Check your connection and try again.')
      expect(errorMsg).toBeInTheDocument()

      const resultsList = container.querySelector('ul')
      expect(resultsList).not.toBeInTheDocument()
      expect(screen.queryByRole('option')).not.toBeInTheDocument()
    })

    it('in compact mode, Clear search empties only the box and leaves the form street and point as they were', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              place_id: 1234,
              display_name: 'Iasonos 45, Volos 38221, Greece',
              lat: '39.362',
              lon: '22.945',
              address: { road: 'Iasonos', house_number: '45', city: 'Volos', postcode: '38221' },
            },
          ]),
      })

      let formMethods: any
      render(<AddressSectionWrapper compact={true} onFormReady={(m) => (formMethods = m)} />)

      const searchInput = screen.getByPlaceholderText('Search address to auto-fill')
      fireEvent.change(searchInput, { target: { value: 'Iasonos 45' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const resultItem = await screen.findByRole('button', { name: /Iasonos 45, Volos/ })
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
    it('AC-3 & AC-4: sends Accept-Language "el,en" and limit=10 in both English and Greek portals', async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve([]),
      })
      global.fetch = fetchMock

      // English portal
      const { unmount } = render(<AddressSectionWrapper />)
      fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
      expect(fetchMock.mock.calls[0][0]).toContain('limit=10')
      expect(fetchMock.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          headers: expect.objectContaining({ 'Accept-Language': 'el,en' }),
        }),
      )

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
      expect(fetchMock.mock.calls[1][0]).toContain('limit=10')
      expect(fetchMock.mock.calls[1][1]).toEqual(
        expect.objectContaining({
          headers: expect.objectContaining({ 'Accept-Language': 'el,en' }),
        }),
      )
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

      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(rawResults),
      })

      const { container } = render(<AddressSectionWrapper />)
      fireEvent.change(screen.getByPlaceholderText('e.g. Iasonos 12'), { target: { value: 'Κουμουνδούρου' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      await screen.findByText('Πλατεία Αγίου Νικολάου, Βόλος')

      const items = container.querySelectorAll('ul > li')
      expect(items).toHaveLength(5)
      // First line shows short text with muted postcode, not the long display_name
      expect(items[0].textContent).toBe('Κουμουνδούρου, Βόλος38221')
      expect(items[0].querySelector('span.text-muted-foreground')).toHaveTextContent('38221')
      expect(items[1].textContent).toBe('Κουμουνδούρου, Νέα Ιωνία38446')
      expect(items[2].textContent).toBe('Πλατεία Αγίου Νικολάου, Βόλος')
      expect(items[3].textContent).toBe('Ιάσονος, Βόλος38221')
      expect(items[4].textContent).toBe('Ερμού, Βόλος38221')
      // 6th distinct result (Δημητριάδος) is dropped by the cap of 5
      expect(screen.queryByText(/Δημητριάδος/)).not.toBeInTheDocument()
    })

    it('AC-1, AC-5, AC-7: picking a no-number result keeps the typed number, composes formattedAddress, shortens the box text, and calls onPick with numberFromTyping=true', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              place_id: 10,
              display_name: 'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
              lat: '39.3615',
              lon: '22.9465',
              address: { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
            },
          ]),
      })

      let formMethods: any
      const onPick = jest.fn()
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} onPick={onPick} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const option = await screen.findByRole('button', { name: /Κουμουνδούρου, Βόλος/ })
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
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              place_id: 11,
              display_name: 'Κουμουνδούρου, Βόλος, 38221, Ελλάδα',
              lat: '39.3615',
              lon: '22.9465',
              address: { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
            },
          ]),
      })

      let formMethods: any
      const onPick = jest.fn()
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} onPick={onPick} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const option = await screen.findByRole('button', { name: /Κουμουνδούρου, Βόλος/ })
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
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              place_id: 12,
              display_name: 'Κουμουνδούρου 18, Βόλος, 38221, Ελλάδα',
              lat: '39.3615',
              lon: '22.9465',
              address: { road: 'Κουμουνδούρου', house_number: '18', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
            },
          ]),
      })

      let formMethods: any
      const onPick = jest.fn()
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} onPick={onPick} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: 'Κουμουνδούρου 20' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const option = await screen.findByRole('button', { name: /Κουμουνδούρου 18, Βόλος/ })
      await act(async () => {
        fireEvent.click(option)
      })

      expect(formMethods.getValues('dropoffAddress.streetAddress.0')).toBe('Κουμουνδούρου 18')
      expect(formMethods.getValues('dropoffAddress.formattedAddress')).toBe('Κουμουνδούρου 18, Βόλος, 38221, Ελλάδα')
      expect(searchInput).toHaveValue('Κουμουνδούρου 18, Βόλος')
      expect(onPick).toHaveBeenCalledWith({
        pinKey: addressPinKey({ streetAddress: ['Κουμουνδούρου 18'], city: 'Βόλος', zipCode: '38221' }),
        numberFromTyping: false,
      })
    })

    it('AC-1: when the result has no road, adds no number and reports numberFromTyping=false', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              place_id: 13,
              display_name: 'Πλατεία Αγίου Νικολάου, Βόλος',
              lat: '39.360',
              lon: '22.945',
              address: { city: 'Βόλος', postcode: '38221', country_code: 'gr' },
            },
          ]),
      })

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
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve([
            {
              place_id: 14,
              display_name: '25ης Μαρτίου, Βόλος, 38221, Ελλάδα',
              lat: '39.361',
              lon: '22.946',
              address: { road: '25ης Μαρτίου', city: 'Βόλος', postcode: '38221', country_code: 'gr' },
            },
          ]),
      })

      let formMethods: any
      const onPick = jest.fn()
      render(<AddressSectionWrapper onFormReady={(m) => (formMethods = m)} onPick={onPick} />)

      const searchInput = screen.getByPlaceholderText('e.g. Iasonos 12')
      fireEvent.change(searchInput, { target: { value: '25 Μαρτίου' } })
      fireEvent.click(screen.getByRole('button', { name: 'Search' }))

      const option = await screen.findByRole('button', { name: /25ης Μαρτίου, Βόλος/ })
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
})
