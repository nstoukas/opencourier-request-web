// The credit line every map shows for the co-op's own tiles (spec 0077, AC-6), after Leaflet's own prefix.
// The map data is OpenStreetMap's (its licence asks for this credit and link), cut from Protomaps' build.
// Kept in its own file so CoopTileLayer itself holds no web address (spec 0077, AC-7): these are links a
// person may follow, never something the map requests.
export const COOP_MAP_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>' +
  ' · <a href="https://protomaps.com">Protomaps</a>'
