// Row 314: the old "admin mode" is gone, so no source file may read its environment variable again.
import fs from 'fs'
import path from 'path'

const ROOT = path.join(__dirname, '..')
const VARIABLE = 'NEXT_PUBLIC_MANUAL_REQUEST_API_MODE'

// Every file under `dir`, leaving out tests (they set the variable on purpose, to show it changes nothing).
function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(fullPath)
    return /\.test\.[jt]sx?$/.test(entry.name) ? [] : [fullPath]
  })
}

describe('row 314: nothing reads the removed API mode', () => {
  it(`no source file names ${VARIABLE}`, () => {
    const files = sourceFiles(__dirname)
    expect(files.length).toBeGreaterThan(50)
    // The root files that configure the app, too.
    for (const name of ['next.config.js', 'local.env', 'README.md', '.run-dev.sh']) {
      const file = path.join(ROOT, name)
      if (fs.existsSync(file)) files.push(file)
    }

    const offenders = files.filter((file) => fs.readFileSync(file, 'utf8').includes(VARIABLE))

    expect(offenders.map((file) => path.relative(ROOT, file))).toEqual([])
  })
})
