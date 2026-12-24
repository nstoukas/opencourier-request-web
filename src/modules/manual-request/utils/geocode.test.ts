import fs from 'fs'
import path from 'path'
import { createI18n } from '../../../i18n/createI18n'
import { en } from '../../../i18n/resources/en'
import { el } from '../../../i18n/resources/el'
import { serverEn } from '../../../i18n/resources/serverEn'
import { serverEl } from '../../../i18n/resources/serverEl'
import { NO_ANSWER_CODE, REQUEST_TIMEOUT_CODE, TOO_MANY_REQUESTS_CODE } from '../../../i18n/serverText'
import { onPartnerUnauthorized } from '../../../api/partnerSessionEvents'
import { NUMBER_NOT_ON_MAP } from './address'
import {
  addressPinKey,
  hasValidCoordinates,
  searchAddresses,
  geocodeCoordinatesFromAddress,
  isFallbackPointMessage,
  lookUpPinForAddress,
  addressSearchFailureKey,
  pickupLookupFailureKey,
  ADDRESS_NOT_FOUND_ON_MAP,
  ADDRESS_SEARCH_UNAVAILABLE,
  AddressSearchResult,
  GeocodableAddress,
} from './geocode'

const t = createI18n('en').t
const tEl = createI18n('el').t

// Helper matching the backend partner API envelope that manualRequestFetch unwraps.
function okEnvelope(result: unknown) {
  return {
    ok: true,
    status: 200,
    text: () => Promise.resolve(JSON.stringify({ error: false, result })),
  }
}

// Helper matching a backend or proxy error response read by manualRequestFetch.
function errorResponse(status: number, body: unknown, statusText = '') {
  return {
    ok: false,
    status,
    statusText,
    json: () => Promise.resolve(body),
  }
}

function listFilesRecursively(dir: string): string[] {
  const files: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...listFilesRecursively(fullPath))
    } else if (entry.isFile()) {
      files.push(fullPath)
    }
  }
  return files
}

