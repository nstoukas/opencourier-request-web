// The area the co-op's own map covers (spec 0077, AC-4 and AC-5). The backend's tiles/refresh.sh writes
// `area.json` beside the tiles, and ./devup.sh tiles-data (or nginx on a server) serves both from this
// app's own origin. Every map on a page shares one read of it.

// What `area.json` holds. `bounds` is [west, south, east, north] in degrees; `maxZoom` is the deepest zoom the
// file has data for (maps zoom further by drawing that data larger).
export interface CoopArea {
  bounds: [number, number, number, number]
  maxZoom: number
}

export const AREA_JSON_URL = '/tiles/area.json'
export const AREA_TILES_URL = '/tiles/area.pmtiles'

// Logged once per page in a development build when the area cannot be read (AC-5). The map's own note names
// no command: a restaurant can't run it.
export const TILES_NOT_PREPARED_LOG = 'Map tiles not prepared: ./devup.sh tiles-data'

// One promise for the whole page: the first map starts the read, every later map waits on the same answer.
// `null` means "no area": a missing file, an error, or JSON that is not the shape above.
let areaRead: Promise<CoopArea | null> | null = null

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

// Checks the parsed JSON field by field, so a half written or unexpected file counts as no area (AC-5).
export function parseCoopArea(json: unknown): CoopArea | null {
  if (typeof json !== 'object' || json === null) return null
  const { bounds, maxZoom } = json as { bounds?: unknown; maxZoom?: unknown }
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(isFiniteNumber)) return null
  // Four numbers, checked just above, so the tuple type is safe here.
  const [west, south, east, north] = bounds as [number, number, number, number]
  if (west >= east || south >= north) return null
  if (!isFiniteNumber(maxZoom) || !Number.isInteger(maxZoom) || maxZoom < 0) return null
  return { bounds: [west, south, east, north], maxZoom }
}

async function readCoopArea(): Promise<CoopArea | null> {
  let area: CoopArea | null = null
  try {
    const response = await fetch(AREA_JSON_URL)
    if (response.status === 200) area = parseCoopArea(await response.json())
  } catch {
    area = null
  }
  if (area === null && process.env.NODE_ENV === 'development') {
    console.warn(TILES_NOT_PREPARED_LOG)
  }
  return area
}

// The area, read once per page load. There is no retry until the page is reloaded (AC-5).
export function loadCoopArea(): Promise<CoopArea | null> {
  if (areaRead === null) areaRead = readCoopArea()
  return areaRead
}

// For tests only: forget the shared read, so each test starts as a fresh page load.
export function resetCoopAreaForTests(): void {
  areaRead = null
}
