// Row 314: removing words must not take one a page still shows. Every key a source file writes in t('...')
// has to exist in both languages, or the page shows the raw key ("orderPage.deadline").
// Read: t('...') literals, the `labelKey: '...'` and `hintKey: '...'` literals of the tables a page maps over, and the
// keys built at run time that are listed below. A key built any other way is not seen here.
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

const TABLE_KEY = /\b(?:labelKey|hintKey):\s*['"]([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)['"]/g

// Built from a template: `orderPage.${time.labelKey}` and `privacy.customers.in.${language}`.
const TEMPLATE_KEYS = [
  'orderPage.delivered',
  'orderPage.dropoffAsked',
  'privacy.customers.in.en',
  'privacy.customers.in.el',
]

// Follows "a.b.c" into the words. A key with a count is stored as `c_one` and `c_other`.
function has(words: object, key: string): boolean {
  const parts = key.split('.')
  const last = parts.pop()!
  let node: any = words
  for (const part of parts) node = node?.[part]
  return typeof node?.[last] === 'string' || typeof node?.[`${last}_other`] === 'string'
}

describe('every key a source file names exists in both languages', () => {
  const found = (pattern: RegExp) =>
    sourceFiles(SRC).flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(pattern)].map((m) => m[1]!))
  const used = new Set([...found(LITERAL_KEY), ...found(TABLE_KEY), ...TEMPLATE_KEYS])

  it('reads the keys of the tables too', () => {
    expect(found(TABLE_KEY)).toEqual(expect.arrayContaining(['form.sizeSmallHint', 'frame.navCustomers']))
  })

  it.each([
    ['English', en],
    ['Greek', el],
  ])('%s has them all', (_name, words) => {
    expect(used.size).toBeGreaterThan(100)

    expect([...used].filter((key) => !has(words, key))).toEqual([])
  })
})
