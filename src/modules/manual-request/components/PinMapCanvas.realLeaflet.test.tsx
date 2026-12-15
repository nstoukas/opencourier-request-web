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
    const onUserMove = jest.fn()
    const { map } = await renderWithArea(pin, onUserMove)
    const before = map.getMinZoom()
    expect(before).toBeGreaterThan(size.areaLeastZoom)

    resizeMap(map, size.width + 800, size.height + 100)
    resizeMap(map, size.width, size.height)

    expect(map.getMinZoom()).toBe(before)
    expectCentre(map, pin)
    act(() => {
      map.setZoom(size.areaLeastZoom)
    })
    expectCentre(map, pin)
    expect(onUserMove).not.toHaveBeenCalled()
  })

  it('an address picked near the edge while zoomed all the way out: the pin is on it exactly, and nothing is reported', async () => {
    const onUserMove = jest.fn()
    const { map, rerender } = await renderWithArea(MIDDLE, onUserMove)
    zoomAllTheWayOut(map, MIDDLE)
    expect(map.getZoom()).toBe(size.areaLeastZoom)
    const picked = { latitude: 39.36, longitude: 23.077 }

    rerender(<PinMapCanvas center={picked} zoom={17} onUserMove={onUserMove} />)

    expectCentre(map, picked)
    // Zoomed in just as far as the view around that address needs to stay inside the area.
    expect(map.getZoom()).toBeGreaterThan(size.areaLeastZoom)
    expect(map.getZoom()).toBe(map.getMinZoom())
    expect(onUserMove).not.toHaveBeenCalled()
  })

  it('an address picked in the middle while zoomed all the way out does not zoom the map in', async () => {
    const onUserMove = jest.fn()
    const { map, rerender } = await renderWithArea(MIDDLE, onUserMove)
    zoomAllTheWayOut(map, MIDDLE)
    const picked = { latitude: 39.365, longitude: 22.947 }

    rerender(<PinMapCanvas center={picked} zoom={17} onUserMove={onUserMove} />)

    expectCentre(map, picked)
    expect(map.getZoom()).toBe(size.areaLeastZoom)
    expect(onUserMove).not.toHaveBeenCalled()
  })

  it.each([
    ['zoomed in', false],
    ['zoomed all the way out', true],
  ])('a point outside the area, %s, still lands at the edge and is not reported', async (_label, zoomedOut) => {
    const onUserMove = jest.fn()
    const { map, rerender } = await renderWithArea(MIDDLE, onUserMove)
    if (zoomedOut) zoomAllTheWayOut(map, MIDDLE)

    // Athens, south east of the area.
    rerender(<PinMapCanvas center={{ latitude: 37.98, longitude: 23.73 }} zoom={17} onUserMove={onUserMove} />)

    // The view touches the area's east and south edges and goes no further (a pixel of rounding allowed).
    const onePixel = 360 / (256 * 2 ** map.getZoom())
    expect(Math.abs(map.getBounds().getEast() - 23.089)).toBeLessThan(2 * onePixel)
    expect(Math.abs(map.getBounds().getSouth() - 39.248)).toBeLessThan(2 * onePixel)
    expect(onUserMove).not.toHaveBeenCalled()

    // And a zoom from there is no move either.
    act(() => {
      map.zoomIn(1)
    })
    expect(onUserMove).not.toHaveBeenCalled()
  })

  it('a point already outside the area when the area arrives lands at the edge; that, a zoom and a resize are not reported', async () => {
    const onUserMove = jest.fn()
    const { map } = await renderWithArea({ latitude: 37.98, longitude: 23.73 }, onUserMove)
    expect(map.getCenter().lng).toBeLessThan(23.089)
    expect(map.getCenter().lat).toBeGreaterThan(39.248)

    act(() => {
      map.zoomIn(1)
    })
    resizeMap(map, size.width + 100, size.height)

    expect(onUserMove).not.toHaveBeenCalled()
  })
})

// A phone turned on its side, or a window made wider, while the map is zoomed out: the wider view would cross the
// area's edge, and Leaflet used to slide the pin 1.9 km west and report it as the restaurant's move.
describe('PinMapCanvas on a real Leaflet map when its size changes', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    resetCoopAreaForTests()
    stubMapSize(NARROW.width, NARROW.height)
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  async function renderNarrow(pin: { latitude: number; longitude: number }, onUserMove: jest.Mock) {
    const areaArrives = holdAreaBack()
    render(<PinMapCanvas center={pin} zoom={17} onUserMove={onUserMove} />)
    await areaArrives()
    const map = realMap()
    expect(map.options.maxBounds).toBeTruthy()
    return map
  }

  it('356 to 734 px wide near the edge, zoomed all the way out: the map zooms in from 12 to 13 and the pin stays exactly; back to 356 too', async () => {
    const onUserMove = jest.fn()
    const map = await renderNarrow(NEAR_EDGE, onUserMove)
    zoomAllTheWayOut(map, NEAR_EDGE)
    expect(map.getZoom()).toBe(12)

    resizeMap(map, WIDE.width, WIDE.height)
    expectCentre(map, NEAR_EDGE)
    expect(map.getZoom()).toBe(13)
    expect(onUserMove).not.toHaveBeenCalled()

    resizeMap(map, NARROW.width, NARROW.height)
    expectCentre(map, NEAR_EDGE)
    // Not zoomed out again by itself, but the person can.
    expect(map.getZoom()).toBe(13)
    zoomAllTheWayOut(map, NEAR_EDGE)
    expect(map.getZoom()).toBe(12)
    expect(onUserMove).not.toHaveBeenCalled()
  })

  it.each([
    ['near the edge, zoomed all the way out', NEAR_EDGE, true],
    ['in town, at street zoom', { latitude: 39.36123, longitude: 22.94137 }, false],
  ])('growing and shrinking over and over never drifts the pin: %s', async (_label, pin, zoomedOut) => {
    const onUserMove = jest.fn()
    const map = await renderNarrow(pin, onUserMove)
    if (zoomedOut) zoomAllTheWayOut(map, pin)

    // Odd sizes too: they are what leaves half a pixel over.
    for (const width of [734, 356, 501, 357, 1023, 356, 735, 356, 734, 356]) {
      resizeMap(map, width, 220)
      expectCentre(map, pin)
    }

    expect(onUserMove).not.toHaveBeenCalled()
  })
})
