// The co-op's own map background (spec 0077, AC-3 to AC-6). Placed inside a react-leaflet MapContainer in
// place of a TileLayer. It draws the area file this app serves itself (`/tiles/area.pmtiles`), so no map
// request ever leaves for another host: no tiles, styles, fonts or sprites from anywhere else.
// Browser only, like every file that imports Leaflet: load it through a `next/dynamic` map with `ssr: false`.
'use client'

import React, { useEffect, useState } from 'react'
import L from 'leaflet'
import { useMap } from 'react-leaflet'
import { leafletLayer } from 'protomaps-leaflet'
import { useTranslation } from 'react-i18next'
import { AREA_TILES_URL, CoopArea, loadCoopArea } from './coopArea'
import { COOP_MAP_ATTRIBUTION } from './mapAttribution'

// The deepest zoom a person can reach. Past the file's own data zoom (15) the layer draws that data larger.
const MAP_MAX_ZOOM = 19

// Leaflet events fired around applying the limits. A map that reports the user's own moves (the pin maps)
// listens to them, so a move the limits caused is never taken for the restaurant's drag (AC-4).
export const LIMITS_START_EVENT = 'cooplimitsstart'
export const LIMITS_END_EVENT = 'cooplimitsend'

// The app's own font stack (docs/DESIGN.md, the system sans serif fonts): the labels use the same faces as the
// page around the map, already on the device, so nothing is fetched for them (AC-3).
export const APP_FONT_FAMILY =
  "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"

// A CSS font string ending in the generic `sans-serif` ("400 12px sans-serif") with the app's stack in its place.
function withAppFont(font: string): string {
  return font.endsWith('sans-serif') ? font.slice(0, -'sans-serif'.length) + APP_FONT_FAMILY : font
}

// protomaps-leaflet 5.1.0 (pinned exactly) gives each label rule a `font` somewhere inside it: a CSS font string
// ending in the generic `sans-serif` (3 of the light flavor's 9 rules), or a function of the zoom and the place
// that returns such a string (the other 6), or a `family` of `sans-serif`. This walks the rules and swaps in the
// app's stack for all three; a function is wrapped, so whatever it returns gets the same swap. If a later version
// stores fonts differently, nothing matches and the labels keep the generic sans serif: never an error, never a
// download.
export function appFontInLabelRules(rules: unknown[]): void {
  const seen = new Set<object>()
  const visit = (value: unknown): void => {
    if (typeof value !== 'object' || value === null || seen.has(value)) return
    seen.add(value)
    const record = value as Record<string, unknown>
    const font = record.font
    if (typeof font === 'string') {
      record.font = withAppFont(font)
    } else if (typeof font === 'function') {
      record.font = (...args: unknown[]) => {
        const chosen: unknown = font(...args)
        return typeof chosen === 'string' ? withAppFont(chosen) : chosen
      }
    }
    if (record.family === 'sans-serif') record.family = APP_FONT_FAMILY
    Object.values(record).forEach(visit)
  }
  rules.forEach(visit)
}

// Applies the area's limits with the map's own methods (AC-4); the MapContainer's props are read only at mount.
// - The most zoom is the same on every map. Nothing is done while the map has no size (a closed dialog).
// - `holdInsideArea` sets a least zoom, the one where the view still fits inside the area, recomputed on every
//   resize; the zoom only changes when it is below it, never with an animation. It also keeps panning inside
//   the area (request-web's pin map, adminweb's region map).
// - The maps that show where something really is pass false: the dispatch and SOS maps, where a rider may be
//   outside the area, or an SOS trail longer than it, and the dispatcher must be able to frame them (value 3);
//   and the pickup map, whose whole use is to show a pin in the wrong place. They are never zoomed in or moved.
function applyLimits(map: L.Map, bounds: L.LatLngBounds, holdInsideArea: boolean): void {
  const size = map.getSize()
  if (size.x === 0 || size.y === 0) return
  map.setMaxZoom(MAP_MAX_ZOOM)
  if (!holdInsideArea) return
  map.fire(LIMITS_START_EVENT)
  try {
    // getBoundsZoom never answers below the map's current least zoom, so the last one is cleared first:
    // otherwise a map that got smaller would keep the larger map's limit.
    map.options.minZoom = 0
    const leastZoom = map.getBoundsZoom(bounds, true)
    if (map.getZoom() < leastZoom) map.setZoom(leastZoom, { animate: false })
    map.setMinZoom(leastZoom)
    // Full viscosity: a drag stops at the edge instead of springing back.
    map.options.maxBoundsViscosity = 1
    map.panInsideBounds(bounds, { animate: false })
    map.setMaxBounds(bounds)
  } finally {
    map.fire(LIMITS_END_EVENT)
  }
}

