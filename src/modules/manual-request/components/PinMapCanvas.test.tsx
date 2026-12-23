import React from 'react'
import '@testing-library/jest-dom'
import { render, act, screen, fireEvent } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../../i18n/createI18n'
import { LIMITS_END_EVENT, LIMITS_START_EVENT } from '../../map/CoopTileLayer'
import { PinMapCanvas } from './PinMapCanvas'

const mapEventListeners = new Map<string, Set<() => void>>()

function emitMapEvent(event: string): void {
  mapEventListeners.get(event)?.forEach((handler) => handler())
}

const mockMap = {
  // No `maxBounds`: the map before the area's limits are set. What the limits do to the zoom is tested on the
  // real Leaflet map, in PinMapCanvas.realLeaflet.test.tsx.
  options: {},
  getCenter: jest.fn(),
  getZoom: jest.fn().mockReturnValue(17),
  // The closest and widest zoom, for the two zoom buttons (spec 0095, AC-14).
  getMinZoom: jest.fn().mockReturnValue(0),
  getMaxZoom: jest.fn().mockReturnValue(19),
  zoomIn: jest.fn(),
  zoomOut: jest.fn(),
  // Like Leaflet's: setView moves the map, so getCenter answers the new centre afterwards (row 271 reads the
  // centre after placing, to catch a placement clamped at the area's edge).
  setView: jest.fn((latLng: [number, number]) => {
    mockMap.getCenter.mockReturnValue({ lat: latLng[0], lng: latLng[1] })
  }),
  on: jest.fn((event: string, handler: () => void) => {
    const handlers = mapEventListeners.get(event) ?? new Set()
    handlers.add(handler)
    mapEventListeners.set(event, handlers)
  }),
  off: jest.fn((event: string, handler: () => void) => {
    mapEventListeners.get(event)?.delete(handler)
  }),
}

// The co-op's map layer has its own tests; here it is a stub (the plugin's dependencies are ES modules that
// next/jest does not transform), keeping its real event names.
jest.mock('protomaps-leaflet', () => ({ leafletLayer: jest.fn() }))
jest.mock('../../map/CoopTileLayer', () => ({
  ...jest.requireActual('../../map/CoopTileLayer'),
  CoopTileLayer: ({ holdInsideArea }: { holdInsideArea: boolean }) => (
    <div data-testid="mock-coop-tile-layer" data-hold-inside-area={String(holdInsideArea)} />
  ),
}))

let capturedMoveend: (() => void) | null = null
let capturedZoomend: (() => void) | null = null

jest.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="mock-map-container">{children}</div>
  ),
  useMap: () => mockMap,
  useMapEvents: (handlers: { moveend?: () => void; zoomend?: () => void }) => {
    if (handlers.zoomend) capturedZoomend = handlers.zoomend
    if (handlers.moveend) {
      capturedMoveend = handlers.moveend
    }
    return null
  },
}))

