// Row 263 (request-web half): a dispatch stop can carry the admin's own short words (`reasonText`), and
// the restaurant reads them after the stop sentence, in English and in Greek. The backend sends them inside
// the sentence's values (`messageParams` on the banner, `params` on a refusal) and ends its English
// `message` with them. Review ruling: joined with a colon, the sentence's closing full stop dropped:
// "... (other reasons): road closed".
import fs from 'fs'
import path from 'path'
import { createI18n } from './createI18n'
import { codedSentenceText, serverMessage, type ServerError } from './serverText'

const i18nEn = createI18n('en')
const i18nEl = createI18n('el')

const WORDS = 'Road closed at the port'

// The five restaurant stop sentences the backend sends by code (`server.notice`), with values that need no
// time travel: a far future day, so each `when`/`day` value reads the same whenever the test runs.
const RESTAURANT_NOTICES: Array<{ code: string; params: Record<string, string> }> = [
  { code: 'DISPATCH_STOPPED_RESTAURANT', params: { reason: 'OTHER', until: '2030-01-15T19:30:00.000Z' } },
  { code: 'DISPATCH_STOPPED_RESTAURANT_OPEN', params: { reason: 'OTHER' } },
  {
    code: 'DISPATCH_STOPS_RESTAURANT',
    params: { reason: 'STORM', startsAt: '2030-01-15T16:00:00.000Z', endsAt: '2030-01-16T08:00:00.000Z' },
  },
  {
    code: 'DISPATCH_STOPS_RESTAURANT_SAME_DAY',
    params: { reason: 'HEAT', startsAt: '2030-01-15T10:00:00.000Z', endsAt: '2030-01-15T14:00:00.000Z' },
  },
  { code: 'DISPATCH_STOPS_RESTAURANT_OPEN', params: { reason: 'OTHER', startsAt: '2030-01-15T10:00:00.000Z' } },
]

describe('A dispatch stop shows its written reason after its sentence (row 263)', () => {
  describe('the order page banner sentence (codedSentenceText, server.notice)', () => {
    it('shows the words after the open stop sentence in English, joined with a colon (ruling)', () => {
      const text = codedSentenceText(
        i18nEn,
        'notice',
        'DISPATCH_STOPPED_RESTAURANT_OPEN',
        { reason: 'OTHER', reasonText: WORDS },
        `Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`,
      )
      expect(text).toBe(`Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`)
    })

    it('shows the words after the open stop sentence in Greek, untranslated, joined with a colon (ruling)', () => {
      const text = codedSentenceText(
        i18nEl,
        'notice',
        'DISPATCH_STOPPED_RESTAURANT_OPEN',
        { reason: 'OTHER', reasonText: WORDS },
        `Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`,
      )
      expect(text).toBe(`Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (άλλοι λόγοι): ${WORDS}`)
    })

    it('keeps Greek words written by the admin exactly as written in both languages', () => {
      const greekWords = 'Κλειστός δρόμος στο λιμάνι'
      const params = { reason: 'OTHER', reasonText: greekWords }
      expect(codedSentenceText(i18nEn, 'notice', 'DISPATCH_STOPPED_RESTAURANT_OPEN', params, 'x')).toBe(
        `Delivery is stopped until dispatch restarts (other reasons): ${greekWords}`,
      )
      expect(codedSentenceText(i18nEl, 'notice', 'DISPATCH_STOPPED_RESTAURANT_OPEN', params, 'x')).toBe(
        `Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (άλλοι λόγοι): ${greekWords}`,
      )
    })

    it.each(RESTAURANT_NOTICES)(
      'every restaurant stop code ($code) gains the words in English and Greek, its full stop turned into a colon',
      ({ code, params }) => {
        for (const i18n of [i18nEn, i18nEl]) {
          const plain = codedSentenceText(i18n, 'notice', code, params, 'english fallback')
          // The plain sentence is a rendered template ending in a full stop, never the fallback.
          expect(plain).not.toBe('english fallback')
          expect(plain.endsWith(').')).toBe(true)
          const withWords = codedSentenceText(i18n, 'notice', code, { ...params, reasonText: WORDS }, 'english fallback')
          expect(withWords).toBe(`${plain.slice(0, -1)}: ${WORDS}`)
          expect(withWords).not.toContain('.:')
          expect(withWords).not.toContain(`. ${WORDS}`)
        }
      },
    )

    it('trims the words before showing them', () => {
      const text = codedSentenceText(
        i18nEn,
        'notice',
        'DISPATCH_STOPPED_RESTAURANT_OPEN',
        { reason: 'OTHER', reasonText: `   ${WORDS}  ` },
        'x',
      )
      expect(text).toBe(`Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`)
    })

    it.each([
      ['absent', {}],
      ['null', { reasonText: null }],
      ['empty', { reasonText: '' }],
      ['spaces only', { reasonText: '   ' }],
    ])('leaves the sentence exactly as before when the words are %s', (_label, extra) => {
      const params = { reason: 'HEAT', ...extra }
      expect(codedSentenceText(i18nEn, 'notice', 'DISPATCH_STOPPED_RESTAURANT_OPEN', params, 'x')).toBe(
        'Delivery is stopped until dispatch restarts (heat).',
      )
      expect(codedSentenceText(i18nEl, 'notice', 'DISPATCH_STOPPED_RESTAURANT_OPEN', params, 'x')).toBe(
        'Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (καύσωνας).',
      )
    })

    it('shows words that look like a template or a key exactly as written, never filled in or translated', () => {
      const literal = '{{reason}} $t(server.enum.dispatchStopReason.HEAT)'
      const params = { reason: 'STORM', reasonText: literal }
      expect(codedSentenceText(i18nEn, 'notice', 'DISPATCH_STOPPED_RESTAURANT_OPEN', params, 'x')).toBe(
        `Delivery is stopped until dispatch restarts (storm): ${literal}`,
      )
      expect(codedSentenceText(i18nEl, 'notice', 'DISPATCH_STOPPED_RESTAURANT_OPEN', params, 'x')).toBe(
        `Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (καταιγίδα): ${literal}`,
      )
    })

    it("shows the server's English once, words included, when the code is unknown (never adds them twice)", () => {
      const english = `Delivery is stopped for a reason a newer backend names (other reasons): ${WORDS}`
      for (const i18n of [i18nEn, i18nEl]) {
        expect(
          codedSentenceText(i18n, 'notice', 'DISPATCH_STOPPED_SOMETHING_NEW', { reason: 'OTHER', reasonText: WORDS }, english),
        ).toBe(english)
        expect(codedSentenceText(i18n, 'notice', null, { reason: 'OTHER', reasonText: WORDS }, english)).toBe(english)
      }
    })
  })

  describe('a refusal during a stop (serverMessage, server.error)', () => {
    const refusal = (params: Record<string, unknown>): ServerError => ({
      statusCode: 503,
      code: 'DISPATCH_STOPPED_RESTAURANT_OPEN',
      message: `Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`,
      params: params as ServerError['params'],
    })

    it('shows the words after the refusal in English and in Greek, joined with a colon', () => {
      const error = refusal({ reason: 'OTHER', reasonText: WORDS })
      expect(serverMessage(error, i18nEn)).toBe(`Delivery is stopped until dispatch restarts (other reasons): ${WORDS}`)
      expect(serverMessage(error, i18nEl)).toBe(
        `Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (άλλοι λόγοι): ${WORDS}`,
      )
    })

    it('shows the words after a timed refusal too, in both languages', () => {
      const until = '2030-01-15T19:30:00.000Z'
      const plain: ServerError = { statusCode: 503, code: 'DISPATCH_STOPPED_RESTAURANT', message: 'x', params: { reason: 'HEAT', until } }
      const withWords: ServerError = { ...plain, params: { reason: 'HEAT', until, reasonText: WORDS } }
      for (const i18n of [i18nEn, i18nEl]) {
        const before = serverMessage(plain, i18n)!
        expect(before.endsWith(').')).toBe(true)
        expect(serverMessage(withWords, i18n)).toBe(`${before.slice(0, -1)}: ${WORDS}`)
      }
    })

    it('leaves a refusal without words exactly as before', () => {
      const error = refusal({ reason: 'OTHER' })
      expect(serverMessage(error, i18nEn)).toBe('Delivery is stopped until dispatch restarts (other reasons).')
      expect(serverMessage(error, i18nEl)).toBe('Οι διανομές έχουν σταματήσει μέχρι να ξαναρχίσουν (άλλοι λόγοι).')
    })
  })
})

