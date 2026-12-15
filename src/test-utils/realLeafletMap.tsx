// Tests only: the REAL Leaflet map under Jest (spec 0077, AC-4). A hand built fake map answers whatever the
// test told it to, so it cannot show Leaflet clamping a zoom, refusing a wider one or moving the centre; those
// are the bugs the limits had. Here only react-leaflet is replaced (it ships ES modules next/jest does not
// transform), by a thin layer over the real `L.map`. adminweb has a copy of this file; keep the two alike.
import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { act } from '@testing-library/react'
import L from 'leaflet'

// area.json as the dev instance serves it: [west, south, east, north].
const DEV_AREA = { bounds: [22.804, 39.248, 23.089, 39.494], maxZoom: 15 }

// jsdom lays nothing out, so every element measures 0 x 0. Leaflet reads its size from these two properties.
let mapSize = { width: 0, height: 0 }

export function stubMapSize(width: number, height: number): void {
  mapSize = { width, height }
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => mapSize.width })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => mapSize.height })
  // Leaflet puts the scroll back after it focuses the map; jsdom has no scrolling and logs an error.
  window.scrollTo = () => undefined
}

// Gives the map a new size and tells Leaflet the way its own window resize handler does: `resize` fires at once
// and `moveend` 200 ms later (the order matters: the area's limits are applied on `resize`). The clock is faked
// only for this call, so the late `moveend` has fired when it returns.
export function resizeMap(map: L.Map, width: number, height: number): void {
  mapSize = { width, height }
  jest.useFakeTimers()
  try {
    act(() => {
      map.invalidateSize({ debounceMoveend: true })
    })
    act(() => {
      jest.advanceTimersByTime(200)
    })
  } finally {
    jest.useRealTimers()
  }
}

// Holds area.json back until the returned function is called, so a test decides what happens first: the area
// or the map's own first view.
export function holdAreaBack(): () => Promise<void> {
  let answer: (response: Response) => void = () => undefined
  const waiting = new Promise<Response>((resolve) => {
    answer = resolve
  })
  global.fetch = jest.fn(() => waiting)
  return async () => {
    await act(async () => {
      answer({ status: 200, json: () => Promise.resolve(DEV_AREA) } as unknown as Response)
      // One turn of the event loop: the read's whole promise chain settles inside act.
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

let newestMap: L.Map | null = null

// The map of the component rendered last.
export function realMap(): L.Map {
  if (newestMap === null) throw new Error('no map has been rendered')
  return newestMap
}

const MapContext = createContext<L.Map | null>(null)

function useMap(): L.Map {
  const map = useContext(MapContext)
  if (map === null) throw new Error('useMap outside a MapContainer')
  return map
}

// Subscribes on the real map and unsubscribes again, as react-leaflet's hook does.
function useMapEvents(handlers: L.LeafletEventHandlerFnMap): L.Map {
  const map = useMap()
  useEffect(() => {
    map.on(handlers)
    return () => {
      map.off(handlers)
    }
  }, [map, handlers])
  return map
}

interface MapContainerProps extends L.MapOptions {
  children?: React.ReactNode
  center: L.LatLngExpression
  zoom: number
}

// Makes the map once, sets its first view, then renders the children, in the order react-leaflet does.
function MapContainer({ children, center, zoom, ...options }: MapContainerProps) {
  const box = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<L.Map | null>(null)
  // The props of the first render only: react-leaflet reads them once, at mount.
  const atMount = useRef({ center, zoom, options })
  useEffect(() => {
    if (box.current === null) return undefined
    const made = L.map(box.current, {
      ...atMount.current.options,
      // No animation and no glide after a drag: every move has ended when the call returns.
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
      inertia: false,
    })
    made.setView(atMount.current.center, atMount.current.zoom)
    newestMap = made
    setMap(made)
    return () => {
      made.remove()
    }
  }, [])
  return (
    <div ref={box} data-testid="real-map">
      {map ? <MapContext.Provider value={map}>{children}</MapContext.Provider> : null}
    </div>
  )
}

const Nothing = () => null

// What `jest.mock('react-leaflet', ...)` returns. Markers and lines draw nothing: these tests ask the map
// itself what is on screen.
export const reactLeafletStandIn = {
  MapContainer,
  useMap,
  useMapEvents,
  ZoomControl: Nothing,
  CircleMarker: Nothing,
  Marker: Nothing,
  Polyline: Nothing,
  Popup: Nothing,
  Tooltip: Nothing,
}

// What `jest.mock('protomaps-leaflet', ...)` returns: an empty layer Leaflet can really add and remove.
// Used by name inside `jest.mock`, which Fallow cannot follow.
// fallow-ignore-next-line unused-export
export const protomapsStandIn = {
  leafletLayer: () => Object.assign(L.layerGroup(), { labelRules: [] }),
}