describe('PinMapCanvas (/src/modules/manual-request/components/PinMapCanvas.tsx)', () => {
  const initialCenter = { latitude: 39.3622, longitude: 22.9425 }

  beforeEach(() => {
    jest.clearAllMocks()
    mapEventListeners.clear()
    capturedMoveend = null
    capturedZoomend = null
    mockMap.getZoom.mockReturnValue(17)
    mockMap.getCenter.mockReturnValue({ lat: initialCenter.latitude, lng: initialCenter.longitude })
    // Restore default setView implementation after tests that override it for edge clamping.
    mockMap.setView.mockImplementation((latLng: [number, number]) => {
      mockMap.getCenter.mockReturnValue({ lat: latLng[0], lng: latLng[1] })
    })
  })

  it('spec 0016 & review fix: moveend that ends at the center it set itself is NOT reported', () => {
    const onUserMove = jest.fn()

    render(<PinMapCanvas center={initialCenter} zoom={17} onUserMove={onUserMove} />)

    expect(capturedMoveend).not.toBeNull()

    // Moveend returns the same coordinates as placed
    mockMap.getCenter.mockReturnValue({ lat: 39.3622, lng: 22.9425 })

    act(() => {
      capturedMoveend!()
    })

    expect(onUserMove).not.toHaveBeenCalled()
  })

  it('spec 0016 & review fix: moveend that ends elsewhere is reported once, whether drag or pan', () => {
    const onUserMove = jest.fn()

    render(<PinMapCanvas center={initialCenter} zoom={17} onUserMove={onUserMove} />)

    // User moved the map (via drag, arrow keys pan, etc.) to a new location
    mockMap.getCenter.mockReturnValue({ lat: 39.365, lng: 22.945 })

    act(() => {
      capturedMoveend!()
    })

    expect(onUserMove).toHaveBeenCalledTimes(1)
    expect(onUserMove).toHaveBeenCalledWith({ latitude: 39.365, longitude: 22.945 })

    // Another moveend with the same new location should not fire onUserMove again
    act(() => {
      capturedMoveend!()
    })

    expect(onUserMove).toHaveBeenCalledTimes(1)
  })

  it('spec 0016 & review fix: a new center prop calls setView, the same one does not', () => {
    const onUserMove = jest.fn()

    const { rerender } = render(
      <PinMapCanvas center={initialCenter} zoom={17} onUserMove={onUserMove} />,
    )

    // Initial mount on initialCenter: placed.current matches center, so setView is not called
    expect(mockMap.setView).not.toHaveBeenCalled()

    // Rerender with a NEW center
    const newCenter = { latitude: 39.37, longitude: 22.95 }
    rerender(<PinMapCanvas center={newCenter} zoom={17} onUserMove={onUserMove} />)

    expect(mockMap.setView).toHaveBeenCalledTimes(1)
    expect(mockMap.setView).toHaveBeenCalledWith([39.37, 22.95], 17, { animate: false, reset: true })

    // Rerender with the SAME coordinates in a new object reference: setView should NOT be called again
    rerender(
      <PinMapCanvas center={{ latitude: 39.37, longitude: 22.95 }} zoom={17} onUserMove={onUserMove} />,
    )

    expect(mockMap.setView).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['en', 'Zoom in', 'Zoom out'],
    ['el', 'Μεγέθυνση', 'Σμίκρυνση'],
  ] as const)('spec 0095 AC-14: in %s the two 48 px zoom buttons are named, and each zooms the map', (language, zoomIn, zoomOut) => {
    render(
      <I18nextProvider i18n={createI18n(language)}>
        <PinMapCanvas center={initialCenter} zoom={17} onUserMove={jest.fn()} />
      </I18nextProvider>,
    )

    for (const name of [zoomIn, zoomOut]) {
      const button = screen.getByRole('button', { name })
      expect(button).toHaveAttribute('title', name)
      expect(button).toHaveAttribute('aria-disabled', 'false')
      expect(button).toHaveClass('size-12')
    }
    fireEvent.click(screen.getByRole('button', { name: zoomIn }))
    expect(mockMap.zoomIn).toHaveBeenCalledTimes(1)
    expect(mockMap.zoomOut).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: zoomOut }))
    expect(mockMap.zoomOut).toHaveBeenCalledTimes(1)
    expect(mockMap.zoomIn).toHaveBeenCalledTimes(1)
  })

  it('spec 0095 AC-14: at the closest and the widest zoom the button is off, does nothing and keeps the focus', () => {
    mockMap.getZoom.mockReturnValue(19)
    render(<PinMapCanvas center={initialCenter} zoom={17} onUserMove={jest.fn()} />)

    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' })
    expect(zoomIn).toHaveAttribute('aria-disabled', 'true')
    expect(zoomOut).toHaveAttribute('aria-disabled', 'false')
    // Not `disabled`: that would drop a keyboard user's focus.
    expect(zoomIn).toBeEnabled()
    zoomIn.focus()
    fireEvent.click(zoomIn)
    expect(mockMap.zoomIn).not.toHaveBeenCalled()
    expect(zoomIn).toHaveFocus()

    // Zoomed all the way out: the other one.
    mockMap.getZoom.mockReturnValue(0)
    act(() => capturedZoomend!())
    expect(zoomIn).toHaveAttribute('aria-disabled', 'false')
    expect(zoomOut).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(zoomOut)
    expect(mockMap.zoomOut).not.toHaveBeenCalled()
  })

  it('spec 0077 AC-4: mounts CoopTileLayer with holdInsideArea enabled', () => {
    render(<PinMapCanvas center={initialCenter} zoom={17} onUserMove={jest.fn()} />)

    expect(screen.getByTestId('mock-coop-tile-layer')).toHaveAttribute('data-hold-inside-area', 'true')
  })

  it('spec 0077 AC-4: bounds arriving after mount (moveend between limits events) never calls onUserMove, while a following user move still does', () => {
    const onUserMove = jest.fn()

    const { unmount } = render(
      <PinMapCanvas center={initialCenter} zoom={17} onUserMove={onUserMove} />,
    )

    // CoopTileLayer snaps the view inside its limits bracket: not a restaurant drag.
    act(() => {
      emitMapEvent(LIMITS_START_EVENT)
      mockMap.getCenter.mockReturnValue({ lat: 39.35, lng: 22.91 })
      capturedMoveend!()
      emitMapEvent(LIMITS_END_EVENT)
    })

    expect(onUserMove).not.toHaveBeenCalled()
    // The limits slid the centre off the pin, so the map is put back on it, exactly and without animation.
    expect(mockMap.setView).toHaveBeenCalledTimes(1)
    expect(mockMap.setView).toHaveBeenCalledWith([39.3622, 22.9425], 17, { animate: false, reset: true })
    expect(mockMap.getCenter()).toEqual({ lat: 39.3622, lng: 22.9425 })

    // Another moveend on the pin after limits finish (Leaflet's own, 200 ms after a resize) is also ignored.
    act(() => {
      capturedMoveend!()
    })
    expect(onUserMove).not.toHaveBeenCalled()

    // A real user drag afterwards is still reported normally.
    mockMap.getCenter.mockReturnValue({ lat: 39.366, lng: 22.946 })
    act(() => {
      capturedMoveend!()
    })

    expect(onUserMove).toHaveBeenCalledTimes(1)
    expect(onUserMove).toHaveBeenCalledWith({ latitude: 39.366, longitude: 22.946 })

    // Unmounting removes the limits listeners so no stale handlers linger on the map.
    unmount()
    expect(mockMap.off).toHaveBeenCalledWith(LIMITS_START_EVENT, expect.any(Function))
    expect(mockMap.off).toHaveBeenCalledWith(LIMITS_END_EVENT, expect.any(Function))
  })

  it('spec 0077 AC-4: a new center prop clamped by the map to the area edge is not reported as a user move', () => {
    const onUserMove = jest.fn()
    const clampedEdge = { lat: 39.51, lng: 23.12 }

    // Simulate Leaflet clamping setView to the area's edge and firing moveend synchronously
    // (which Leaflet does when animate is false).
    mockMap.setView.mockImplementation(() => {
      mockMap.getCenter.mockReturnValue(clampedEdge)
      capturedMoveend!()
    })

    const { rerender } = render(
      <PinMapCanvas center={initialCenter} zoom={17} onUserMove={onUserMove} />,
    )

    // Move center prop to a point outside the Volos area box.
    rerender(
      <PinMapCanvas
        center={{ latitude: 40.5, longitude: 24.0 }}
        zoom={17}
        onUserMove={onUserMove}
      />,
    )

    expect(mockMap.setView).toHaveBeenCalledWith([40.5, 24.0], 17, { animate: false, reset: true })
    expect(onUserMove).not.toHaveBeenCalled()

    // A follow-up moveend at the clamped edge still does not count as a user move.
    act(() => {
      capturedMoveend!()
    })
    expect(onUserMove).not.toHaveBeenCalled()

    // Moving away from the clamped edge by dragging is still reported.
    mockMap.getCenter.mockReturnValue({ lat: 39.48, lng: 23.08 })
    act(() => {
      capturedMoveend!()
    })

    expect(onUserMove).toHaveBeenCalledTimes(1)
    expect(onUserMove).toHaveBeenCalledWith({ latitude: 39.48, longitude: 23.08 })
  })
})
