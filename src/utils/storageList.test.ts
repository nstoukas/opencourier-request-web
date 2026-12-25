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

// The two lists a scan checks against. The real scan uses the lists above; a test may hand in others.
type Lists = { cookies: Entry[]; storage: Entry[] }
const REAL_LISTS: Lists = { cookies: COOKIES, storage: STORAGE_KEYS }

function listed(list: Entry[], key: string): boolean {
  return list.some((e) => (e.byBeginning ? key.startsWith(e.name) : key === e.name))
}

// Every `const NAME = 'text'` in one file, so a key written as a constant is resolved to its text.
function constantsIn(text: string): Record<string, string> {
  const found: Record<string, string> = {}
  for (const m of text.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::\s*string)?\s*=\s*(['"])([^'"\n]*)\2/g)) {
    found[m[1]] = m[3]
  }
  return found
}

// The constants a file can use: the ones it holds itself first (a file's own `KEY` is not another file's `KEY`), then
// any imported one, which is used only when its name stands for the same text everywhere in the app. A name that
// stands for different texts in different files is left out, so the scan reports the key as "cannot be worked out"
// rather than guessing which file's text was meant.
function constantsFor(file: string, own: Record<string, Record<string, string>>): Record<string, string> {
  const seen: Record<string, Set<string>> = {}
  for (const [other, found] of Object.entries(own)) {
    if (other === file) continue
    for (const [name, value] of Object.entries(found)) (seen[name] ??= new Set()).add(value)
  }
  const merged: Record<string, string> = {}
  for (const [name, values] of Object.entries(seen)) if (values.size === 1) merged[name] = [...values][0]
  return { ...merged, ...own[file] }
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

// The keys written with no setItem: `localStorage['k'] = v`, `sessionStorage[KEY] = v`, `window.localStorage.k = v`.
// Each comes back as the expression that names it. A comparison (`==`, `===`) and a read are not writes.
function assignedKeys(text: string): string[] {
  const found: string[] = []
  // `=` alone, or one that also reads (`+=`, `||=`, `&&=`, `??=`), at the very start of what follows the key.
  const assigns = /^\s*(?:\+|\|\||&&|\?\?)?=(?!=)/
  for (const m of text.matchAll(/\b(?:localStorage|sessionStorage)\s*(?:\[|\.\s*([A-Za-z_$][\w$]*))/g)) {
    const end = m.index! + m[0].length
    if (m[1]) {
      if (assigns.test(text.slice(end))) found.push(`'${m[1]}'`)
      continue
    }
    const expr = firstArgument(text, end)
    if (assigns.test(text.slice(end + expr.length + 1))) found.push(expr)
  }
  return found
}

// Returns one sentence per problem found. Pure on the files it is given, so it can be tried on made up code too.
export function findUnlistedWrites(files: Files, lists: Lists = REAL_LISTS): string[] {
  const problems: string[] = []
  const cleaned: Files = {}
  const own: Record<string, Record<string, string>> = {}
  for (const [file, raw] of Object.entries(files)) {
    cleaned[file] = withoutComments(raw)
    own[file] = constantsIn(cleaned[file])
  }
  for (const [file, text] of Object.entries(cleaned)) {
    const constants = constantsFor(file, own)
    // Browser storage: every `.setItem(` (localStorage, sessionStorage, or an alias of one), and every assignment to
    // a key of either by its name (row 408).
    const keys = Array.from(text.matchAll(/\.setItem\(/g)).map((m) => firstArgument(text, m.index! + m[0].length))
    for (const expr of [...keys, ...assignedKeys(text)]) {
      const key = resolve(expr, file, text, constants)
      if (key === null) problems.push(`${file}: storage key "${expr.trim()}" cannot be worked out; write it as a constant or text`)
      else if (!listed(lists.storage, key)) problems.push(`${file}: storage key "${key}" is not on the list`)
    }
    // Cookies: a file that sets one by document.cookie, a Set-Cookie header, or a cookie builder.
    // A header's name means the same in any letter case.
    const setsCookie = /document\.cookie\s*=|function\s+build\w*Cookie/.test(text) || /set-cookie/i.test(text)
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
      else if (!listed(lists.cookies, name)) problems.push(`${file}: cookie "${name}" is not on the list`)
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
    // With the lists emptied, the scan of the real source must report each real cookie and key by name. If it saw
    // nothing (a broken pattern, a wrong folder), this would be empty and the test would fail.
    const problems = findUnlistedWrites(source, { cookies: [], storage: [] }).join('\n')
    expect(problems).toContain('cookie "oc_partner_session"')
    expect(problems).toContain('cookie "oc_lang"')
    expect(problems).toContain('storage key "oc_privacy_seen"')
    expect(problems).toMatch(/storage key "oc_chat_last_seen[^"]*"/)
  })

  it('uses the constant held in the writing file, not one of the same name in another file', () => {
    const tracking = { 'a.ts': `const KEY = 'oc_privacy_seen'\nexport const x = KEY`, 'b.ts': `const KEY = 'oc_tracking_id'\nlocalStorage.setItem(KEY, '1')` }
    expect(findUnlistedWrites(tracking)).toEqual(['b.ts: storage key "oc_tracking_id" is not on the list'])
    // The same, with the files the other way round (so "last file wins" and "first file wins" both fail).
    const swapped = { 'b.ts': tracking['b.ts'], 'a.ts': tracking['a.ts'] }
    expect(findUnlistedWrites(swapped)).toEqual(['b.ts: storage key "oc_tracking_id" is not on the list'])
  })

  it('uses an imported constant when its name means the same text everywhere', () => {
    const problems = findUnlistedWrites({
      'keys.ts': `export const SEEN_KEY = 'oc_unlisted_key'`,
      'use.ts': `import { SEEN_KEY } from './keys'\nlocalStorage.setItem(SEEN_KEY, '1')`,
    })
    expect(problems).toEqual(['use.ts: storage key "oc_unlisted_key" is not on the list'])
  })

  it('fails as "cannot be worked out" for an imported constant whose name means different texts in different files', () => {
    const problems = findUnlistedWrites({
      'one.ts': `export const KEY = 'oc_privacy_seen'`,
      'two.ts': `export const KEY = 'oc_other'`,
      'use.ts': `import { KEY } from './one'\nlocalStorage.setItem(KEY, '1')`,
    })
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('use.ts: storage key "KEY" cannot be worked out')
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

  // Row 408: the browser stores these exactly as setItem does.
  it.each([
    ['a quoted key', `localStorage['oc_sneaky'] = '1'`],
    ['a double quoted key, with no spaces', `localStorage["oc_sneaky"]='1'`],
    ['sessionStorage and a constant', `const KEY = 'oc_sneaky'\nsessionStorage[KEY] = '1'`],
    ['a name after a dot', `window.localStorage.oc_sneaky = '1'`],
    ['sessionStorage and a name after a dot', `sessionStorage.oc_sneaky = '1'`],
    ['the value on the next line', `window.localStorage[\n  'oc_sneaky'\n] =\n  '1'`],
    ['one that adds to what is there', `localStorage.oc_sneaky += '1'`],
    ['one that writes only when empty', `localStorage['oc_sneaky'] ??= '1'`],
  ])('fails for a key written without setItem: %s', (_label, code) => {
    expect(findUnlistedWrites({ 'g.ts': code })).toEqual(['g.ts: storage key "oc_sneaky" is not on the list'])
  })

  it('fails when the key of such a write cannot be worked out', () => {
    const problems = findUnlistedWrites({ 'g.ts': `const k = compute()\nlocalStorage[k] = '1'` })
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('g.ts: storage key "k" cannot be worked out')
  })

  it.each([
    ['a listed key', `localStorage['oc_privacy_seen'] = '1'\nwindow.localStorage.oc_privacy_seen = '1'`],
    ['a key that starts as a listed one does', 'localStorage[`oc_chat_last_seen:${email}`] = at'],
    ['a read', `const a = localStorage['oc_sneaky']\nconst b = window.localStorage.oc_sneaky\nconst c = localStorage.getItem('oc_sneaky')`],
    ['a comparison', `if (localStorage['oc_sneaky'] == '1' || localStorage.oc_sneaky === '1' || sessionStorage['oc_sneaky'] !== '1') go()`],
    ['a read that names a key of something else', `seen[localStorage['oc_sneaky']] = true\nseen[localStorage.oc_sneaky] = true`],
    ['another object', `cache['oc_sneaky'] = '1'\nmyLocalStorage.oc_sneaky = '1'\nstate.oc_sneaky = '1'`],
    ['a comment', `// localStorage['oc_sneaky'] = '1'\n/* window.localStorage.oc_sneaky = '1' */`],
  ])('does not report %s', (_label, code) => {
    expect(findUnlistedWrites({ 'h.ts': code })).toEqual([])
  })

  it.each(['Set-Cookie', 'set-cookie', 'SET-COOKIE', 'Set-cookie'])('a %s header is seen in any letter case', (header) => {
    const setting = (name: string) => ({ 'i.ts': `res.setHeader('${header}', '${name}=1; Path=/; HttpOnly')` })
    expect(findUnlistedWrites(setting('oc_other'))).toEqual(['i.ts: cookie "oc_other" is not on the list'])
    expect(findUnlistedWrites(setting('oc_lang'))).toEqual([])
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

  it('keeps the list to the cookies and keys the code is expected to write', () => {
    expect(COOKIES.map((c) => c.name)).toEqual(['oc_partner_session', 'oc_lang'])
    expect(STORAGE_KEYS.map((k) => k.name)).toEqual(['oc_chat_last_seen', 'oc_privacy_seen'])
  })

  // The restaurants' first notice is written in the backend (slice 4), beside this app. When that folder is absent
  // these two are skipped with a warning; set REQUIRE_BACKEND=1 to make an absent folder a failure.
  const backendDir = process.env.OPENCOURIER_BACKEND_DIR || path.resolve(__dirname, '../../../opencourier-backend')
  const draftsFile = path.join(backendDir, 'src/domains/privacy/first-notice-drafts.ts')
  const draftsPresent = fs.existsSync(draftsFile)
  if (!draftsPresent && process.env.REQUIRE_BACKEND !== '1') {
    // eslint-disable-next-line no-console
    console.warn(`${draftsFile} is absent: the comparison of the list with the restaurants notice is skipped.`)
  }
  const withDrafts = draftsPresent || process.env.REQUIRE_BACKEND === '1' ? it : it.skip

  // The text of one of the draft constants (`const RESTAURANT_EL = \`...\``) in the backend's file.
  function restaurantDraft(language: 'EL' | 'EN'): string {
    const source = fs.readFileSync(draftsFile, 'utf8')
    const match = source.match(new RegExp(`const RESTAURANT_${language} = \`([\\s\\S]*?)\`\\n`))
    if (!match) throw new Error(`RESTAURANT_${language} not found in ${draftsFile}`)
    return match[1]
  }

  withDrafts.each(['EL', 'EN'] as const)('the restaurants notice (%s) names every listed cookie and key', (language) => {
    const notice = restaurantDraft(language)
    // Sanity: it really is the restaurants' notice, and not empty or the wrong text.
    expect(notice.length).toBeGreaterThan(500)
    for (const entry of [...COOKIES, ...STORAGE_KEYS]) {
      expect(notice).toContain(`**${entry.name}**`)
    }
  })

  withDrafts.each(['EL', 'EN'] as const)('the restaurants notice (%s) names no cookie or key that is not on the list', (language) => {
    const notice = restaurantDraft(language)
    // A line of the form `- **oc_name** (cookie | browser storage): ...`.
    const named = Array.from(notice.matchAll(/^- \*\*(oc_[\w-]+)\*\*/gm)).map((m) => m[1])
    expect(named.length).toBeGreaterThan(0)
    expect([...named].sort()).toEqual([...COOKIES, ...STORAGE_KEYS].map((e) => e.name).sort())
  })
})
