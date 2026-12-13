// Spec 0077, AC-7: guard ensuring no web map in request-web calls OpenStreetMap's public tile servers
// and CoopTileLayer itself holds no http:// or https:// literal.
import fs from 'fs'
import path from 'path'

const SRC_DIR = __dirname
const COOP_TILE_LAYER_PATH = path.join(SRC_DIR, 'modules', 'map', 'CoopTileLayer.tsx')

// Matches both bare tile.openstreetmap.org and subdomain forms like {s}.tile.openstreetmap.org.
const OSM_PUBLIC_TILE_RE = /(?:\{s\}\.|[a-z0-9-]+\.)?tile\.openstreetmap\.org/i
const HTTP_LITERAL_RE = /https?:\/\//i

function isTestFile(filePath: string): boolean {
  const base = path.basename(filePath)
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(base)) return true
  const segments = filePath.split(path.sep)
  return segments.includes('__tests__')
}

// Walks every non-test file under src recursively so new folders are checked automatically.
function collectNonTestSourceFiles(dir: string): string[] {
  const found: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue
      found.push(...collectNonTestSourceFiles(fullPath))
    } else if (entry.isFile() && !isTestFile(fullPath)) {
      found.push(fullPath)
    }
  }
  return found
}

describe('noPublicTiles (spec 0077, AC-7)', () => {
  it('matcher catches both bare and {s}. tile.openstreetmap.org URLs', () => {
    expect(OSM_PUBLIC_TILE_RE.test('https://tile.openstreetmap.org/{z}/{x}/{y}.png')).toBe(true)
    expect(OSM_PUBLIC_TILE_RE.test('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png')).toBe(true)
    expect(OSM_PUBLIC_TILE_RE.test('/tiles/area.pmtiles')).toBe(false)
  })

  it('no non-test source file under src references tile.openstreetmap.org', () => {
    const files = collectNonTestSourceFiles(SRC_DIR)
    expect(files.length).toBeGreaterThan(0)

    const offenders: string[] = []
    for (const filePath of files) {
      const content = fs.readFileSync(filePath, 'utf8')
      if (OSM_PUBLIC_TILE_RE.test(content)) {
        offenders.push(path.relative(SRC_DIR, filePath))
      }
    }

    expect(offenders).toEqual([])
  })

  it('src/modules/map/CoopTileLayer.tsx contains no http:// or https:// literal', () => {
    expect(fs.existsSync(COOP_TILE_LAYER_PATH)).toBe(true)
    const content = fs.readFileSync(COOP_TILE_LAYER_PATH, 'utf8')
    const matches = content.match(new RegExp(HTTP_LITERAL_RE.source, 'gi')) ?? []

    expect(matches).toEqual([])
  })
})
