import { createI18n } from '../../../i18n/createI18n'
import {
  euroAmountToCents,
  orderTotalProblem,
  parseEuroAmount,
  readyAtFromMinutes,
  riderNoteText,
  composeAdminNote,
  adminNoteRoom,
  restaurantNoteOf,
  noteChangedSinceSent,
  isPinConfirmed,
  isQuoteExpired,
  isQuoteFailure,
  ORDER_TOTAL_MAX,
  FLOOR_MAX,
  DOORBELL_MAX,
  RIDER_NOTE_MAX,
  DELIVERY_NOTE_COLUMN_MAX,
  COUNTER_FROM_SHARE,
  READY_IN_MINUTES,
  readyInOptions,
  isReadyInMinutes,
  PIN_MAP_ZOOM,
  VOLOS_CENTRE,
  ConfirmedPin,
  isDialablePhone,
} from './orderForm'

describe('orderForm pure utilities (spec 0006 & 0016)', () => {
  const t = createI18n('en').t

  describe('orderTotalProblem and parseEuroAmount (AC-4)', () => {
    it('accepts valid amounts including 0, integers, decimal comma and dot, and trims whitespace', () => {
      expect(orderTotalProblem('0')).toBeNull()
      expect(parseEuroAmount('0')).toBe(0)

      expect(orderTotalProblem('0,00')).toBeNull()
      expect(parseEuroAmount('0,00')).toBe(0)

      expect(orderTotalProblem('0.0')).toBeNull()
      expect(parseEuroAmount('0.0')).toBe(0)

      expect(orderTotalProblem('12,50')).toBeNull()
      expect(parseEuroAmount('12,50')).toBe(12.5)

      expect(orderTotalProblem('12.50')).toBeNull()
      expect(parseEuroAmount('12.50')).toBe(12.5)

      expect(orderTotalProblem(' 12,50 ')).toBeNull()
      expect(parseEuroAmount(' 12,50 ')).toBe(12.5)

      expect(orderTotalProblem('12.5')).toBeNull()
      expect(parseEuroAmount('12.5')).toBe(12.5)

      expect(orderTotalProblem('1000')).toBeNull()
      expect(parseEuroAmount('1000')).toBe(1000)

      expect(orderTotalProblem('1000,00')).toBeNull()
      expect(parseEuroAmount('1000,00')).toBe(1000)
    })

    it('refuses empty string or only whitespace with exact message', () => {
      const problem = orderTotalProblem('')
      expect(problem).toBe('form.totalMissing')
      expect(t(problem!)).toBe('Enter the order total (0 if it is free)')
      expect(parseEuroAmount('')).toBeNull()

      const wsProblem = orderTotalProblem('   ')
      expect(wsProblem).toBe('form.totalMissing')
      expect(t(wsProblem!)).toBe('Enter the order total (0 if it is free)')
      expect(parseEuroAmount('   ')).toBeNull()
    })

    it('refuses invalid formats (.5, 12., 1.000, €12, -3, etc.) with exact message', () => {
      const invalidInputs = ['.5', '12.', '1.000', '1.000,50', '€12', '-3', 'abc', '12,505']
      for (const input of invalidInputs) {
        const problem = orderTotalProblem(input)
        expect(problem).toBe('form.totalNotAmount')
        expect(t(problem!)).toBe('Use an amount like 12,50')
        expect(parseEuroAmount(input)).toBeNull()
      }
    })

    it('refuses amounts over 1000 with exact message', () => {
      for (const input of ['1000,01', '1001', '2500,50']) {
        const problem = orderTotalProblem(input)
        expect(problem).toBe('form.totalTooHigh')
        expect(t(problem!)).toBe('That is over 1000 €, check the amount')
        expect(parseEuroAmount(input)).toBeNull()
      }
    })

    it('AC-4: euroAmountToCents converts euro amounts to whole cents with rounding and handles refused text', () => {
      expect(euroAmountToCents('12,50')).toBe(1250)
      expect(euroAmountToCents('12.50')).toBe(1250)
      expect(euroAmountToCents('0')).toBe(0)
      expect(euroAmountToCents('1000')).toBe(100000)

      expect(euroAmountToCents('0,29')).toBe(29)
      expect(euroAmountToCents('1,15')).toBe(115)

      expect(euroAmountToCents('')).toBeNull()
      expect(euroAmountToCents('   ')).toBeNull()
      expect(euroAmountToCents('abc')).toBeNull()
      expect(euroAmountToCents('.5')).toBeNull()
      expect(euroAmountToCents('12.')).toBeNull()
      expect(euroAmountToCents('€12')).toBeNull()
      expect(euroAmountToCents('1000,01')).toBeNull()
    })
  })

  describe('riderNoteText (spec 0016, AC-2)', () => {
    it('trims note and cuts at 255 characters', () => {
      expect(riderNoteText('  Ring twice  ')).toBe('Ring twice')
      expect(riderNoteText(undefined)).toBe('')
      expect(riderNoteText('')).toBe('')
      expect(riderNoteText('   ')).toBe('')

      const longNote = 'a'.repeat(300)
      const result = riderNoteText(longNote)
      expect(result).toHaveLength(255)
      expect(result).toBe('a'.repeat(255))
    })

    it('never splits an emoji when cutting (cuts by character code points)', () => {
      // 🛵 is a surrogate pair (2 UTF-16 code units, 1 character code point)
      const prefix = 'a'.repeat(254)
      const text = prefix + '🛵'
      const result = riderNoteText(text)
      expect(result).toBe(prefix + '🛵')
      expect(Array.from(result)).toHaveLength(255)

      const textOver = prefix + '🛵🎉'
      const cut = riderNoteText(textOver)
      expect(cut).toBe(prefix + '🛵')
      expect(Array.from(cut)).toHaveLength(255)
    })
  })

  describe('composeAdminNote (spec 0016, AC-2)', () => {
    it('composes both floor and doorbell on first line, then note', () => {
      const result = composeAdminNote('3', 'Papadopoulou', 'Ring twice')
      expect(result).toBe('Floor: 3 · Doorbell: Papadopoulou\nRing twice')
    })

    it('composes floor only when doorbell is empty or undefined', () => {
      expect(composeAdminNote('3', '', 'Ring twice')).toBe('Floor: 3\nRing twice')
      expect(composeAdminNote('3', undefined, 'Ring twice')).toBe('Floor: 3\nRing twice')
      expect(composeAdminNote('3', '   ', 'Ring twice')).toBe('Floor: 3\nRing twice')
    })

    it('composes doorbell only when floor is empty or undefined', () => {
      expect(composeAdminNote('', 'Papadopoulou', 'Ring twice')).toBe('Doorbell: Papadopoulou\nRing twice')
      expect(composeAdminNote(undefined, 'Papadopoulou', 'Ring twice')).toBe('Doorbell: Papadopoulou\nRing twice')
      expect(composeAdminNote('   ', 'Papadopoulou', 'Ring twice')).toBe('Doorbell: Papadopoulou\nRing twice')
    })

    it('returns only the note when both floor and doorbell are empty or undefined', () => {
      expect(composeAdminNote('', '', 'Ring twice')).toBe('Ring twice')
      expect(composeAdminNote(undefined, undefined, 'Ring twice')).toBe('Ring twice')
      expect(composeAdminNote('   ', '   ', 'Ring twice')).toBe('Ring twice')
    })

    it('returns only the floor line when note is empty or undefined', () => {
      expect(composeAdminNote('3', 'Papadopoulou', '')).toBe('Floor: 3 · Doorbell: Papadopoulou')
      expect(composeAdminNote('3', 'Papadopoulou', undefined)).toBe('Floor: 3 · Doorbell: Papadopoulou')
      expect(composeAdminNote('3', 'Papadopoulou', '   ')).toBe('Floor: 3 · Doorbell: Papadopoulou')
    })

    it('returns empty string when floor, doorbell, and note are all empty or undefined', () => {
      expect(composeAdminNote('', '', '')).toBe('')
      expect(composeAdminNote(undefined, undefined, undefined)).toBe('')
      expect(composeAdminNote('   ', '   ', '   ')).toBe('')
    })

    it('cuts a long note so the whole is at most 255 chars, keeping the floor line whole', () => {
      const floor = '3'
      const doorbell = 'Papadopoulou'
      // firstLine: "Floor: 3 · Doorbell: Papadopoulou" = 33 chars.
      // separator '\n' = 1 char. Total prefix = 34 chars.
      // room for note = 255 - 33 - 1 = 221 chars.
      const longNote = 'x'.repeat(300)
      const result = composeAdminNote(floor, doorbell, longNote)
      expect(result.length).toBe(255)
      expect(result.startsWith('Floor: 3 · Doorbell: Papadopoulou\n')).toBe(true)
      expect(result).toBe(`Floor: 3 · Doorbell: Papadopoulou\n${'x'.repeat(221)}`)
    })

    it('handles longest possible first line with note truncation', () => {
      const maxFloor = 'f'.repeat(FLOOR_MAX) // 20 chars
      const maxDoorbell = 'd'.repeat(DOORBELL_MAX) // 60 chars
      // firstLine: "Floor: " (7) + 20 + " · Doorbell: " (13) + 60 = 100 chars.
      // room = 255 - 100 - 1 = 154 chars.
      const note = 'n'.repeat(200)
      const result = composeAdminNote(maxFloor, maxDoorbell, note)
      expect(result.length).toBe(255)
      expect(result.startsWith(`Floor: ${maxFloor} · Doorbell: ${maxDoorbell}\n`)).toBe(true)
      expect(result).toBe(`Floor: ${maxFloor} · Doorbell: ${maxDoorbell}\n${'n'.repeat(154)}`)
    })

    it('never splits an emoji when shortening the note', () => {
      const floor = '1'
      const doorbell = 'D'
      // firstLine = "Floor: 1 · Doorbell: D" (22 chars) + '\n' (1 char) = 23 chars.
      // room = 255 - 22 - 1 = 232 characters.
      const notePrefix = 'a'.repeat(231)
      const noteWithEmoji = notePrefix + '🛵🎉'
      const result = composeAdminNote(floor, doorbell, noteWithEmoji)
      expect(Array.from(result)).toHaveLength(255)
      expect(result.endsWith(notePrefix + '🛵')).toBe(true)
    })
  })

  describe('adminNoteRoom, restaurantNoteOf, and noteChangedSinceSent (row 241)', () => {
    describe('adminNoteRoom', () => {
      it('returns 255 when both floor and doorbell are empty or missing', () => {
        expect(adminNoteRoom(undefined, undefined)).toBe(255)
        expect(adminNoteRoom(null, null)).toBe(255)
        expect(adminNoteRoom('', '   ')).toBe(255)
      })

      it('subtracts the floor/doorbell line and its newline from 255', () => {
        // "Floor: 3 · Doorbell: Papadopoulou" is 33 chars, plus 1 for "\n" => 255 - 34 = 221
        expect(adminNoteRoom('3', 'Papadopoulou')).toBe(221)
        // "Floor: 3" is 8 chars, plus 1 for "\n" => 255 - 9 = 246
        expect(adminNoteRoom('3', '')).toBe(246)
        // "Doorbell: Bell" is 14 chars, plus 1 for "\n" => 255 - 15 = 240
        expect(adminNoteRoom('', 'Bell')).toBe(240)
      })

      it('counts emojis as single characters (code points), matching Postgres VarChar and cutToCharacters', () => {
        // "Doorbell: 🏠" has 11 code points (not 12 UTF-16 code units), plus 1 for "\n" => 255 - 12 = 243
        expect(adminNoteRoom('', '🏠')).toBe(243)
        // composeAdminNote with that room keeps the full note up to 243 chars
        const fullNote = 'a'.repeat(243)
        const composed = composeAdminNote('', '🏠', fullNote)
        expect(Array.from(composed)).toHaveLength(255)
        expect(composed).toBe(`Doorbell: 🏠\n${fullNote}`)
      })
    })

    describe('restaurantNoteOf', () => {
      it('strips the matching Floor/Doorbell first line and returns only the restaurant note', () => {
        expect(restaurantNoteOf('Floor: 3 · Doorbell: Papadopoulou\nRing twice', '3', 'Papadopoulou')).toBe('Ring twice')
        expect(restaurantNoteOf('Floor: 3\nLeave by gate', '3', null)).toBe('Leave by gate')
        expect(restaurantNoteOf('Doorbell: Smith\nCall on arrival', '', 'Smith')).toBe('Call on arrival')
      })

      it('returns empty string when stored note contains only the matching floor/doorbell line', () => {
        expect(restaurantNoteOf('Floor: 3 · Doorbell: Papadopoulou', '3', 'Papadopoulou')).toBe('')
        expect(restaurantNoteOf('Floor: 3', '3', undefined)).toBe('')
      })

      it('keeps stored text whole when the first line does not match this order\'s floor and doorbell', () => {
        // Different floor/doorbell -> never hide text the restaurant or API wrote
        expect(restaurantNoteOf('Floor: 2 · Doorbell: Other\nRing twice', '3', 'Papadopoulou')).toBe(
          'Floor: 2 · Doorbell: Other\nRing twice',
        )
        // Order has no floor/doorbell -> show stored text whole even if it looks like a floor line
        expect(restaurantNoteOf('Floor: 3\nRing twice', '', '')).toBe('Floor: 3\nRing twice')
        // Plain note without prefix
        expect(restaurantNoteOf('Ring twice', '3', 'Papadopoulou')).toBe('Ring twice')
      })

      it('returns empty string when stored note is null or undefined', () => {
        expect(restaurantNoteOf(null, '3', 'Papadopoulou')).toBe('')
        expect(restaurantNoteOf(undefined, '3', 'Papadopoulou')).toBe('')
      })
    })

    describe('noteChangedSinceSent', () => {
      it('returns false when firstNote is empty or missing', () => {
        expect(noteChangedSinceSent('Floor: 3\nEdited', '', '3', null)).toBe(false)
        expect(noteChangedSinceSent('Floor: 3\nEdited', null, '3', null)).toBe(false)
        expect(noteChangedSinceSent('Floor: 3\nEdited', '   ', '3', null)).toBe(false)
      })

      it('returns false when stored note matches what sending composed from firstNote', () => {
        const stored = composeAdminNote('3', 'Papadopoulou', 'Ring twice')
        expect(noteChangedSinceSent(stored, 'Ring twice', '3', 'Papadopoulou')).toBe(false)
      })

      it('returns false when sending truncated a long firstNote to fit behind the floor/doorbell line', () => {
        // 240 chars > room 221, so composeAdminNote cuts it to 221 chars at creation; that is NOT an edit.
        const longFirstNote = 'a'.repeat(240)
        const storedAtCreation = composeAdminNote('3', 'Papadopoulou', longFirstNote)
        expect(restaurantNoteOf(storedAtCreation, '3', 'Papadopoulou')).toHaveLength(221)
        expect(noteChangedSinceSent(storedAtCreation, longFirstNote, '3', 'Papadopoulou')).toBe(false)
      })

      it('returns true when an edit changed the stored note away from the first note', () => {
        const edited = composeAdminNote('3', 'Papadopoulou', 'Do not ring, baby asleep')
        expect(noteChangedSinceSent(edited, 'Ring twice', '3', 'Papadopoulou')).toBe(true)
      })

      it('returns true when an edit cleared the note leaving only the floor/doorbell line', () => {
        const cleared = composeAdminNote('3', 'Papadopoulou', '')
        expect(noteChangedSinceSent(cleared, 'Ring twice', '3', 'Papadopoulou')).toBe(true)
      })
    })
  })

  describe('isPinConfirmed (spec 0016, AC-5)', () => {
    const confirmed: ConfirmedPin = {
      latitude: 39.3622,
      longitude: 22.9425,
      pinKey: 'iasonos 12|volos|38221',
    }

    it('returns true when coordinates and pinKey match exactly', () => {
      expect(isPinConfirmed(confirmed, 39.3622, 22.9425, 'iasonos 12|volos|38221')).toBe(true)
    })

    it('returns false when confirmed is null', () => {
      expect(isPinConfirmed(null, 39.3622, 22.9425, 'iasonos 12|volos|38221')).toBe(false)
    })

    it('returns false when latitude differs', () => {
      expect(isPinConfirmed(confirmed, 39.3623, 22.9425, 'iasonos 12|volos|38221')).toBe(false)
    })

    it('returns false when longitude differs', () => {
      expect(isPinConfirmed(confirmed, 39.3622, 22.9426, 'iasonos 12|volos|38221')).toBe(false)
    })

    it('returns false when pinKey differs', () => {
      expect(isPinConfirmed(confirmed, 39.3622, 22.9425, 'iasonos 14|volos|38221')).toBe(false)
      expect(isPinConfirmed(confirmed, 39.3622, 22.9425, 'iasonos 12|volos|')).toBe(false)
    })
  })

  describe('readyAtFromMinutes (AC-6)', () => {
    it('computes ISO time string from now plus chosen minutes', () => {
      const baseTime = new Date('2026-10-27T10:00:00.000Z')
      expect(readyAtFromMinutes(0, baseTime)).toBe('2026-10-27T10:00:00.000Z')
      expect(readyAtFromMinutes(10, baseTime)).toBe('2026-10-27T10:10:00.000Z')
      expect(readyAtFromMinutes(15, baseTime)).toBe('2026-10-27T10:15:00.000Z')
      expect(readyAtFromMinutes(20, baseTime)).toBe('2026-10-27T10:20:00.000Z')
      expect(readyAtFromMinutes(30, baseTime)).toBe('2026-10-27T10:30:00.000Z')
    })

    it('supports READY_IN_MINUTES options', () => {
      expect(READY_IN_MINUTES).toEqual([0, 10, 15, 20, 30])
    })
  })

  describe('readyInOptions (spec 0023, AC-2)', () => {
    it('no usual time (profile not answered, or an old backend): the fixed options only', () => {
      expect(readyInOptions(undefined)).toEqual([0, 10, 15, 20, 30])
      expect(readyInOptions(null)).toEqual([0, 10, 15, 20, 30])
    })

    it('a usual time not among the fixed ones is added, in order', () => {
      expect(readyInOptions(25)).toEqual([0, 10, 15, 20, 25, 30])
      expect(readyInOptions(5)).toEqual([0, 5, 10, 15, 20, 30])
      expect(readyInOptions(45)).toEqual([0, 10, 15, 20, 30, 45])
      expect(readyInOptions(90)).toEqual([0, 10, 15, 20, 30, 90])
    })

    it('a usual time already among the fixed ones adds no duplicate', () => {
      for (const usual of [0, 10, 15, 20, 30]) {
        expect(readyInOptions(usual)).toEqual([0, 10, 15, 20, 30])
      }
    })

    it('junk usual times are ignored: negative, fractional, NaN, infinite', () => {
      for (const junk of [-5, 12.5, Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(readyInOptions(junk)).toEqual([0, 10, 15, 20, 30])
      }
    })

    it('never changes the fixed READY_IN_MINUTES list itself', () => {
      readyInOptions(25)
      expect(READY_IN_MINUTES).toEqual([0, 10, 15, 20, 30])
    })
  })

  describe('isReadyInMinutes (spec 0023, AC-2)', () => {
    it('accepts every whole number of minutes from 0 to 90', () => {
      for (let minutes = 0; minutes <= 90; minutes += 1) {
        expect(isReadyInMinutes(minutes)).toBe(true)
      }
    })

    it('refuses negatives, above 90, fractions, NaN and infinity', () => {
      for (const value of [-1, 91, 120, 12.5, 0.1, Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(isReadyInMinutes(value)).toBe(false)
      }
    })
  })

  describe('isQuoteExpired and isQuoteFailure (AC-12)', () => {
    it('isQuoteExpired returns false when expiresAt is null or in the future', () => {
      expect(isQuoteExpired({ expiresAt: null }, 1000)).toBe(false)

      const futureIso = new Date(Date.now() + 60_000).toISOString()
      expect(isQuoteExpired({ expiresAt: futureIso })).toBe(false)
    })

    it('isQuoteExpired returns true when expiresAt is in the past', () => {
      const pastIso = new Date(Date.now() - 1_000).toISOString()
      expect(isQuoteExpired({ expiresAt: pastIso })).toBe(true)
    })

    it('isQuoteFailure recognizes expired quote and not found errors', () => {
      expect(isQuoteFailure({ code: 'QUOTE_HAS_EXPIRED' })).toBe(true)
      expect(isQuoteFailure({ code: 'NOT_FOUND' })).toBe(true)
      expect(isQuoteFailure({ statusCode: 404 })).toBe(true)
      expect(isQuoteFailure({ status: 404 })).toBe(false)
      expect(isQuoteFailure({ code: 'INTERNAL_ERROR' })).toBe(false)
      expect(isQuoteFailure({ statusCode: 500 })).toBe(false)
      expect(isQuoteFailure(null)).toBe(false)
    })
  })

  describe('constants', () => {
    it('matches spec limits and map constants', () => {
      expect(ORDER_TOTAL_MAX).toBe(1000)
      expect(FLOOR_MAX).toBe(20)
      expect(DOORBELL_MAX).toBe(60)
      expect(RIDER_NOTE_MAX).toBe(250)
      expect(DELIVERY_NOTE_COLUMN_MAX).toBe(255)
      expect(COUNTER_FROM_SHARE).toBe(0.8)
      expect(PIN_MAP_ZOOM).toBe(17)
      expect(VOLOS_CENTRE).toEqual({ latitude: 39.3622, longitude: 22.9425 })
    })
  })
})

// Row 235 ruling: the courier app rebuilds composeAdminNote's first line by hand (`adminFloorLine` in
// opencourier-mobile's src/utilities/jobCard.ts) to take it off the customer's note. These are the exact
// strings that copy expects, shared word for word with the courier app's jobCard tests: if one changes here,
// the mobile copy and its tests must change in the same row, or riders read this English line as the
// customer's note again.
describe('composeAdminNote: the shapes the courier app reads (row 235)', () => {
  const ADMIN_LINE = 'Floor: 3 · Doorbell: Papadopoulou'
  const ADMIN_LINE_AND_NOTE = 'Floor: 3 · Doorbell: Papadopoulou\nRing twice'
  const FLOOR_ONLY_LINE_AND_NOTE = 'Floor: 3\nRing twice'
  const DOORBELL_ONLY_LINE_AND_NOTE = 'Doorbell: Papadopoulou\nRing twice'

  it('shape 1, the floor line alone: "Floor: 3 · Doorbell: Papadopoulou", nothing after it', () => {
    expect(composeAdminNote('3', 'Papadopoulou', '')).toBe(ADMIN_LINE)
  })

  it('shape 2, the floor line, one line break, then the restaurant note (as riderNoteText sends it)', () => {
    const stored = composeAdminNote('3', 'Papadopoulou', 'Ring twice')
    expect(stored).toBe(ADMIN_LINE_AND_NOTE)
    // The split the courier app makes: the first line, then exactly the note the rider sees as the restaurant's.
    const [line, ...rest] = stored.split('\n')
    expect(line).toBe(ADMIN_LINE)
    expect(rest.join('\n')).toBe(riderNoteText('Ring twice'))
  })

  it('each part alone keeps its own words, floor before doorbell, joined by " · " only when both are there', () => {
    expect(composeAdminNote('3', '', 'Ring twice')).toBe(FLOOR_ONLY_LINE_AND_NOTE)
    expect(composeAdminNote('', 'Papadopoulou', 'Ring twice')).toBe(DOORBELL_ONLY_LINE_AND_NOTE)
  })

  it('a note cut to fit behind the line is still the start of the note the rider sees (the courier app compares by prefix)', () => {
    const note = `Ring twice ${'and wait by the blue door '.repeat(12)}`.trim()
    const stored = composeAdminNote('3', 'Papadopoulou', note)
    expect(stored.startsWith(`${ADMIN_LINE}\n`)).toBe(true)
    const rest = stored.slice(ADMIN_LINE.length + 1).trim()
    expect(rest.length).toBeLessThan(riderNoteText(note).length)
    expect(riderNoteText(note).startsWith(rest)).toBe(true)
  })
})

// Row 384: what the form takes as the customer's phone. The server has the last word.
describe('isDialablePhone (row 384)', () => {
  it.each([
    '6912345678',
    '2421012345',
    '+306912345678',
    '00306912345678',
    '306912345678',
    '+30 (0)691 234 5678',
    '+44 20 7946 0958',
    '0049 30 123456',
    ' 691-234.56/78 ',
  ])('takes %s', (typed) => {
    expect(isDialablePhone(typed)).toBe(true)
  })

  it.each([
    '',
    '   ',
    'call me',
    '6912345678 Nikos',
    'Nikos +306912345678',
    '69l2345678',
    '691234567',
    '1234567',
    '+12345',
    '+0306912345678',
    '000306912345678',
    '30+6912345678',
    '6912345678901',
    '+1234567890123456',
    '6912345678,6912345679',
  ])('refuses %s', (typed) => {
    expect(isDialablePhone(typed)).toBe(false)
  })
})
