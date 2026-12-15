// Spec 0077, AC-4 as changed by row 271's review, on the REAL Leaflet map: the customer's pin is the map's
// centre, so zooming out and in again must never move it, however close to the area's edge it is. Leaflet shifts
// the centre back inside the area when the view would cross the edge; a fake map never does, which is how that
// bug got past PinMapCanvas.test.tsx.
import React from 'react'
import { act, fireEvent, render } from '@testing-library/react'
import type L from 'leaflet'
import { holdAreaBack, realMap, resizeMap, stubMapSize } from '../../../test-utils/realLeafletMap'
import { resetCoopAreaForTests } from '../../map/coopArea'
import { PinMapCanvas } from './PinMapCanvas'

jest.mock('react-leaflet', () => jest.requireActual('../../../test-utils/realLeafletMap').reactLeafletStandIn)
jest.mock('protomaps-leaflet', () => jest.requireActual('../../../test-utils/realLeafletMap').protomapsStandIn)

// East of the town, about 9 km from the area's east edge (23.089).
const NEAR_EDGE = { latitude: 39.36, longitude: 22.985 }
const MIDDLE = { latitude: 39.3622, longitude: 22.9425 }

// A wide screen's map and a phone's, with the least zoom at which each one's view fits inside the area.
const WIDE = { name: 'wide', width: 734, height: 220, areaLeastZoom: 12 }
const NARROW = { name: 'narrow', width: 356, height: 220, areaLeastZoom: 11 }

function expectCentre(map: L.Map, pin: { latitude: number; longitude: number }) {
  // 6 decimals: about 10 cm, the component's own "same place".
  expect(map.getCenter().lat).toBeCloseTo(pin.latitude, 6)
  expect(map.getCenter().lng).toBeCloseTo(pin.longitude, 6)
}

// One press of the − button after another, until the map goes no further; the pin is checked at every step.
function zoomAllTheWayOut(map: L.Map, pin: { latitude: number; longitude: number }) {
  for (let presses = 0; presses < 25; presses += 1) {
    const before = map.getZoom()
    act(() => {
      map.zoomOut(1)
    })
    expectCentre(map, pin)
    if (map.getZoom() === before) return
  }
  throw new Error('the map never stopped zooming out')
}

function zoomBackIn(map: L.Map, zoom: number, pin: { latitude: number; longitude: number }) {
  while (map.getZoom() < zoom) {
    act(() => {
      map.zoomIn(1)
    })
    expectCentre(map, pin)
  }
}

// A real drag: the mouse goes down on the map, moves and comes up, and Leaflet's own drag handler moves the map.
function dragMap(map: L.Map, dx: number, dy: number) {
  const from = { clientX: 300, clientY: 100 }
  const to = { clientX: from.clientX + dx, clientY: from.clientY + dy }
  fireEvent.mouseDown(map.getContainer(), { ...from, button: 0, which: 1 })
  fireEvent.mouseMove(map.getContainer(), { ...to, button: 0, which: 1 })
  fireEvent.mouseUp(map.getContainer(), { ...to, button: 0, which: 1 })
}

