// Row 314: removing words must not take one a page still shows. Every key a source file writes in t('...')
// has to exist in both languages, or the page shows the raw key ("orderPage.deadline").
// Only literal keys are read; a key built at run time (a template or a variable) is not seen here.
import fs from 'fs'
import path from 'path'
import { el } from './resources/el'
import { en } from './resources/en'

const SRC = path.join(__dirname, '..')

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(fullPath)
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [fullPath] : []
  })
}

// `t('a.b'` with either quote. `\b` keeps out names that only end in t, such as `get('x')`.
const LITERAL_KEY = /\bt\(\s*['"]([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)['"]/g

// Follows "a.b.c" into the words. A key with a count is stored as `c_one` and `c_other`.
function has(words: object, key: string): boolean {
  const parts = key.split('.')
  const last = parts.pop()!
  let node: any = words
  for (const part of parts) node = node?.[part]
  return typeof node?.[last] === 'string' || typeof node?.[`${last}_other`] === 'string'
}

describe('every key a source file names exists in both languages', () => {
  const used = new Set(
    sourceFiles(SRC).flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(LITERAL_KEY)].map((m) => m[1]!)),
  )

  it.each([
    ['English', en],
    ['Greek', el],
  ])('%s has them all', (_name, words) => {
    expect(used.size).toBeGreaterThan(100)

    expect([...used].filter((key) => !has(words, key))).toEqual([])
  })
})
