// The Leaflet map behind the drop off pin (spec 0016, AC-4). Browser only: Leaflet reads `window` when it
// loads, so PinMap loads this file with next/dynamic and `ssr: false`. Tests mock this file (react-leaflet is
// ESM only and next/jest does not transform it).
'use client'

import React, { useCallback, useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useTranslation } from 'react-i18next'
import { MapContainer, useMap, useMapEvents, ZoomControl } from 'react-leaflet'
import { CoopTileLayer, LIMITS_END_EVENT, LIMITS_START_EVENT } from '../../map/CoopTileLayer'
import type { GeoPoint } from '../utils/orderForm'

export interface PinMapCanvasProps {
  center: GeoPoint
  zoom: number
  // Called only after the restaurant dragged the map, with the new centre (where the pin now sits).
  onUserMove: (center: GeoPoint) => void
}

// Below one millionth of a degree (about 10 cm) two centres are the same place.
const SAME_PLACE = 1e-6

function samePlace(a: GeoPoint, b: GeoPoint): boolean {
  return Math.abs(a.latitude - b.latitude) < SAME_PLACE && Math.abs(a.longitude - b.longitude) < SAME_PLACE
}

// Stops zooming out where the view, centred on the pin, would cross the area's edge. Past that point Leaflet
// shifts the centre back inside the area, and here the centre is the customer's pin: zooming out and in again
// would move the pin, by up to about 2 km in Volos, and drop its confirmation. Called after every move, since
// the nearer the pin is to the edge the sooner zooming out has to stop. Does nothing until the co-op's map has
// set its bounds.
function keepPinOnZoomOut(map: L.Map): void {
  const bounds = map.options.maxBounds
  // `instanceof` also tells TypeScript which of the two types Leaflet allows here this is (setMaxBounds always
  // stores real bounds).
  if (!(bounds instanceof L.LatLngBounds)) return
  const half = map.getSize().divideBy(2)
  if (half.x === 0 || half.y === 0) return
  // The view now on screen is inside the area, so the search never needs to go past the current zoom.
  let least = 0
  while (least < map.getZoom()) {
    const pin = map.project(map.getCenter(), least)
    const view = L.latLngBounds(map.unproject(pin.subtract(half), least), map.unproject(pin.add(half), least))
    if (bounds.contains(view)) break
    least += 1
  }
  map.setMinZoom(least)
}

// Follows the `center` prop and reports the restaurant's moves. `placed` is the last centre this
// component put the map on (the prop). Leaflet fires `moveend` for that setView too, and for a zoom,
// which keeps the centre (keepPinOnZoomOut sees to it near the area's edge): both end where `placed` is, so neither is reported, and the map placing itself
// never clears the restaurant's confirmation. Any other move (a drag, the arrow keys, a shift drag box
// zoom) ends somewhere else and is reported, so the point always follows what the pin shows.
// Two moves are the map's own and are never reported (spec 0077, AC-4): the co-op map's limits snapping the
// view (between LIMITS_START_EVENT and LIMITS_END_EVENT), and a placement clamped to the edge of the area.
// Each leaves the restaurant's point as it was; the new centre only becomes `placed`.
function CenterFollower({ center, onUserMove }: Omit<PinMapCanvasProps, 'zoom'>) {
  const map = useMap()
  const placed = useRef<GeoPoint>(center)
  // True while the map moves itself (the limits, or a placement below), so that move is not the restaurant's.
  const ownMove = useRef(false)

  // useCallback = the same function between renders while `map` is the same, so the effects below can list it.
  const centreNow = useCallback((): GeoPoint => {
    const { lat, lng } = map.getCenter()
    return { latitude: lat, longitude: lng }
  }, [map])

  // useMapEvents = react-leaflet's hook that subscribes this component to the map's events.
  useMapEvents({
    moveend: () => {
      keepPinOnZoomOut(map)
      const now = centreNow()
      if (samePlace(now, placed.current)) return
      placed.current = now
      if (!ownMove.current) onUserMove(now)
    },
  })

  // The limits' own events are not in react-leaflet's typed event list, so they are subscribed by hand.
  useEffect(() => {
    const onStart = () => {
      ownMove.current = true
    }
    const onEnd = () => {
      ownMove.current = false
      placed.current = centreNow()
      // The limits just set the area's own least zoom; the pin's is the same or closer in.
      keepPinOnZoomOut(map)
    }
    map.on(LIMITS_START_EVENT, onStart)
    map.on(LIMITS_END_EVENT, onEnd)
    return () => {
      map.off(LIMITS_START_EVENT, onStart)
      map.off(LIMITS_END_EVENT, onEnd)
    }
  }, [map, centreNow])

  // Compared with the last centre set here, not the live one, so a form render during a drag never
  // snaps the map back. A point outside the area lands at its edge: that edge becomes `placed`, so it is
  // not taken for a move.
  useEffect(() => {
    if (samePlace(center, placed.current)) return
    placed.current = center
    // Without animation Leaflet fires `moveend` inside setView, so the flag must cover the call itself.
    ownMove.current = true
    try {
      map.setView([center.latitude, center.longitude], map.getZoom(), { animate: false })
    } finally {
      ownMove.current = false
    }
    placed.current = centreNow()
  }, [center, map, centreNow])

  return null
}

export function PinMapCanvas({ center, zoom, onUserMove }: PinMapCanvasProps) {
  const { t, i18n } = useTranslation()
  return (
    // `isolate` starts a stacking context, so Leaflet's own z-index values (up to 1000) stay inside this box
    // and never paint over the page's sticky header or the fixed Get price bar.
    <div
      role="group"
      aria-label={t('pin.mapLabel')}
      className="relative isolate h-[220px] w-full overflow-hidden rounded-md border"
    >
      {/* Zooming keeps the centre where it is ('center'), so only a drag moves the pin's point. */}
      <MapContainer
        center={[center.latitude, center.longitude]}
        zoom={zoom}
        scrollWheelZoom="center"
        touchZoom="center"
        doubleClickZoom="center"
        // Leaflet's own + and − buttons carry English tooltips, so they are replaced by the ZoomControl below.
        zoomControl={false}
        className="h-full w-full"
      >
        {/* react-leaflet builds the control once and ignores new titles; a new `key` per language makes
            React build a fresh one, so the tooltips follow a switch. */}
        <ZoomControl
          key={i18n.language}
          position="topleft"
          zoomInTitle={t('pin.zoomIn')}
          zoomOutTitle={t('pin.zoomOut')}
        />
        {/* The co-op's own map of its area, held inside it (spec 0077). */}
        <CoopTileLayer holdInsideArea />
        <CenterFollower center={center} onUserMove={onUserMove} />
      </MapContainer>
      {/* The pin stays at the centre; the map moves under it. Its tip marks the point. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 24 36"
        className="pointer-events-none absolute left-1/2 top-1/2 z-[1000] h-9 w-6 -translate-x-1/2 -translate-y-full"
      >
        <path
          d="M12 0C5.4 0 0 5.4 0 12c0 9 12 24 12 24s12-15 12-24C24 5.4 18.6 0 12 0z"
          className="fill-primary stroke-background"
          strokeWidth="1.5"
        />
        <circle cx="12" cy="12" r="4.5" className="fill-background" />
      </svg>
    </div>
  )
}
