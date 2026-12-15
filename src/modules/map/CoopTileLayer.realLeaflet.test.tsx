// Spec 0077, AC-4 as changed by row 271's review, on the REAL Leaflet map: the limits a held map gets, and that
// a map not held gets none but the most zoom. CoopTileLayer.test.tsx checks the calls on a fake map; only the
// real one shows that Leaflet's getBoundsZoom never answers below the least zoom already set.
import React from 'react'
import { act, render } from '@testing-library/react'
import {
  holdAreaBack,
  reactLeafletStandIn,
  realMap,
  resizeMap,
  stubMapSize,
} from '../../test-utils/realLeafletMap'
import { CoopTileLayer } from './CoopTileLayer'
import { resetCoopAreaForTests } from './coopArea'

jest.mock('react-leaflet', () => jest.requireActual('../../test-utils/realLeafletMap').reactLeafletStandIn)
jest.mock('protomaps-leaflet', () => jest.requireActual('../../test-utils/realLeafletMap').protomapsStandIn)

const { MapContainer } = reactLeafletStandIn

describe('CoopTileLayer on a real Leaflet map (spec 0077, AC-4)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    resetCoopAreaForTests()
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  async function renderMap(holdInsideArea: boolean, center: [number, number], zoom: number) {
    const areaArrives = holdAreaBack()
    render(
      <MapContainer center={center} zoom={zoom}>
        <CoopTileLayer holdInsideArea={holdInsideArea} />
      </MapContainer>,
    )
    await areaArrives()
    return realMap()
  }

  it('held: the least zoom goes up when the map grows and comes back down when it shrinks', async () => {
    stubMapSize(700, 398)
    const map = await renderMap(true, [39.3622, 22.9425], 14)
    expect(map.getMinZoom()).toBe(12)

    resizeMap(map, 1600, 398)
    expect(map.getMinZoom()).toBe(13)

    resizeMap(map, 700, 398)
    expect(map.getMinZoom()).toBe(12)
    // And the person can really use it.
    act(() => {
      map.setZoom(5)
    })
    expect(map.getZoom()).toBe(12)
    expect(map.getMaxZoom()).toBe(19)
  })

  it('held: a view that starts outside and too far out is brought inside the area', async () => {
    stubMapSize(700, 398)
    const map = await renderMap(true, [37.98, 23.73], 6)

    expect(map.getZoom()).toBe(12)
    const { lat, lng } = map.getCenter()
    expect(lat).toBeGreaterThan(39.248)
    expect(lat).toBeLessThan(39.494)
    expect(lng).toBeGreaterThan(22.804)
    expect(lng).toBeLessThan(23.089)
  })

  it('not held: the area arriving, and a resize, change neither the zoom nor the centre; only the most zoom is set', async () => {
    stubMapSize(700, 398)
    const map = await renderMap(false, [37.98, 23.73], 6)
    const centre = map.getCenter()

    // The area has arrived: the most zoom is on the map.
    expect(map.getMaxZoom()).toBe(19)
    expect(map.getZoom()).toBe(6)
    expect(centre.lat).toBeCloseTo(37.98, 6)
    expect(centre.lng).toBeCloseTo(23.73, 6)
    expect(map.options.maxBounds).toBeFalsy()

    resizeMap(map, 1600, 398)
    expect(map.getZoom()).toBe(6)
    // Leaflet rounds to whole pixels when the size changes; one pixel at zoom 6 is 0.02 degrees.
    expect(Math.abs(map.getCenter().lng - 23.73)).toBeLessThan(0.022)
    act(() => {
      map.setZoom(3)
    })
    expect(map.getZoom()).toBe(3)
  })
})
