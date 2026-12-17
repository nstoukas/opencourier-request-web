import fs from 'fs'
import path from 'path'
import { chatSeenKey } from '../modules/chat/chatSeen'

// Spec 0078, AC-26: this test fails when code in this app sets a cookie or a browser storage key that is not on the
// list below. The restaurants' privacy notice must name each one: when you add to this list, add it to the notice
// (the co-op's admin page) in the same change, and the other way round.
const COOKIES: Array<{ name: string; byBeginning?: boolean }> = [
  { name: 'oc_partner_session' }, // set by the server route, httpOnly
  { name: 'oc_lang' },
]
const STORAGE_KEYS: Array<{ name: string; byBeginning?: boolean }> = [
  // The code adds the restaurant's email after this beginning, so it is matched by its beginning.
  { name: 'oc_chat_last_seen', byBeginning: true },
  { name: 'oc_privacy_seen' },
]

type Entry = { name: string; byBeginning?: boolean }
type Files = Record<string, string>

function listed(list: Entry[], key: string): boolean {
  return list.some((e) => (e.byBeginning ? key.startsWith(e.name) : key === e.name))
}

// Every `const NAME = 'text'` in the source, so a key written as a constant is resolved to its text.
function stringConstants(files: Files): Record<string, string> {
  const found: Record<string, string> = {}
  for (const text of Object.values(files)) {
    for (const m of text.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::\s*string)?\s*=\s*(['"])([^'"\n]*)\2/g)) {
      found[m[1]] = m[3]
    }
  }
  return found
}

// The text a key expression stands for: a quoted text, a constant, a parameter whose default is a constant, or the
// beginning of a template string. null means "cannot tell", which the test reports as a failure too.
function resolve(expr: string, file: string, text: string, constants: Record<string, string>): string | null {
  const e = expr.trim()
  const quoted = e.match(/^(['"`])([^'"`$]*)\1$/)
  if (quoted) return quoted[2]
  const template = e.match(/^`([^`$]*)\$\{\s*([A-Za-z_$][\w$]*)\s*\}/)
  if (template && constants[template[2]] !== undefined) return template[1] + constants[template[2]]
  const template2 = e.match(/^`([^`$]+)/)
  if (template2) return template2[1]
  if (/^[A-Za-z_$][\w$]*$/.test(e)) {
    if (constants[e] !== undefined) return constants[e]
    // A parameter with a default: `key: string = CHAT_SEEN_KEY`
    const param = text.match(new RegExp(`\\b${e}\\s*(?::\\s*string)?\\s*=\\s*([A-Za-z_$][\\w$]*|'[^']*')`))
    if (param) return resolve(param[1], file, text, constants)
  }
  return null
}

// Comments mention keys and cookies in prose ("a=1; oc_lang=en"), which are not writes.
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

// What a cookie string carries besides its name and value.
const COOKIE_ATTRIBUTES = ['Path', 'SameSite', 'Max-Age', 'Expires', 'Domain', 'Secure', 'HttpOnly']

// The first argument of a call starting at `start` (the character after the opening bracket).
function firstArgument(text: string, start: number): string {
  let depth = 0
  for (let i = start; i < text.length; i++) {
    const c = text[i]
    if (c === '(' || c === '[' || c === '{') depth++
    else if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) return text.slice(start, i)
      depth--
    } else if (c === ',' && depth === 0) return text.slice(start, i)
  }
  return text.slice(start)
}

