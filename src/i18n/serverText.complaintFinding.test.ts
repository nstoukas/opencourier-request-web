// Row 267 (spec 0075, AC-2): the three new decide refusals are copied word for word from the backend,
// in English and Greek, and the old COMPLAINT_OUTCOME_LENGTH copy is gone. The finding codes this app
// words (complaintText.ts) are exactly the backend's EnumComplaintFinding, so a finding the backend can
// send never falls back to "Outcome" unnoticed (review ruling on the silent fallback).
// The backend comparisons read the backend folder (OPENCOURIER_BACKEND_DIR, else the one beside this
// repo) and skip with a warning when it is absent, unless REQUIRE_BACKEND=1.
import fs from 'fs'
import path from 'path'
import { createI18n } from './createI18n'
import { serverEl } from './resources/serverEl'
import { serverEn } from './resources/serverEn'
import { serverMessage, type ServerError } from './serverText'
import { COMPLAINT_TEXT } from '../modules/complaints/complaintText'

const SENTENCES = {
  COMPLAINT_FINDING: { en: 'Choose a finding.', el: 'Επιλέξτε εύρημα.' },
  COMPLAINT_UPHELD_NOTE: {
    en: 'An upheld complaint needs a note saying why.',
    el: 'Μια βάσιμη καταγγελία χρειάζεται σημείωμα με την αιτία.',
  },
  COMPLAINT_NOTE_LENGTH: {
    en: 'Write the note in 1 to 1000 characters.',
    el: 'Γράψτε το σημείωμα σε 1 έως 1000 χαρακτήρες.',
  },
} as const
const CODES = Object.keys(SENTENCES) as Array<keyof typeof SENTENCES>

const backendDir =
  process.env.OPENCOURIER_BACKEND_DIR || path.resolve(__dirname, '../../../opencourier-backend')
const backendPresent = fs.existsSync(backendDir)
if (!backendPresent && process.env.REQUIRE_BACKEND !== '1') {
  // eslint-disable-next-line no-console
  console.warn(`Backend folder ${backendDir} is absent: the row 267 backend comparisons are skipped.`)
}
const withBackend = backendPresent || process.env.REQUIRE_BACKEND === '1' ? it : it.skip

// The text of `CODE: '...'` in a backend localization file (single quoted, as the backend writes them).
function backendSentence(file: string, code: string): string | undefined {
  const source = fs.readFileSync(path.join(backendDir, file), 'utf-8')
  const match = source.match(new RegExp(`\\b${code}:\\s*'((?:[^'\\\\]|\\\\.)*)'`))
  return match ? match[1].replace(/\\'/g, "'") : undefined
}

// Strings and getters are typed per key, so read the copies through a plain record.
const enErrors = serverEn.server.error as unknown as Record<string, string | undefined>
const elErrors = serverEl.server.error as unknown as Record<string, string | undefined>

describe('Row 267: the decide refusals copied from the backend (spec 0075, AC-2)', () => {
  it.each(CODES)('%s is copied in English and Greek as the spec words it', (code) => {
    expect(enErrors[code]).toBe(SENTENCES[code].en)
    expect(elErrors[code]).toBe(SENTENCES[code].el)
  })

  withBackend('each new code matches the backend word for word, both languages', () => {
    for (const code of CODES) {
      expect({ code, en: enErrors[code] }).toEqual({ code, en: backendSentence('src/localization/en.ts', code) })
      expect({ code, el: elErrors[code] }).toEqual({ code, el: backendSentence('src/localization/el.ts', code) })
    }
  })

  it('COMPLAINT_OUTCOME_LENGTH, whose word "outcome" is now wrong, is gone from both copies', () => {
    expect(enErrors.COMPLAINT_OUTCOME_LENGTH).toBeUndefined()
    expect(elErrors.COMPLAINT_OUTCOME_LENGTH).toBeUndefined()
  })

  withBackend('the backend no longer has COMPLAINT_OUTCOME_LENGTH either', () => {
    expect(backendSentence('src/localization/en.ts', 'COMPLAINT_OUTCOME_LENGTH')).toBeUndefined()
    expect(backendSentence('src/localization/el.ts', 'COMPLAINT_OUTCOME_LENGTH')).toBeUndefined()
  })

  it.each(CODES)('serverMessage words a %s refusal in the reader language', (code) => {
    const error: ServerError = { statusCode: 400, code, message: SENTENCES[code].en }
    expect(serverMessage(error, createI18n('en'))).toBe(SENTENCES[code].en)
    expect(serverMessage(error, createI18n('el'))).toBe(SENTENCES[code].el)
  })
})

describe('Row 267: the finding codes this app words are the backend enum (spec 0075, AC-7)', () => {
  withBackend('COMPLAINT_TEXT.finding names exactly the values of EnumComplaintFinding', () => {
    const schema = fs.readFileSync(path.join(backendDir, 'prisma/schema.prisma'), 'utf-8')
    const block = schema.match(/enum EnumComplaintFinding\s*\{([^}]*)\}/)
    expect(block).not.toBeNull()
    const backendValues = (block?.[1] ?? '')
      .split('\n')
      .map((line) => line.replace(/\/\/.*$/, '').trim())
      .filter(Boolean)
      .sort()
    expect(backendValues.length).toBeGreaterThan(0)
    expect(Object.keys(COMPLAINT_TEXT.finding).sort()).toEqual(backendValues)
  })
})