// The admin only refusal this row adds, copied word for word from the backend's en.ts and el.ts. Reads the
// backend from OPENCOURIER_BACKEND_DIR (else the sibling folder) and skips with a warning when it is absent,
// as translationsParity.test.ts does; REQUIRE_BACKEND=1 turns the absence into a failure.
describe('DISPATCH_STOP_REASON_TEXT_LENGTH is the backend sentence word for word (row 263)', () => {
  const backendDir =
    process.env.OPENCOURIER_BACKEND_DIR || path.resolve(__dirname, '../../../opencourier-backend')
  const backendSentence = (file: 'en.ts' | 'el.ts'): string | null => {
    const filePath = path.join(backendDir, 'src/localization', file)
    if (!fs.existsSync(filePath)) return null
    const match = fs.readFileSync(filePath, 'utf-8').match(/DISPATCH_STOP_REASON_TEXT_LENGTH:\s*'([^']*)'/)
    return match ? match[1] : ''
  }

  it.each([
    ['en.ts', i18nEn],
    ['el.ts', i18nEl],
  ] as const)('the %s sentence matches and is what the portal shows for the code', (file, i18n) => {
    const expected = backendSentence(file)
    if (expected === null) {
      if (process.env.REQUIRE_BACKEND === '1') throw new Error(`Backend file missing in ${backendDir}`)
      console.warn(`Skipping: no backend localization at ${backendDir}`)
      return
    }
    // The backend must have the code at all (an empty match means it was not found).
    expect(expected).not.toBe('')
    const shown = serverMessage(
      { statusCode: 400, code: 'DISPATCH_STOP_REASON_TEXT_LENGTH', message: 'Write the reason in 140 characters or fewer.' },
      i18n,
    )
    expect(shown).toBe(expected)
    expect(i18n.t('server.error.DISPATCH_STOP_REASON_TEXT_LENGTH')).toBe(expected)
  })
})
