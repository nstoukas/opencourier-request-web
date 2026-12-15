import {
  AREA_JSON_URL,
  CoopArea,
  TILES_NOT_PREPARED_LOG,
  loadCoopArea,
  parseCoopArea,
  resetCoopAreaForTests,
} from './coopArea'

const VALID_AREA: CoopArea = {
  bounds: [22.78, 39.23, 23.12, 39.51],
  maxZoom: 15,
}

function makeFetchResponse(status: number, body: unknown): Response {
  return {
    status,
    json: jest.fn().mockResolvedValue(body),
  } as unknown as Response
}

describe('coopArea (spec 0077, AC-4 and AC-5)', () => {
  const originalFetch = global.fetch
  const originalEnv = process.env.NODE_ENV

  beforeEach(() => {
    resetCoopAreaForTests()
    jest.restoreAllMocks()
  })

  afterEach(() => {
    global.fetch = originalFetch
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: originalEnv,
      writable: true,
      configurable: true,
    })
  })

  describe('parseCoopArea', () => {
    it('accepts valid bounds and integer maxZoom, ignoring extra metadata fields', () => {
      const parsed = parseCoopArea({
        bounds: [22.78, 39.23, 23.12, 39.51],
        maxZoom: 15,
        builtAt: '2026-12-13T02:00:00Z',
        build: '20261213',
      })

      expect(parsed).toEqual(VALID_AREA)
    })

    it('accepts maxZoom of 0 as a valid non-negative integer', () => {
      expect(parseCoopArea({ bounds: [22, 39, 23, 40], maxZoom: 0 })).toEqual({
        bounds: [22, 39, 23, 40],
        maxZoom: 0,
      })
    })

    it.each([
      ['null', null],
      ['a string', 'not an object'],
      ['a number', 42],
      ['missing bounds', { maxZoom: 15 }],
      ['bounds is not an array', { bounds: '22,39,23,40', maxZoom: 15 }],
      ['three numbers in bounds', { bounds: [22.78, 39.23, 23.12], maxZoom: 15 }],
      ['five numbers in bounds', { bounds: [22.78, 39.23, 23.12, 39.51, 0], maxZoom: 15 }],
      ['non-number inside bounds', { bounds: [22.78, '39.23', 23.12, 39.51], maxZoom: 15 }],
      ['NaN inside bounds', { bounds: [NaN, 39.23, 23.12, 39.51], maxZoom: 15 }],
      ['Infinity inside bounds', { bounds: [22.78, 39.23, Infinity, 39.51], maxZoom: 15 }],
      ['west === east', { bounds: [23.0, 39.23, 23.0, 39.51], maxZoom: 15 }],
      ['west > east', { bounds: [23.12, 39.23, 22.78, 39.51], maxZoom: 15 }],
      ['south === north', { bounds: [22.78, 39.51, 23.12, 39.51], maxZoom: 15 }],
      ['south > north', { bounds: [22.78, 39.51, 23.12, 39.23], maxZoom: 15 }],
      ['missing maxZoom', { bounds: [22.78, 39.23, 23.12, 39.51] }],
      ['non-integer maxZoom', { bounds: [22.78, 39.23, 23.12, 39.51], maxZoom: 15.5 }],
      ['negative maxZoom', { bounds: [22.78, 39.23, 23.12, 39.51], maxZoom: -1 }],
      ['string maxZoom', { bounds: [22.78, 39.23, 23.12, 39.51], maxZoom: '15' }],
      ['NaN maxZoom', { bounds: [22.78, 39.23, 23.12, 39.51], maxZoom: NaN }],
    ])('rejects malformed JSON (%s) with null', (_label, input) => {
      expect(parseCoopArea(input)).toBeNull()
    })
  })

  describe('loadCoopArea', () => {
    it('AC-4: fetches /tiles/area.json once per page load and shares one promise across callers', async () => {
      const fetchMock = jest.fn().mockResolvedValue(makeFetchResponse(200, VALID_AREA))
      global.fetch = fetchMock

      const firstPromise = loadCoopArea()
      const secondPromise = loadCoopArea()

      expect(secondPromise).toBe(firstPromise)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(fetchMock).toHaveBeenCalledWith(AREA_JSON_URL)

      await expect(firstPromise).resolves.toEqual(VALID_AREA)
      await expect(loadCoopArea()).resolves.toEqual(VALID_AREA)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('resetCoopAreaForTests clears the shared read so the next call fetches again', async () => {
      const fetchMock = jest.fn().mockResolvedValue(makeFetchResponse(200, VALID_AREA))
      global.fetch = fetchMock

      await loadCoopArea()
      resetCoopAreaForTests()
      await loadCoopArea()

      expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('AC-5: returns null on 404 without retrying on subsequent calls', async () => {
      const fetchMock = jest.fn().mockResolvedValue(makeFetchResponse(404, { error: 'Not found' }))
      global.fetch = fetchMock

      await expect(loadCoopArea()).resolves.toBeNull()
      await expect(loadCoopArea()).resolves.toBeNull()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it.each([500, 203, 404])('AC-5: a %i whose body is a valid area is still no area (only a 200 counts)', async (status) => {
      global.fetch = jest.fn().mockResolvedValue(makeFetchResponse(status, VALID_AREA))

      await expect(loadCoopArea()).resolves.toBeNull()
    })

    it('AC-5: returns null when fetch rejects (network error) without retrying', async () => {
      const fetchMock = jest.fn().mockRejectedValue(new Error('Network down'))
      global.fetch = fetchMock

      await expect(loadCoopArea()).resolves.toBeNull()
      await expect(loadCoopArea()).resolves.toBeNull()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('AC-5: returns null when response.json() throws or returns invalid shape', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        status: 200,
        json: jest.fn().mockRejectedValue(new SyntaxError('Unexpected token')),
      } as unknown as Response)

      await expect(loadCoopArea()).resolves.toBeNull()

      resetCoopAreaForTests()
      global.fetch = jest.fn().mockResolvedValue(makeFetchResponse(200, { bounds: [1, 2, 3], maxZoom: 15 }))

      await expect(loadCoopArea()).resolves.toBeNull()
    })

    it('AC-5: warns once in development when tiles are not prepared and stays silent in production', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
      global.fetch = jest.fn().mockResolvedValue(makeFetchResponse(404, null))

      // Development build: one console.warn naming ./devup.sh tiles-data, no repeat on second read.
      Object.defineProperty(process.env, 'NODE_ENV', {
        value: 'development',
        writable: true,
        configurable: true,
      })

      await expect(loadCoopArea()).resolves.toBeNull()
      await expect(loadCoopArea()).resolves.toBeNull()

      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy).toHaveBeenCalledWith(TILES_NOT_PREPARED_LOG)
      expect(TILES_NOT_PREPARED_LOG).toBe('Map tiles not prepared: ./devup.sh tiles-data')

      // Production build: no dev command logged to console.
      warnSpy.mockClear()
      resetCoopAreaForTests()
      Object.defineProperty(process.env, 'NODE_ENV', {
        value: 'production',
        writable: true,
        configurable: true,
      })

      await expect(loadCoopArea()).resolves.toBeNull()
      expect(warnSpy).not.toHaveBeenCalled()
    })

    it('AC-5: does not warn in development when area.json loads cleanly', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
      global.fetch = jest.fn().mockResolvedValue(makeFetchResponse(200, VALID_AREA))

      Object.defineProperty(process.env, 'NODE_ENV', {
        value: 'development',
        writable: true,
        configurable: true,
      })

      await expect(loadCoopArea()).resolves.toEqual(VALID_AREA)
      expect(warnSpy).not.toHaveBeenCalled()
    })
  })
})
