import React from 'react'
import fs from 'fs'
import path from 'path'
import '@testing-library/jest-dom'
import { act, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import L from 'leaflet'
import { createI18n } from '../../i18n/createI18n'
import { el } from '../../i18n/resources/el'
import { en } from '../../i18n/resources/en'
import {
  APP_FONT_FAMILY,
  CoopTileLayer,
  LIMITS_END_EVENT,
  LIMITS_START_EVENT,
  appFontInLabelRules,
} from './CoopTileLayer'
import { TILES_NOT_PREPARED_LOG, resetCoopAreaForTests } from './coopArea'
import { COOP_MAP_ATTRIBUTION } from './mapAttribution'

// protomaps-leaflet ships ES modules that next/jest does not transform, and jsdom has no canvas.
const mockLeafletLayer = jest.fn()
jest.mock('protomaps-leaflet', () => ({
  leafletLayer: (...args: unknown[]) => mockLeafletLayer(...args),
}))

interface FakeMap {
  getContainer: jest.Mock<HTMLElement, []>
  attributionControl: { getContainer: jest.Mock<HTMLElement, []> }
  getSize: jest.Mock<{ x: number; y: number }, []>
  getBoundsZoom: jest.Mock<number, [L.LatLngBounds, boolean]>
  getZoom: jest.Mock<number, []>
  setZoom: jest.Mock<void, [number, { animate: boolean }]>
  setMinZoom: jest.Mock<void, [number]>
  setMaxZoom: jest.Mock<void, [number]>
  setMaxBounds: jest.Mock<void, [L.LatLngBounds]>
  panInsideBounds: jest.Mock<void, [L.LatLngBounds, { animate: boolean }]>
  whenReady: jest.Mock<void, [() => void]>
  on: jest.Mock<void, [string, () => void]>
  off: jest.Mock<void, [string, () => void]>
  fire: jest.Mock<void, [string]>
  removeLayer: jest.Mock<void, [unknown]>
  options: { maxBoundsViscosity?: number }
  // Test helpers to trigger Leaflet lifecycle events cleanly.
  _emit: (event: string) => void
  _flushWhenReady: () => void
}

function createFakeMap(opts?: { autoReady?: boolean; size?: { x: number; y: number }; zoom?: number }): FakeMap {
  const autoReady = opts?.autoReady ?? true
  // Plain style bag instead of a jsdom <div>: jsdom's cssstyle silently drops var() nested inside hsl(),
  // while real browsers apply `hsl(var(--muted))`.
  const container = { style: { backgroundColor: '' } } as unknown as HTMLElement
  const attributionEl = document.createElement('div')
  const listeners = new Map<string, Set<() => void>>()
  const readyCallbacks: Array<() => void> = []

  const fakeMap: FakeMap = {
    getContainer: jest.fn(() => container),
    attributionControl: {
      getContainer: jest.fn(() => attributionEl),
    },
    getSize: jest.fn(() => opts?.size ?? { x: 400, y: 300 }),
    getBoundsZoom: jest.fn<number, [L.LatLngBounds, boolean]>(() => 11),
    getZoom: jest.fn(() => opts?.zoom ?? 15),
    setZoom: jest.fn(),
    setMinZoom: jest.fn(),
    setMaxZoom: jest.fn(),
    setMaxBounds: jest.fn(),
    panInsideBounds: jest.fn(),
    whenReady: jest.fn((cb: () => void) => {
      if (autoReady) {
        cb()
      } else {
        readyCallbacks.push(cb)
      }
    }),
    on: jest.fn((event: string, handler: () => void) => {
      const set = listeners.get(event) ?? new Set()
      set.add(handler)
      listeners.set(event, set)
    }),
    off: jest.fn((event: string, handler: () => void) => {
      listeners.get(event)?.delete(handler)
    }),
    fire: jest.fn((event: string) => {
      listeners.get(event)?.forEach((fn) => fn())
    }),
    removeLayer: jest.fn(),
    options: {},
    _emit: (event: string) => {
      listeners.get(event)?.forEach((fn) => fn())
    },
    _flushWhenReady: () => {
      while (readyCallbacks.length > 0) {
        readyCallbacks.shift()!()
      }
    },
  }
  return fakeMap
}

// Context lets a test mount two maps at once, each with its own fake Leaflet map instance.
const MockMapContext = React.createContext<FakeMap | null>(null)
let currentMockMap: FakeMap = createFakeMap()

jest.mock('react-leaflet', () => ({
  useMap: () => {
    const fromContext = React.useContext(MockMapContext)
    return fromContext ?? currentMockMap
  },
}))

const VALID_AREA = {
  bounds: [22.78, 39.23, 23.12, 39.51] as [number, number, number, number],
  maxZoom: 15,
}

function makeFakeLayer(labelRules: unknown[] = []) {
  return {
    labelRules,
    addTo: jest.fn(),
  }
}

function makeJsonResponse(status: number, body: unknown): Response {
  return {
    status,
    json: jest.fn().mockResolvedValue(body),
  } as unknown as Response
}

describe('CoopTileLayer (spec 0077, AC-3 to AC-6)', () => {
  const originalFetch = global.fetch
  const originalEnv = process.env.NODE_ENV

  beforeEach(() => {
    resetCoopAreaForTests()
    jest.restoreAllMocks()
    mockLeafletLayer.mockReset()
    mockLeafletLayer.mockImplementation(() => makeFakeLayer())
    currentMockMap = createFakeMap()
  })

  afterEach(() => {
    global.fetch = originalFetch
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: originalEnv,
      writable: true,
      configurable: true,
    })
  })

  describe('AC-3: protomaps-leaflet layer wiring, font rules and lifecycle', () => {
    it('adds the layer with the spec options on 200 area.json and removes it on unmount', async () => {
      const labelRules = [{ symbolizer: { font: '400 12px sans-serif' } }]
      const fakeLayer = makeFakeLayer(labelRules)
      mockLeafletLayer.mockReturnValue(fakeLayer)
      global.fetch = jest.fn().mockResolvedValue(makeJsonResponse(200, VALID_AREA))

      const { unmount } = render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => {
        expect(mockLeafletLayer).toHaveBeenCalledTimes(1)
      })

      expect(mockLeafletLayer).toHaveBeenCalledWith({
        url: '/tiles/area.pmtiles',
        flavor: 'light',
        lang: 'el',
        maxDataZoom: 15,
        maxZoom: 19,
        attribution: COOP_MAP_ATTRIBUTION,
      })
      // Fonts on the layer's labelRules are swapped to the app's stack before adding to the map.
      expect(labelRules[0].symbolizer.font).toBe(`400 12px ${APP_FONT_FAMILY}`)
      expect(fakeLayer.addTo).toHaveBeenCalledWith(currentMockMap)
      expect(currentMockMap.attributionControl.getContainer().style.display).toBe('')
      expect(screen.queryByRole('status')).not.toBeInTheDocument()

      unmount()
      expect(currentMockMap.removeLayer).toHaveBeenCalledWith(fakeLayer)
      expect(currentMockMap.off).toHaveBeenCalledWith('resize', expect.any(Function))
    })

    it('pins protomaps-leaflet to an exact 5.x version in package.json', () => {
      const pkgPath = path.resolve(__dirname, '../../../package.json')
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
      expect(pkg.dependencies['protomaps-leaflet']).toMatch(/^5\.\d+\.\d+$/)
    })

    it('does not add a layer if unmounted before area.json resolves', async () => {
      let resolveFetch!: (response: Response) => void
      global.fetch = jest.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve
          }),
      )

      const { unmount } = render(<CoopTileLayer holdInsideArea />)
      unmount()

      await act(async () => {
        resolveFetch(makeJsonResponse(200, VALID_AREA))
      })

      expect(mockLeafletLayer).not.toHaveBeenCalled()
    })
  })

  describe('AC-3 fonts: appFontInLabelRules', () => {
    it('replaces a font string ending in "sans-serif" with APP_FONT_FAMILY and leaves others alone', () => {
      const rules = [
        { symbolizer: { font: '400 12px sans-serif' } },
        { symbolizer: { font: '600 14px monospace' } },
      ]

      appFontInLabelRules(rules)

      expect(rules[0].symbolizer.font).toBe(`400 12px ${APP_FONT_FAMILY}`)
      expect(rules[1].symbolizer.font).toBe('600 14px monospace')
    })

    it('wraps a font function so returned sans-serif strings get APP_FONT_FAMILY', () => {
      const chooseFont = jest.fn((zoom: number, isCapital: boolean) =>
        isCapital ? `700 ${zoom}px sans-serif` : '400 11px serif',
      )
      const returnUndefined = jest.fn(() => undefined)
      const rules: Array<{ symbolizer: { font: (...args: any[]) => unknown } }> = [
        { symbolizer: { font: chooseFont } },
        { symbolizer: { font: returnUndefined } },
      ]

      appFontInLabelRules(rules)

      expect(rules[0].symbolizer.font(14, true)).toBe(`700 14px ${APP_FONT_FAMILY}`)
      expect(chooseFont).toHaveBeenCalledWith(14, true)
      expect(rules[0].symbolizer.font(10, false)).toBe('400 11px serif')
      expect(rules[1].symbolizer.font()).toBeUndefined()
    })

    it('replaces a family of "sans-serif" with APP_FONT_FAMILY and handles circular objects', () => {
      const rule: Record<string, unknown> = {
        family: 'sans-serif',
        other: { family: 'serif' },
      }
      // Circular reference should not cause infinite recursion.
      rule.self = rule

      appFontInLabelRules([rule])

      expect(rule.family).toBe(APP_FONT_FAMILY)
      expect((rule.other as { family: string }).family).toBe('serif')
    })
  })

  describe('AC-4: map limits, resize, zero size, holdInsideArea and shared fetch', () => {
    it('applies minZoom, maxZoom, viscosity and maxBounds inside map.whenReady when holdInsideArea is true', async () => {
      currentMockMap = createFakeMap({ autoReady: false, zoom: 15 })
      currentMockMap.getBoundsZoom.mockReturnValue(11)
      global.fetch = jest.fn().mockResolvedValue(makeJsonResponse(200, VALID_AREA))

      render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => {
        expect(currentMockMap.whenReady).toHaveBeenCalledTimes(1)
      })
      // Limits wait until Leaflet reports the map ready.
      expect(currentMockMap.setMinZoom).not.toHaveBeenCalled()
      expect(currentMockMap.setMaxBounds).not.toHaveBeenCalled()

      act(() => {
        currentMockMap._flushWhenReady()
      })

      const expectedBounds = L.latLngBounds([39.23, 22.78], [39.51, 23.12])
      expect(currentMockMap.getBoundsZoom).toHaveBeenCalledWith(expectedBounds, true)
      expect(currentMockMap.setMinZoom).toHaveBeenCalledWith(11)
      expect(currentMockMap.setMaxZoom).toHaveBeenCalledWith(19)
      // Current zoom (15) is already >= minZoom (11), so zoom must not change.
      expect(currentMockMap.setZoom).not.toHaveBeenCalled()
      expect(currentMockMap.options.maxBoundsViscosity).toBe(1)
      expect(currentMockMap.panInsideBounds).toHaveBeenCalledWith(expectedBounds, { animate: false })
      expect(currentMockMap.setMaxBounds).toHaveBeenCalledWith(expectedBounds)

      // Limit events bracket the limit calls so PinMapCanvas can ignore self-induced moves.
      const fireOrder = currentMockMap.fire.mock.calls.map(([event]) => event)
      expect(fireOrder).toEqual([LIMITS_START_EVENT, LIMITS_END_EVENT])
      expect(currentMockMap.fire.mock.invocationCallOrder[0]).toBeLessThan(
        currentMockMap.setMinZoom.mock.invocationCallOrder[0],
      )
      expect(currentMockMap.fire.mock.invocationCallOrder[1]).toBeGreaterThan(
        currentMockMap.setMaxBounds.mock.invocationCallOrder[0],
      )
    })

    it('raises zoom without animation only when current zoom is below the new minimum', async () => {
      currentMockMap = createFakeMap({ zoom: 9 })
      currentMockMap.getBoundsZoom.mockReturnValue(12)
      global.fetch = jest.fn().mockResolvedValue(makeJsonResponse(200, VALID_AREA))

      render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => {
        expect(currentMockMap.setMinZoom).toHaveBeenCalledWith(12)
      })
      expect(currentMockMap.setZoom).toHaveBeenCalledWith(12, { animate: false })
    })

    it('recomputes minZoom on resize and adjusts zoom if it falls below the new minimum', async () => {
      currentMockMap = createFakeMap({ zoom: 12 })
      currentMockMap.getBoundsZoom.mockReturnValue(11)
      global.fetch = jest.fn().mockResolvedValue(makeJsonResponse(200, VALID_AREA))

      render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => {
        expect(currentMockMap.setMinZoom).toHaveBeenCalledWith(11)
      })
      expect(currentMockMap.setZoom).not.toHaveBeenCalled()

      // Viewport grows so the area now requires zoom 13 to fill the map.
      currentMockMap.getBoundsZoom.mockReturnValue(13)
      act(() => {
        currentMockMap._emit('resize')
      })

      expect(currentMockMap.setMinZoom).toHaveBeenLastCalledWith(13)
      expect(currentMockMap.setZoom).toHaveBeenCalledWith(13, { animate: false })
    })

    it('skips limits completely while map.getSize() is zero (e.g. a closed dialog)', async () => {
      currentMockMap = createFakeMap({ size: { x: 0, y: 0 }, zoom: 8 })
      global.fetch = jest.fn().mockResolvedValue(makeJsonResponse(200, VALID_AREA))

      render(<CoopTileLayer holdInsideArea />)

      await waitFor(() => {
        expect(currentMockMap.whenReady).toHaveBeenCalledTimes(1)
      })

      expect(currentMockMap.getBoundsZoom).not.toHaveBeenCalled()
      expect(currentMockMap.setMinZoom).not.toHaveBeenCalled()
      expect(currentMockMap.setMaxZoom).not.toHaveBeenCalled()
      expect(currentMockMap.setZoom).not.toHaveBeenCalled()
      expect(currentMockMap.setMaxBounds).not.toHaveBeenCalled()
      expect(currentMockMap.panInsideBounds).not.toHaveBeenCalled()
      expect(currentMockMap.fire).not.toHaveBeenCalled()

      // Once the dialog opens and Leaflet fires resize with a real size, limits apply.
      currentMockMap.getSize.mockReturnValue({ x: 500, y: 400 })
      currentMockMap.getBoundsZoom.mockReturnValue(11)
      act(() => {
        currentMockMap._emit('resize')
      })

      expect(currentMockMap.setMinZoom).toHaveBeenCalledWith(11)
      expect(currentMockMap.setMaxZoom).toHaveBeenCalledWith(19)
      expect(currentMockMap.setMaxBounds).toHaveBeenCalledTimes(1)
    })

    it('safety rule (a map that shows where something really is): holdInsideArea=false sets only the most zoom, on ready and on resize', async () => {
      // Zoom 9 is wider than the area (11): a held map would be zoomed in.
      currentMockMap = createFakeMap({ zoom: 9 })
      currentMockMap.getBoundsZoom.mockReturnValue(11)
      global.fetch = jest.fn().mockResolvedValue(makeJsonResponse(200, VALID_AREA))

      render(<CoopTileLayer holdInsideArea={false} />)

      await waitFor(() => {
        expect(currentMockMap.setMaxZoom).toHaveBeenCalledWith(19)
      })
      act(() => {
        currentMockMap._emit('resize')
      })

      expect(currentMockMap.setMaxZoom).toHaveBeenCalledTimes(2)
      expect(currentMockMap.setMinZoom).not.toHaveBeenCalled()
      expect(currentMockMap.options).not.toHaveProperty('minZoom')
      expect(currentMockMap.setZoom).not.toHaveBeenCalled()
      expect(currentMockMap.setMaxBounds).not.toHaveBeenCalled()
      expect(currentMockMap.panInsideBounds).not.toHaveBeenCalled()
      expect(currentMockMap.options.maxBoundsViscosity).toBeUndefined()
    })

    it('reads /tiles/area.json only once even when two maps are mounted on the same page', async () => {
      const fetchMock = jest.fn().mockResolvedValue(makeJsonResponse(200, VALID_AREA))
      global.fetch = fetchMock

      const firstMap = createFakeMap()
      const secondMap = createFakeMap()

      render(
        <>
          <MockMapContext.Provider value={firstMap}>
            <CoopTileLayer holdInsideArea />
          </MockMapContext.Provider>
          <MockMapContext.Provider value={secondMap}>
            <CoopTileLayer holdInsideArea={false} />
          </MockMapContext.Provider>
        </>,
      )

      await waitFor(() => {
        expect(mockLeafletLayer).toHaveBeenCalledTimes(2)
      })

      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(fetchMock).toHaveBeenCalledWith('/tiles/area.json')
    })
  })

  describe('AC-5: loading state, failure fallback, background, attribution and dev log', () => {
    it('shows muted background, hides attribution, renders siblings and shows no note while loading', () => {
      // Pending promise keeps CoopTileLayer in its loading state.
      global.fetch = jest.fn(() => new Promise<Response>(() => {}))

      const container = currentMockMap.getContainer()
      container.style.backgroundColor = 'rgb(200, 200, 200)'

      const { unmount } = render(
        <div>
          <CoopTileLayer holdInsideArea />
          <div data-testid="map-marker">Volos marker</div>
        </div>,
      )

      expect(container.style.backgroundColor).toBe('hsl(var(--muted))')
      expect(currentMockMap.attributionControl.getContainer().style.display).toBe('none')
      expect(screen.getByTestId('map-marker')).toBeInTheDocument()
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      expect(mockLeafletLayer).not.toHaveBeenCalled()

      // Previous container background is restored when the layer unmounts.
      unmount()
      expect(container.style.backgroundColor).toBe('rgb(200, 200, 200)')
    })

    it.each([
      ['404 response', () => Promise.resolve(makeJsonResponse(404, null))],
      ['500 whose body is a valid area (only a 200 counts)', () => Promise.resolve(makeJsonResponse(500, VALID_AREA))],
      ['network error', () => Promise.reject(new Error('Failed to fetch'))],
      ['missing bounds', () => Promise.resolve(makeJsonResponse(200, { maxZoom: 15 }))],
      ['three-number bounds', () => Promise.resolve(makeJsonResponse(200, { bounds: [22.7, 39.2, 23.1], maxZoom: 15 }))],
      ['west >= east', () => Promise.resolve(makeJsonResponse(200, { bounds: [23.1, 39.2, 22.7, 39.5], maxZoom: 15 }))],
      ['non-integer maxZoom', () => Promise.resolve(makeJsonResponse(200, { bounds: [22.7, 39.2, 23.1, 39.5], maxZoom: 15.5 }))],
    ])(
      'on %s: shows role="status" note, adds no layer, hides attribution, keeps muted background and children',
      async (_label, fetchImpl) => {
        const fetchMock = jest.fn(fetchImpl)
        global.fetch = fetchMock

        render(
          <div>
            <CoopTileLayer holdInsideArea />
            <div data-testid="map-marker">Pin</div>
          </div>,
        )

        const note = await screen.findByRole('status')
        expect(note).toHaveTextContent('Map background unavailable')
        expect(screen.getByTestId('map-marker')).toBeInTheDocument()
        expect(mockLeafletLayer).not.toHaveBeenCalled()
        expect(currentMockMap.attributionControl.getContainer().style.display).toBe('none')
        expect(currentMockMap.getContainer().style.backgroundColor).toBe('hsl(var(--muted))')
        expect(fetchMock).toHaveBeenCalledTimes(1)
      },
    )

    it('logs one console.warn in development on failure and does not retry when a second map mounts', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
      const fetchMock = jest.fn().mockResolvedValue(makeJsonResponse(404, null))
      global.fetch = fetchMock

      Object.defineProperty(process.env, 'NODE_ENV', {
        value: 'development',
        writable: true,
        configurable: true,
      })

      const firstMap = createFakeMap()
      const secondMap = createFakeMap()

      const { rerender } = render(
        <MockMapContext.Provider value={firstMap}>
          <CoopTileLayer holdInsideArea />
        </MockMapContext.Provider>,
      )

      await screen.findByRole('status')

      rerender(
        <>
          <MockMapContext.Provider value={firstMap}>
            <CoopTileLayer holdInsideArea />
          </MockMapContext.Provider>
          <MockMapContext.Provider value={secondMap}>
            <CoopTileLayer holdInsideArea />
          </MockMapContext.Provider>
        </>,
      )

      await waitFor(() => {
        expect(screen.getAllByRole('status')).toHaveLength(2)
      })

      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy).toHaveBeenCalledWith(TILES_NOT_PREPARED_LOG)
      expect(warnSpy).toHaveBeenCalledWith('Map tiles not prepared: ./devup.sh tiles-data')
    })

    it('renders the spec wording for map.backgroundUnavailable in English and Greek', async () => {
      expect(en.map.backgroundUnavailable).toBe('Map background unavailable')
      expect(el.map.backgroundUnavailable).toBe('Ο χάρτης δεν είναι διαθέσιμος')

      global.fetch = jest.fn().mockResolvedValue(makeJsonResponse(404, null))

      const elI18n = createI18n('el')
      render(
        <I18nextProvider i18n={elI18n}>
          <CoopTileLayer holdInsideArea />
        </I18nextProvider>,
      )

      const note = await screen.findByRole('status')
      expect(note).toHaveTextContent('Ο χάρτης δεν είναι διαθέσιμος')
    })
  })
})