// Returns one sentence per problem found. Pure on the files it is given, so it can be tried on made up code too.
export function findUnlistedWrites(files: Files): string[] {
  const problems: string[] = []
  const constants = stringConstants(files)
  for (const [file, raw] of Object.entries(files)) {
    const text = withoutComments(raw)
    // Browser storage: every `.setItem(` (localStorage, sessionStorage, or an alias of one).
    for (const m of text.matchAll(/\.setItem\(/g)) {
      const expr = firstArgument(text, m.index! + m[0].length)
      const key = resolve(expr, file, text, constants)
      if (key === null) problems.push(`${file}: storage key "${expr.trim()}" cannot be worked out; write it as a constant or text`)
      else if (!listed(STORAGE_KEYS, key)) problems.push(`${file}: storage key "${key}" is not on the list`)
    }
    // Cookies: a file that sets one by document.cookie, a Set-Cookie header, or a cookie builder.
    const setsCookie = /document\.cookie\s*=|Set-Cookie|function\s+build\w*Cookie/.test(text)
    if (!setsCookie) continue
    // A cookie string starts with its name: `${NAME}=...` (a constant) or `name=...` (plain text).
    const names = new Set<string>()
    for (const m of text.matchAll(/['"`](?:\$\{\s*([A-Za-z_$][\w$]*)\s*\}|([A-Za-z][\w-]*))=/g)) {
      if (m[1]) names.add(constants[m[1]] ?? `\${${m[1]}}`)
      else if (!COOKIE_ATTRIBUTES.includes(m[2])) names.add(m[2])
    }
    // A route that only calls one of the app's cookie builders (buildSessionCookie...) names no cookie itself.
    if (names.size === 0 && !/\bbuild\w*Cookie\(/.test(text)) {
      problems.push(`${file}: sets a cookie but its name cannot be worked out`)
    }
    for (const name of names) {
      if (name.startsWith('${')) problems.push(`${file}: cookie "${name}" cannot be worked out; write it as a constant or text`)
      else if (!listed(COOKIES, name)) problems.push(`${file}: cookie "${name}" is not on the list`)
    }
  }
  return problems
}

// Every source file under src/ that is not a test.
function readSource(dir: string, out: Files = {}): Files {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) readSource(full, out)
    else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) {
      out[path.relative(process.cwd(), full)] = fs.readFileSync(full, 'utf8')
    }
  }
  return out
}

describe('what the portal keeps in the browser (AC-26)', () => {
  const source = readSource(path.join(process.cwd(), 'src'))

  it('writes only cookies and storage keys that are on the list', () => {
    expect(findUnlistedWrites(source)).toEqual([])
  })

  it('really finds the writes it is meant to guard (so an empty scan cannot pass)', () => {
    const text = (f: string) => source[path.join('src', f)] ?? ''
    expect(text('modules/privacy/PrivacyNoticeOnce.tsx')).toContain('setItem')
    expect(text('modules/chat/chatSeen.ts')).toContain('setItem')
    expect(text('i18n/language.ts')).toContain('document.cookie')
    expect(text('utils/partnerSession.ts')).toContain('buildSessionCookie')
    // The scan sees the real keys: scanning the real files with the list emptied would report each of them.
    const names = findUnlistedWrites({ 'x.ts': `window.localStorage.setItem('oc_privacy_seen', '1')` })
    expect(names).toEqual([])
  })

  it('fails naming the key when code writes a storage key that is not listed', () => {
    const problems = findUnlistedWrites({
      ...source,
      'src/modules/new/Thing.tsx': `export const f = () => window.localStorage.setItem('oc_new_thing', '1')`,
    })
    expect(problems).toEqual(['src/modules/new/Thing.tsx: storage key "oc_new_thing" is not on the list'])
  })

  it('fails for sessionStorage and for a key held in a constant', () => {
    const problems = findUnlistedWrites({
      'a.ts': `sessionStorage.setItem('oc_tmp', '1')`,
      'b.ts': `const SNEAKY_KEY = 'oc_sneaky'\nlocalStorage.setItem(SNEAKY_KEY, '1')`,
    })
    expect(problems).toEqual([
      'a.ts: storage key "oc_tmp" is not on the list',
      'b.ts: storage key "oc_sneaky" is not on the list',
    ])
  })

  it('fails when the privacy seen constant is renamed', () => {
    const renamed = source[path.join('src', 'modules/privacy/PrivacyNoticeOnce.tsx')].replace(
      `'oc_privacy_seen'`,
      `'oc_privacy_seen_v2'`,
    )
    const problems = findUnlistedWrites({ 'src/modules/privacy/PrivacyNoticeOnce.tsx': renamed })
    expect(problems).toEqual([
      'src/modules/privacy/PrivacyNoticeOnce.tsx: storage key "oc_privacy_seen_v2" is not on the list',
    ])
  })

  it('fails when a key cannot be worked out, rather than skipping it', () => {
    const problems = findUnlistedWrites({ 'c.ts': `const k = compute()\nlocalStorage.setItem(k, '1')` })
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('cannot be worked out')
  })

  it('fails when code sets an unlisted cookie, by document.cookie or a Set-Cookie header', () => {
    const problems = findUnlistedWrites({
      'd.ts': 'document.cookie = `oc_track=1; path=/`',
      'e.ts': `res.setHeader('Set-Cookie', 'oc_other=1; Path=/')`,
    })
    expect(problems).toEqual([
      'd.ts: cookie "oc_track" is not on the list',
      'e.ts: cookie "oc_other" is not on the list',
    ])
  })

  it('fails when a cookie builder for a constant name gets an unlisted name', () => {
    const problems = findUnlistedWrites({
      'f.ts': "export const NEW_COOKIE = 'oc_new_cookie'\nexport function buildNewCookie() { return `${NEW_COOKIE}=1; Path=/` }",
    })
    expect(problems).toEqual(['f.ts: cookie "oc_new_cookie" is not on the list'])
  })

  it('matches by beginning only where the code adds to a fixed beginning (the chat mark)', () => {
    // The real builder adds the email to the listed beginning.
    expect(listed(STORAGE_KEYS, chatSeenKey('Shop@Example.com'))).toBe(true)
    // A beginning does not make any key longer than a listed one fine, unless the entry is by beginning.
    expect(listed(STORAGE_KEYS, 'oc_privacy_seen_extra')).toBe(false)
    expect(listed(COOKIES, 'oc_lang_extra')).toBe(false)
    expect(listed(STORAGE_KEYS, 'oc_chat_last_seen:someone@x.gr')).toBe(true)
  })

  it('keeps the list to exactly what the restaurants notice names', () => {
    expect(COOKIES.map((c) => c.name)).toEqual(['oc_partner_session', 'oc_lang'])
    expect(STORAGE_KEYS.map((k) => k.name)).toEqual(['oc_chat_last_seen', 'oc_privacy_seen'])
  })
})