describe.each([WIDE, NARROW])('PinMapCanvas on a real Leaflet map, $name ($width x $height)', (size) => {
  const originalFetch = global.fetch

  beforeEach(() => {
    resetCoopAreaForTests()
    stubMapSize(size.width, size.height)
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  async function renderWithArea(pin: { latitude: number; longitude: number }, onUserMove: jest.Mock, zoom = 17) {
    const areaArrives = holdAreaBack()
    const view = render(<PinMapCanvas center={pin} zoom={zoom} onUserMove={onUserMove} />)
    await areaArrives()
    const map = realMap()
    // The area's limits really are on this map, so what follows is not passing for want of them.
    expect(map.options.maxBounds).toBeTruthy()
    expect(map.getMaxZoom()).toBe(19)
    return { map, ...view }
  }

  it.each([
    ['the reported pin', NEAR_EDGE],
    ['a pin about 1 km from the east edge', { latitude: 39.36, longitude: 23.077 }],
    ['a pin about 1 km from the north edge', { latitude: 39.485, longitude: 22.95 }],
    ['a pin in the south west corner', { latitude: 39.257, longitude: 22.815 }],
  ])('%s: zooming all the way out and back in never moves it and is never reported', async (_label, pin) => {
    const onUserMove = jest.fn()
    const { map } = await renderWithArea(pin, onUserMove)
    expectCentre(map, pin)
    expect(map.getZoom()).toBe(17)

    zoomAllTheWayOut(map, pin)
    expect(map.getZoom()).toBeLessThan(17)
    zoomBackIn(map, 17, pin)

    expect(map.getZoom()).toBe(17)
    expect(onUserMove).not.toHaveBeenCalled()
  })

  it('the first zoom out after the area arrives may jump several levels at once (a fast wheel): the pin stays', async () => {
    const pin = { latitude: 39.36, longitude: 23.077 }
    const onUserMove = jest.fn()
    const { map } = await renderWithArea(pin, onUserMove)

    act(() => {
      map.setZoom(size.areaLeastZoom)
    })

    expectCentre(map, pin)
    // Stopped by the pin's own limit, closer in than the area's.
    expect(map.getZoom()).toBeGreaterThan(size.areaLeastZoom)
    expect(onUserMove).not.toHaveBeenCalled()
  })

  it('a pin in the middle still zooms out to the least zoom of the area itself', async () => {
    const onUserMove = jest.fn()
    const { map } = await renderWithArea(MIDDLE, onUserMove)

    zoomAllTheWayOut(map, MIDDLE)

    expect(map.getZoom()).toBe(size.areaLeastZoom)
    expect(onUserMove).not.toHaveBeenCalled()
  })

  it('a real drag is still reported, once, with the new centre', async () => {
    const onUserMove = jest.fn()
    const { map } = await renderWithArea(NEAR_EDGE, onUserMove)

    // The map goes 120 px left and 40 px up, so the pin ends further east and south.
    dragMap(map, -120, -40)

    expect(onUserMove).toHaveBeenCalledTimes(1)
    const now = map.getCenter()
    expect(onUserMove).toHaveBeenCalledWith({ latitude: now.lat, longitude: now.lng })
    // 120 px at zoom 17 is 360 / (256 * 2^17) * 120 degrees of longitude.
    expect(now.lng).toBeCloseTo(NEAR_EDGE.longitude + (360 / (256 * 2 ** 17)) * 120, 5)
    expect(now.lat).toBeLessThan(NEAR_EDGE.latitude)
  })

  it('after a drag the limit follows the new centre: sooner nearer the edge, further out away from it', async () => {
    const onUserMove = jest.fn()
    const { map } = await renderWithArea(NEAR_EDGE, onUserMove, 14)
    const atFirst = map.getMinZoom()

    // At zoom 14, 500 px is about 0.043 degrees of longitude: east, towards the edge.
    dragMap(map, -500, 0)
    expect(onUserMove).toHaveBeenCalledTimes(1)
    const nearer = map.getCenter()
    expect(nearer.lng).toBeGreaterThan(NEAR_EDGE.longitude + 0.04)
    const nearerLimit = map.getMinZoom()
    expect(nearerLimit).toBeGreaterThan(atFirst)
    zoomAllTheWayOut(map, { latitude: nearer.lat, longitude: nearer.lng })
    expect(map.getZoom()).toBe(nearerLimit)
    zoomBackIn(map, 14, { latitude: nearer.lat, longitude: nearer.lng })
    expect(onUserMove).toHaveBeenCalledTimes(1)

    // And west again, to the middle of the area: the limit comes back down to the area's own.
    dragMap(map, 950, 0)
    expect(onUserMove).toHaveBeenCalledTimes(2)
    const middle = map.getCenter()
    expect(middle.lng).toBeLessThan(22.955)
    zoomAllTheWayOut(map, { latitude: middle.lat, longitude: middle.lng })
    expect(map.getZoom()).toBe(size.areaLeastZoom)
    expect(onUserMove).toHaveBeenCalledTimes(2)
  })

  it('a pin the form places near the edge (an address picked) gets its own limit at once', async () => {
    const onUserMove = jest.fn()
    const { map, rerender } = await renderWithArea(MIDDLE, onUserMove)
    const picked = { latitude: 39.36, longitude: 23.077 }

    rerender(<PinMapCanvas center={picked} zoom={17} onUserMove={onUserMove} />)
    expectCentre(map, picked)
    // Straight to the area's own least zoom, which the middle allowed.
    act(() => {
      map.setZoom(size.areaLeastZoom)
    })
    expectCentre(map, picked)
    zoomAllTheWayOut(map, picked)
    zoomBackIn(map, 17, picked)

    expect(onUserMove).not.toHaveBeenCalled()
  })

  it('after the window is resized the pin keeps its limit, not the wider one of the area', async () => {
    const pin = { latitude: 39.36, longitude: 23.07 }
    const { map } = await renderWithArea(pin, jest.fn())
    const before = map.getMinZoom()
    expect(before).toBeGreaterThan(size.areaLeastZoom)

    resizeMap(map, size.width + 800, size.height + 100)
    resizeMap(map, size.width, size.height)

    expect(map.getMinZoom()).toBe(before)
    // Leaflet rounds to a whole pixel on a resize (under a metre here), so the centre is compared with
    // where the resize left it.
    const { lat, lng } = map.getCenter()
    expect(Math.abs(lng - pin.longitude)).toBeLessThan(2e-5)
    act(() => {
      map.setZoom(size.areaLeastZoom)
    })
    expectCentre(map, { latitude: lat, longitude: lng })
  })
})