interface CoopTileLayerProps {
  // true: panning stays inside the area. false: the maps that must show a rider or a pin
  // wherever it is (dispatch, SOS, pickup).
  holdInsideArea: boolean
}

type AreaState = { kind: 'loading' } | { kind: 'ready'; area: CoopArea } | { kind: 'unavailable' }

export function CoopTileLayer({ holdInsideArea }: CoopTileLayerProps) {
  // useMap = react-leaflet's hook that hands this child the Leaflet map it sits in.
  const map = useMap()
  const { t } = useTranslation()
  const [state, setState] = useState<AreaState>({ kind: 'loading' })

  // The plain background (the design system's `muted`, AC-5), set on the container itself so it wins over
  // leaflet.css's grey whatever the stylesheet order.
  useEffect(() => {
    const container = map.getContainer()
    const before = container.style.backgroundColor
    container.style.backgroundColor = 'hsl(var(--muted))'
    return () => {
      container.style.backgroundColor = before
    }
  }, [map])

  // One shared read of area.json per page; a map that unmounts meanwhile ignores the answer.
  useEffect(() => {
    let live = true
    // `void`: the read never rejects (it answers null on any failure), so there is nothing to catch here.
    void loadCoopArea().then((area) => {
      if (live) setState(area ? { kind: 'ready', area } : { kind: 'unavailable' })
    })
    return () => {
      live = false
    }
  }, [])

  // The attribution control shows only while a layer is on the map.
  useEffect(() => {
    // Leaflet's types say every map has one, but a map made with `attributionControl: false` has none.
    const attribution = map.attributionControl as L.Control.Attribution | undefined
    const control = attribution?.getContainer()
    if (!control) return
    control.style.display = state.kind === 'ready' ? '' : 'none'
  }, [map, state.kind])

  useEffect(() => {
    if (state.kind !== 'ready') return
    const { maxZoom, bounds: box } = state.area
    const [west, south, east, north] = box
    const bounds = L.latLngBounds([south, west], [north, east])

    const layer = leafletLayer({
      url: AREA_TILES_URL,
      flavor: 'light',
      lang: 'el',
      maxDataZoom: maxZoom,
      maxZoom: MAP_MAX_ZOOM,
      attribution: COOP_MAP_ATTRIBUTION,
    })
    appFontInLabelRules(layer.labelRules)
    // `leafletLayer` returns a Leaflet layer the plugin types loosely; addTo puts it on this map.
    ;(layer as unknown as L.Layer).addTo(map)

    const onResize = () => applyLimits(map, bounds, holdInsideArea)
    map.whenReady(() => {
      applyLimits(map, bounds, holdInsideArea)
      map.on('resize', onResize)
    })

    return () => {
      map.off('resize', onResize)
      map.removeLayer(layer as unknown as L.Layer)
    }
  }, [map, state, holdInsideArea])

  if (state.kind !== 'unavailable') return null
  // A one line note in the bottom left corner (AC-5); the map's markers and pins render as usual around it.
  // `z-[1000]` is Leaflet's own scale, not the design system's: its panes and controls reach 1000, and the
  // note must sit above the tiles like a control does.
  return (
    <p
      role="status"
      className="pointer-events-none absolute bottom-1 left-1 z-[1000] rounded bg-background/90 px-2 py-0.5 text-xs text-muted-foreground"
    >
      {t('map.backgroundUnavailable')}
    </p>
  )
}