describe('geocode utils', () => {
  const originalFetch = global.fetch

  afterEach(() => {
    global.fetch = originalFetch
    jest.restoreAllMocks()
  })

  describe('addressPinKey', () => {
    it('trims whitespace and ignores case for street, city, and zip', () => {
      const addr1: GeocodableAddress = {
        streetAddress: ['  Iasonos 45  '],
        city: '  VoLoS  ',
        zipCode: ' 38221 ',
      }
      const addr2: GeocodableAddress = {
        streetAddress: ['iasonos 45'],
        city: 'volos',
        zipCode: '38221',
      }

      expect(addressPinKey(addr1)).toBe('iasonos 45|volos|38221')
      expect(addressPinKey(addr1)).toBe(addressPinKey(addr2))
    })

    it('reads street, city, and zip only (ignores houseNumber, state, and countryCode)', () => {
      const base: GeocodableAddress = {
        streetAddress: ['Iasonos 45'],
        city: 'Volos',
        zipCode: '38221',
      }
      const withExtra: GeocodableAddress = {
        ...base,
        houseNumber: 'Floor 3',
        state: 'Thessaly',
        countryCode: 'GR',
      }

      expect(addressPinKey(base)).toBe(addressPinKey(withExtra))
    })

    it('handles undefined address or missing fields gracefully', () => {
      expect(addressPinKey(undefined)).toBe('||')
      expect(addressPinKey({})).toBe('||')
      expect(addressPinKey({ streetAddress: ['Ermou 10'] })).toBe('ermou 10||')
    })
  })

  describe('hasValidCoordinates', () => {
    it('returns true for finite non-zero coordinates', () => {
      expect(hasValidCoordinates(39.3628, 22.9435)).toBe(true)
      expect(hasValidCoordinates(-12.34, 56.78)).toBe(true)
    })

    it('returns false for (0, 0) default coordinates', () => {
      expect(hasValidCoordinates(0, 0)).toBe(false)
    })

    it('returns false for non-finite numbers (NaN, Infinity)', () => {
      expect(hasValidCoordinates(NaN, 22.94)).toBe(false)
      expect(hasValidCoordinates(39.36, NaN)).toBe(false)
      expect(hasValidCoordinates(Infinity, 22.94)).toBe(false)
      expect(hasValidCoordinates(39.36, -Infinity)).toBe(false)
    })
  })

  describe('searchAddresses (spec 0073, AC-1)', () => {
    it('requests /api/partner-proxy/address-search with encoded q (Greek, spaces, &) and limit=10, never an outside host', async () => {
      const sample: AddressSearchResult = {
        place_id: 4201,
        lat: '39.3615',
        lon: '22.9465',
        display_name: 'Κουμουνδούρου 20, Βόλος, 38221, Ελλάδα',
        address: {
          house_number: '20',
          road: 'Κουμουνδούρου',
          city: 'Βόλος',
          town: undefined,
          village: undefined,
          suburb: 'Άγιος Νικόλαος',
          neighbourhood: 'Κέντρο',
          city_district: 'Δήμος Βόλου',
          state: 'Θεσσαλία',
          postcode: '38221',
          country_code: 'gr',
        },
      }
      const fetchSpy = jest.fn().mockResolvedValue(okEnvelope([sample]))
      global.fetch = fetchSpy

      const results = await searchAddresses('Κουμουνδούρου & Ιάσονος 20', 10)

      expect(results).toEqual([sample])
      expect(fetchSpy).toHaveBeenCalledTimes(1)

      const [calledUrl, calledInit] = fetchSpy.mock.calls[0] as [string, RequestInit]
      expect(calledUrl.startsWith('/api/partner-proxy/address-search?')).toBe(true)
      expect(calledUrl).not.toMatch(/^https?:\/\//i)

      const parsed = new URL(calledUrl, 'http://localhost:3090')
      expect(parsed.pathname).toBe('/api/partner-proxy/address-search')
      expect(parsed.searchParams.get('q')).toBe('Κουμουνδούρου & Ιάσονος 20')
      expect(parsed.searchParams.get('limit')).toBe('10')
      // Raw query must percent-encode Greek characters and "&" so they cannot split parameters.
      expect(calledUrl).not.toContain('Κουμουνδούρου &')
      expect(calledInit.credentials).toBe('same-origin')
    })

    it('sends limit=1 when asked for a single lookup', async () => {
      const fetchSpy = jest.fn().mockResolvedValue(okEnvelope([]))
      global.fetch = fetchSpy

      const results = await searchAddresses('Ερμού 120, Βόλος', 1)

      expect(results).toEqual([])
      const calledUrl = fetchSpy.mock.calls[0][0] as string
      const parsed = new URL(calledUrl, 'http://localhost:3090')
      expect(parsed.pathname).toBe('/api/partner-proxy/address-search')
      expect(parsed.searchParams.get('q')).toBe('Ερμού 120, Βόλος')
      expect(parsed.searchParams.get('limit')).toBe('1')
    })

    it('returns an empty list when the backend answers a non-array body', async () => {
      global.fetch = jest.fn().mockResolvedValue(okEnvelope(null))

      expect(await searchAddresses('Βόλος', 10)).toEqual([])
    })

    it('propagates manualRequestFetch errors with statusCode and code (e.g. 503 ADDRESS_SEARCH_UNAVAILABLE)', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        errorResponse(503, {
          error: true,
          result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
        }),
      )

      await expect(searchAddresses('Ιάσονος', 10)).rejects.toMatchObject({
        statusCode: 503,
        code: 'ADDRESS_SEARCH_UNAVAILABLE',
      })
    })
  })

  describe('geocodeCoordinatesFromAddress (spec 0073, AC-1)', () => {
    it('calls /api/partner-proxy/address-search with limit=1 and returns parsed coordinates, displayName, and trimmed houseNumber', async () => {
      const fetchSpy = jest.fn().mockResolvedValue(
        okEnvelope([
          {
            place_id: 101,
            lat: '39.3628',
            lon: '22.9435',
            display_name: 'Ερμού 120, Βόλος, Θεσσαλία, 38221, Ελλάδα',
            address: { house_number: ' 120 ' },
          },
        ]),
      )
      global.fetch = fetchSpy

      const address: GeocodableAddress = {
        streetAddress: ['Ερμού 120'],
        city: 'Βόλος',
        countryCode: 'GR',
      }

      const result = await geocodeCoordinatesFromAddress(address)

      expect(result).toEqual({
        latitude: 39.3628,
        longitude: 22.9435,
        displayName: 'Ερμού 120, Βόλος, Θεσσαλία, 38221, Ελλάδα',
        houseNumber: '120',
      })

      expect(fetchSpy).toHaveBeenCalledTimes(1)
      const calledUrl = fetchSpy.mock.calls[0][0] as string
      const parsed = new URL(calledUrl, 'http://localhost:3090')
      expect(parsed.pathname).toBe('/api/partner-proxy/address-search')
      expect(parsed.searchParams.get('q')).toBe('Ερμού 120, Βόλος, GR')
      expect(parsed.searchParams.get('limit')).toBe('1')
      // The old nearby viewbox is gone in spec 0073.
      expect(parsed.searchParams.has('viewbox')).toBe(false)
    })

    it('resolves null ("not found") without making any request when the address has no text', async () => {
      const fetchSpy = jest.fn()
      global.fetch = fetchSpy

      expect(await geocodeCoordinatesFromAddress({})).toBeNull()
      expect(await geocodeCoordinatesFromAddress({ streetAddress: ['   '], city: '' })).toBeNull()
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('returns houseNumber undefined when the map result has no house_number', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okEnvelope([
          {
            place_id: 102,
            lat: '39.3628',
            lon: '22.9435',
            display_name: 'Κουμουνδούρου, Βόλος, Θεσσαλία, 38221, Ελλάδα',
            address: { road: 'Κουμουνδούρου' },
          },
        ]),
      )

      const result = await geocodeCoordinatesFromAddress({ streetAddress: ['Κουμουνδούρου 20'], city: 'Βόλος' })
      expect(result).toEqual({
        latitude: 39.3628,
        longitude: 22.9435,
        displayName: 'Κουμουνδούρου, Βόλος, Θεσσαλία, 38221, Ελλάδα',
        houseNumber: undefined,
      })
    })

    it('returns null on an empty list answer', async () => {
      global.fetch = jest.fn().mockResolvedValue(okEnvelope([]))

      const result = await geocodeCoordinatesFromAddress({ streetAddress: ['Nowhere St'] })
      expect(result).toBeNull()
    })

    it('returns null on non-numeric coordinates', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okEnvelope([
          { place_id: 103, lat: 'not-a-number', lon: '22.9435', display_name: 'Invalid Lat', address: {} },
        ]),
      )

      const result = await geocodeCoordinatesFromAddress({ streetAddress: ['Ermou 120'] })
      expect(result).toBeNull()
    })

    it('throws the request helper error on non-ok responses so callers can word every failure (AC-3)', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        errorResponse(503, {
          error: true,
          result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
        }),
      )

      await expect(geocodeCoordinatesFromAddress({ streetAddress: ['Ερμού 120'], city: 'Βόλος' })).rejects.toMatchObject({
        statusCode: 503,
        code: 'ADDRESS_SEARCH_UNAVAILABLE',
      })
    })
  })

  describe('lookUpPinForAddress (spec 0016 AC-4, spec 0071 AC-2, spec 0073 AC-1 & AC-3)', () => {
    const fallbackPoint = { latitude: 39.3622, longitude: 22.9425 }
    const address: GeocodableAddress = {
      streetAddress: ['Iasonos 50'],
      city: 'Volos',
    }

    it('when found with a house number on the map: requests limit=1 and returns point and the typed address, message null', async () => {
      const fetchSpy = jest.fn().mockResolvedValue(
        okEnvelope([
          {
            place_id: 201,
            lat: '39.3595',
            lon: '22.9490',
            display_name: 'Iasonos 50, Volos, 38221, Greece',
            address: { house_number: '50' },
          },
        ]),
      )
      global.fetch = fetchSpy

      const result = await lookUpPinForAddress(address, fallbackPoint)

      expect(result).toEqual({
        point: { latitude: 39.3595, longitude: 22.949 },
        formattedAddress: 'Iasonos 50, Volos',
        message: null,
      })
      const parsed = new URL(fetchSpy.mock.calls[0][0] as string, 'http://localhost:3090')
      expect(parsed.pathname).toBe('/api/partner-proxy/address-search')
      expect(parsed.searchParams.get('limit')).toBe('1')
    })

    // Row 385: the long text names every district up to the country, so it stands only for a place with no street.
    it.each([
      ['a town and postcode', { streetAddress: ['Iasonos 50'], city: 'Volos', zipCode: '38221' }, 'Iasonos 50, Volos 38221'],
      ['the number in its own field', { streetAddress: ['Iasonos'], houseNumber: '50', city: 'Volos' }, 'Iasonos 50, Volos'],
      ['no street', { streetAddress: [''], city: 'Volos' }, 'Some Square, Volos, Thessaly, 38221, Greece'],
      ['a street of spaces', { streetAddress: ['  '], city: 'Volos' }, 'Some Square, Volos, Thessaly, 38221, Greece'],
    ])('writes the full address for %s (row 385)', async (_what, typed, expected) => {
      global.fetch = jest.fn().mockResolvedValue(
        okEnvelope([
          {
            place_id: 204,
            lat: '39.3595',
            lon: '22.9490',
            display_name: 'Some Square, Volos, Thessaly, 38221, Greece',
            address: { house_number: '50' },
          },
        ]),
      )

      const result = await lookUpPinForAddress(typed, fallbackPoint)

      expect(result).toMatchObject({ formattedAddress: expected, message: null })
    })

    it('when found without a house number and the typed street has one: composes formattedAddress and returns NUMBER_NOT_ON_MAP (spec 0071, AC-2, AC-7)', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okEnvelope([
          {
            place_id: 202,
            lat: '39.3611',
            lon: '22.9462',
            display_name: 'Κουμουνδούρου, Βόλος, Θεσσαλία, 38221, Ελλάδα',
            address: { road: 'Κουμουνδούρου' },
          },
        ]),
      )

      const typedAddress: GeocodableAddress = {
        streetAddress: ['Κουμουνδούρου 20'],
        city: 'Βόλος',
        zipCode: '38221',
      }

      const result = await lookUpPinForAddress(typedAddress, fallbackPoint)

      expect(result).toEqual({
        point: { latitude: 39.3611, longitude: 22.9462 },
        formattedAddress: 'Κουμουνδούρου 20, Βόλος 38221',
        message: NUMBER_NOT_ON_MAP,
      })
      expect(NUMBER_NOT_ON_MAP).toBe('pin.numberNotOnMap')
      expect(t(NUMBER_NOT_ON_MAP)).toBe("The number isn't on the map. Check the pin.")
      expect(tEl(NUMBER_NOT_ON_MAP)).toBe('Ο αριθμός δεν υπάρχει στον χάρτη. Ελέγξτε την πινέζα.')
    })

    it('when found without a house number and the typed street has no house number (including "25 Μαρτίου"): returns the typed address and message null', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        okEnvelope([
          {
            place_id: 203,
            lat: '39.3611',
            lon: '22.9462',
            display_name: '25ης Μαρτίου, Βόλος, Θεσσαλία, 38221, Ελλάδα',
            address: { road: '25ης Μαρτίου' },
          },
        ]),
      )

      const result = await lookUpPinForAddress({ streetAddress: ['25 Μαρτίου'], city: 'Βόλος' }, fallbackPoint)

      expect(result).toEqual({
        point: { latitude: 39.3611, longitude: 22.9462 },
        formattedAddress: '25 Μαρτίου, Βόλος',
        message: null,
      })
    })

    it('when not found: returns the fallback point with ADDRESS_NOT_FOUND_ON_MAP', async () => {
      global.fetch = jest.fn().mockResolvedValue(okEnvelope([]))

      const result = await lookUpPinForAddress(address, fallbackPoint)

      expect(result).toEqual({
        point: fallbackPoint,
        formattedAddress: null,
        message: ADDRESS_NOT_FOUND_ON_MAP,
      })
      expect(ADDRESS_NOT_FOUND_ON_MAP).toBe('pin.notFound')
      expect(t(ADDRESS_NOT_FOUND_ON_MAP)).toBe("Address not found. Move the map to the customer's entrance.")
    })

    it('row 283: gives the fallback point with the unavailable line on 503 ADDRESS_SEARCH_UNAVAILABLE, proxy 502, request timeout, 400, and network error', async () => {
      const abortErr = new Error('The operation was aborted')
      abortErr.name = 'AbortError'

      const failureResponses: Array<{ label: string; mock: () => void }> = [
        {
          label: '503 ADDRESS_SEARCH_UNAVAILABLE',
          mock: () => {
            global.fetch = jest.fn().mockResolvedValue(
              errorResponse(503, {
                error: true,
                result: [{ message: "Search isn't answering.", code: 'ADDRESS_SEARCH_UNAVAILABLE', statusCode: 503 }],
              }),
            )
          },
        },
        {
          label: '502 proxy no answer',
          mock: () => {
            global.fetch = jest.fn().mockResolvedValue(
              errorResponse(502, { message: 'Backend unreachable.', code: NO_ANSWER_CODE }),
            )
          },
        },
        {
          label: 'request helper timeout (AbortError)',
          mock: () => {
            global.fetch = jest.fn().mockRejectedValue(abortErr)
          },
        },
        {
          label: '400 refused query',
          mock: () => {
            global.fetch = jest.fn().mockResolvedValue(
              errorResponse(400, { error: true, result: [{ message: 'q too long', statusCode: 400 }] }),
            )
          },
        },
        {
          label: 'unexpected network error',
          mock: () => {
            global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'))
          },
        },
      ]

      for (const scenario of failureResponses) {
        scenario.mock()
        const result = await lookUpPinForAddress(address, fallbackPoint)
        // The label is compared too, so a failure names the answer that broke the rule.
        expect({ label: scenario.label, result }).toEqual({
          label: scenario.label,
          result: { point: fallbackPoint, formattedAddress: null, message: ADDRESS_SEARCH_UNAVAILABLE },
        })
      }
    })

    it('AC-3: returns common.tooManyRequests on 429', async () => {
      global.fetch = jest.fn().mockResolvedValue(
        errorResponse(429, { message: 'ThrottlerException: Too Many Requests' }),
      )

      const result = await lookUpPinForAddress(address, fallbackPoint)

      expect(result).toEqual({ error: 'common.tooManyRequests' })
    })

    it('AC-3: returns { error: null } on 401 and notifies the session check', async () => {
      const listener = jest.fn()
      const unsubscribe = onPartnerUnauthorized(listener)
      global.fetch = jest.fn().mockResolvedValue(errorResponse(401, { message: 'Unauthorized' }))

      try {
        const result = await lookUpPinForAddress(address, fallbackPoint)
        expect(result).toEqual({ error: null })
        expect(listener).toHaveBeenCalledTimes(1)
      } finally {
        unsubscribe()
      }
    })

    it('row 283: only the two sentences that come with the fallback point count as "not the customer\'s door yet"', () => {
      expect(isFallbackPointMessage(ADDRESS_NOT_FOUND_ON_MAP)).toBe(true)
      expect(isFallbackPointMessage(ADDRESS_SEARCH_UNAVAILABLE)).toBe(true)
      // A found address, with or without its number on the map, can be confirmed where it is.
      expect(isFallbackPointMessage(null)).toBe(false)
      expect(isFallbackPointMessage(NUMBER_NOT_ON_MAP)).toBe(false)
    })
  })

  describe('addressSearchFailureKey & pickupLookupFailureKey (spec 0073, AC-3)', () => {
    it('addressSearchFailureKey maps 503, 502 NO_ANSWER, REQUEST_TIMEOUT, 400, and unexpected errors to address.searchUnavailable', () => {
      const legacyTimeout = new Error('timed out')
      legacyTimeout.name = 'TimeoutError'

      expect(addressSearchFailureKey({ statusCode: 503, code: 'ADDRESS_SEARCH_UNAVAILABLE' })).toBe(ADDRESS_SEARCH_UNAVAILABLE)
      expect(addressSearchFailureKey({ statusCode: 502, code: NO_ANSWER_CODE })).toBe(ADDRESS_SEARCH_UNAVAILABLE)
      expect(addressSearchFailureKey({ code: REQUEST_TIMEOUT_CODE })).toBe(ADDRESS_SEARCH_UNAVAILABLE)
      expect(addressSearchFailureKey({ statusCode: 400 })).toBe(ADDRESS_SEARCH_UNAVAILABLE)
      expect(addressSearchFailureKey({ statusCode: 500, code: NO_ANSWER_CODE })).toBe(ADDRESS_SEARCH_UNAVAILABLE)
      expect(addressSearchFailureKey(new Error('unexpected'))).toBe(ADDRESS_SEARCH_UNAVAILABLE)
      expect(addressSearchFailureKey(legacyTimeout)).toBe(ADDRESS_SEARCH_UNAVAILABLE)
      expect(addressSearchFailureKey(null)).toBe(ADDRESS_SEARCH_UNAVAILABLE)
      expect(addressSearchFailureKey(undefined)).toBe(ADDRESS_SEARCH_UNAVAILABLE)
    })

    it('addressSearchFailureKey maps 429 to common.tooManyRequests and 401 to null', () => {
      expect(addressSearchFailureKey({ statusCode: 429, code: TOO_MANY_REQUESTS_CODE })).toBe('common.tooManyRequests')
      expect(addressSearchFailureKey({ statusCode: 401 })).toBeNull()
    })

    it('pickupLookupFailureKey keeps its wording: NO_ANSWER gives pin.lookupFailed, other failures pin.lookupTimedOut, 429 and 401 their own keys', () => {
      // No answer at all (network drop or proxy 502) -> connection sentence, even if error.name were TimeoutError.
      const timeoutNamedNoAnswer = Object.assign(new Error('no answer'), {
        name: 'TimeoutError',
        code: NO_ANSWER_CODE,
      })
      expect(pickupLookupFailureKey({ statusCode: 502, code: NO_ANSWER_CODE })).toBe('pin.lookupFailed')
      expect(pickupLookupFailureKey({ code: NO_ANSWER_CODE })).toBe('pin.lookupFailed')
      expect(pickupLookupFailureKey(timeoutNamedNoAnswer)).toBe('pin.lookupFailed')

      // Service down/slow, helper timeout, 400, or other errors -> "did not answer" sentence.
      expect(pickupLookupFailureKey({ statusCode: 503, code: 'ADDRESS_SEARCH_UNAVAILABLE' })).toBe('pin.lookupTimedOut')
      expect(pickupLookupFailureKey({ code: REQUEST_TIMEOUT_CODE })).toBe('pin.lookupTimedOut')
      expect(pickupLookupFailureKey({ statusCode: 400 })).toBe('pin.lookupTimedOut')
      expect(pickupLookupFailureKey(new Error('unexpected'))).toBe('pin.lookupTimedOut')
      expect(pickupLookupFailureKey(null)).toBe('pin.lookupTimedOut')

      // 429 and 401 keep the portal's rate-limit and session sentences.
      expect(pickupLookupFailureKey({ statusCode: 429, code: TOO_MANY_REQUESTS_CODE })).toBe('common.tooManyRequests')
      expect(pickupLookupFailureKey({ statusCode: 401 })).toBe('form.sessionExpired')
    })

    it('i18n has the exact EN and EL unavailable wording and retires address.searchTimedOut and address.searchFailed', () => {
      const expectedEn = "Search isn't answering. Type the address and place the pin."
      const expectedEl = 'Η αναζήτηση δεν απαντά. Γράψτε τη διεύθυνση και βάλτε την πινέζα.'

      expect(t(ADDRESS_SEARCH_UNAVAILABLE)).toBe(expectedEn)
      expect(tEl(ADDRESS_SEARCH_UNAVAILABLE)).toBe(expectedEl)
      expect(serverEn.server.error.ADDRESS_SEARCH_UNAVAILABLE).toBe(expectedEn)
      // The server's sentence is a copy of the backend's, which still says καρφίτσα (spec 0095, AC-14).
      expect(serverEl.server.error.ADDRESS_SEARCH_UNAVAILABLE).toBe(expectedEl.replace('πινέζα', 'καρφίτσα'))

      expect('searchTimedOut' in en.address).toBe(false)
      expect('searchFailed' in en.address).toBe(false)
      expect('searchTimedOut' in el.address).toBe(false)
      expect('searchFailed' in el.address).toBe(false)
    })
  })

  describe('spec 0073 key invariants across src/', () => {
    const rootDir = path.resolve(__dirname, '../../../..')
    const srcDir = path.resolve(rootDir, 'src')

    it('AC-1: no file under src (source or tests) mentions the public outside map host', () => {
      // Assembled dynamically so this test file itself obeys the same invariant.
      const forbiddenHost = ['nominatim', 'openstreetmap', 'org'].join('.')
      const allFiles = listFilesRecursively(srcDir)
      expect(allFiles.length).toBeGreaterThan(20)

      const offenders = allFiles
        .filter((file) => fs.readFileSync(file, 'utf8').toLowerCase().includes(forbiddenHost))
        .map((file) => path.relative(rootDir, file))

      expect(offenders).toEqual([])
    })

    it('AC-3: geocode.ts, AddressSection.tsx, and CreateDeliveryForm.tsx no longer branch on TimeoutError', () => {
      const checkedFiles = [
        'src/modules/manual-request/utils/geocode.ts',
        'src/modules/manual-request/components/AddressSection.tsx',
        'src/modules/manual-request/components/CreateDeliveryForm.tsx',
      ]
      for (const relPath of checkedFiles) {
        const content = fs.readFileSync(path.resolve(rootDir, relPath), 'utf8')
        expect(content).not.toContain('TimeoutError')
      }
    })
  })
})
