// The Leaflet map behind the drop off pin (spec 0016, AC-4). Browser only: Leaflet reads `window` when it
// loads, so PinMap loads this file with next/dynamic and `ssr: false`. Tests mock this file (react-leaflet is
// ESM only and next/jest does not transform it).
'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useTranslation } from 'react-i18next'
import { Minus, Plus } from '@phosphor-icons/react'
import { MapContainer, useMap, useMapEvents } from 'react-leaflet'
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

// The widest zoom at which the view, centred on `point`, is still inside the area; null when there is none (the
// point is outside the area or right at its edge) or the area is not known yet. Wider than this Leaflet shifts
// the centre back inside the area, and here the centre is the customer's pin: that moved it by up to about 2 km
// in Volos.
function widestZoomAround(map: L.Map, point: L.LatLng): number | null {
  const bounds = map.options.maxBounds
  // `instanceof` also tells TypeScript which of the two types Leaflet allows here this is (setMaxBounds always
  // stores real bounds).
  if (!(bounds instanceof L.LatLngBounds)) return null
  const half = map.getSize().divideBy(2)
  if (half.x === 0 || half.y === 0) return null
  for (let zoom = 0; zoom <= map.getMaxZoom(); zoom += 1) {
    // Half the map's size each way from the point, in pixels at this zoom, turned back into coordinates.
    const pixel = map.project(point, zoom)
    const view = L.latLngBounds(map.unproject(pixel.subtract(half), zoom), map.unproject(pixel.add(half), zoom))
    if (bounds.contains(view)) return zoom
  }
  return null
}

// `reset` places the exact centre: without it Leaflet pans by whole pixels, and zoomed out one pixel is tens of
// metres. Leaflet reads it, but its types leave it out, so the type here adds it.
const EXACT_PLACEMENT: L.ZoomPanOptions & { reset: boolean } = { animate: false, reset: true }

// Puts the map's centre, the pin, on `point`, zooming in only when the view would not fit inside the area
// around it. Only a point outside the area (or right at its edge) ends up somewhere else: at the edge.
function putPinOn(map: L.Map, point: GeoPoint): void {
  const widest = widestZoomAround(map, L.latLng(point.latitude, point.longitude)) ?? 0
  map.setView([point.latitude, point.longitude], Math.max(map.getZoom(), widest), EXACT_PLACEMENT)
}

// Follows the `center` prop and reports the restaurant's moves. `placed` is the last centre this
// component put the map on (the prop). Leaflet fires `moveend` for that setView too, and for a zoom,
// which keeps the centre (the least zoom set below sees to it near the area's edge): both end where `placed`
// is, so neither is reported, and the map placing itself never clears the restaurant's confirmation. Any other
// move (a drag, the arrow keys, a shift drag box zoom) ends somewhere else and is reported, so the point always
// follows what the pin shows.
// Two moves are the map's own and are never reported (spec 0077, AC-4): the co-op map's limits snapping the
// view (between LIMITS_START_EVENT and LIMITS_END_EVENT, on arrival and on every resize), after which the map
// goes back on the pin, and a placement of the `center` prop. Each leaves the restaurant's point as it was.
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
      // Zooming out stops where the view around the pin would leave the area, so a zoom never moves the pin.
      // Set again after every move: the nearer the edge, the sooner. Never above the zoom on screen.
      const widest = widestZoomAround(map, map.getCenter())
      if (widest !== null) map.setMinZoom(Math.min(widest, map.getZoom()))
      // The map's own move: whoever started it puts the map back on the pin and sets `placed`.
      if (ownMove.current) return
      const now = centreNow()
      if (samePlace(now, placed.current)) return
      placed.current = now
      onUserMove(now)
    },
  })

  // The limits' own events are not in react-leaflet's typed event list, so they are subscribed by hand.
  useEffect(() => {
    const onStart = () => {
      ownMove.current = true
    }
    const onEnd = () => {
      // Still the map's own move: Leaflet may have slid the centre while fitting the view into the area.
      putPinOn(map, placed.current)
      ownMove.current = false
      placed.current = centreNow()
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
      putPinOn(map, center)
    } finally {
      ownMove.current = false
    }
    placed.current = centreNow()
  }, [center, map, centreNow])

  return null
}

// Zoom in and out, 48 px each (spec 0095, AC-14). At the closest or the widest zoom a button is greyed and does nothing,
// but keeps the focus (`aria-disabled`, not `disabled`), so a keyboard user can go on to the other one.
function ZoomButtons() {
  const { t } = useTranslation()
  const map = useMap()
  const boxRef = useRef<HTMLDivElement>(null)
  const readZoom = useCallback(
    () => ({ canIn: map.getZoom() < map.getMaxZoom(), canOut: map.getZoom() > map.getMinZoom() }),
    [map],
  )
  const [{ canIn, canOut }, setZoom] = useState(readZoom)
  // `zoomlevelschange`: the least zoom moves with the pin, and the closest comes with the map's own data.
  const update = () => setZoom(readZoom())
  useMapEvents({ zoomend: update, zoomlevelschange: update })
  // The map may have settled between the first drawing and the subscription above.
  useEffect(() => setZoom(readZoom()), [readZoom])

  // A press here is not a press on the map: without this a quick second one would also zoom by double click.
  useEffect(() => {
    if (!boxRef.current) return
    L.DomEvent.disableClickPropagation(boxRef.current)
    L.DomEvent.disableScrollPropagation(boxRef.current)
  }, [])

  const button =
    'flex size-12 items-center justify-center rounded-full border border-border-strong bg-background shadow-action transition hover:bg-accent focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground/50'

  return (
    <div ref={boxRef} className="absolute right-2 top-2 z-[1000] flex flex-col gap-2">
      <button
        type="button"
        className={button}
        aria-label={t('pin.zoomIn')}
        title={t('pin.zoomIn')}
        aria-disabled={!canIn}
        onClick={() => (canIn ? map.zoomIn() : undefined)}
      >
        <Plus className="size-6" />
      </button>
      <button
        type="button"
        className={button}
        aria-label={t('pin.zoomOut')}
        title={t('pin.zoomOut')}
        aria-disabled={!canOut}
        onClick={() => (canOut ? map.zoomOut() : undefined)}
      >
        <Minus className="size-6" />
      </button>
    </div>
  )
}

export function PinMapCanvas({ center, zoom, onUserMove }: PinMapCanvasProps) {
  const { t } = useTranslation()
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
        // Leaflet's own + and − buttons are small and carry English tooltips: ZoomButtons below takes their place.
        zoomControl={false}
        className="h-full w-full"
      >
        <ZoomButtons />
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
