import {
  NUMBER_NOT_ON_MAP,
  composedFormattedAddress,
  distinctResults,
  resultLine,
  searchBoxText,
  streetWithNumber,
  townOf,
  typedHouseNumber,
  type ResultAddress,
} from './address'

// Helper to build a minimal Nominatim-like result for pure helper tests.
function makeResult(
  display_name: string,
  address: ResultAddress,
  place_id = 1,
) {
  return { place_id, display_name, address }
}

describe('address utils (spec 0071)', () => {
  it('exports NUMBER_NOT_ON_MAP as pin.numberNotOnMap', () => {
    expect(NUMBER_NOT_ON_MAP).toBe('pin.numberNotOnMap')
  })

  describe('typedHouseNumber (AC-1)', () => {
    it('extracts a plain house number after a street name', () => {
      expect(typedHouseNumber('Κουμουνδούρου 20')).toBe('20')
      expect(typedHouseNumber('Iasonos 12')).toBe('12')
      expect(typedHouseNumber('Ιάσονος 1234')).toBe('1234')
    })

    it('keeps a single Greek or Latin letter after the number as typed', () => {
      expect(typedHouseNumber('Ιάσονος 12Α')).toBe('12Α')
      expect(typedHouseNumber('Ιάσονος 12a')).toBe('12a')
      expect(typedHouseNumber('ΙΑΣΟΝΟΣ 20Β')).toBe('20Β')
    })

    it('keeps ranges with hyphen, en dash, or slash as typed', () => {
      expect(typedHouseNumber('Κουμουνδούρου 20-22')).toBe('20-22')
      expect(typedHouseNumber('Κουμουνδούρου 20 - 22')).toBe('20 - 22')
      expect(typedHouseNumber('Κουμουνδούρου 20–22')).toBe('20–22')
      expect(typedHouseNumber('Κουμουνδούρου 20/22')).toBe('20/22')
      expect(typedHouseNumber('Ιάσονος 10Α-12Β')).toBe('10Α-12Β')
    })

    it('reads numbers introduced by αρ. or Νο/No in any case, even at the start', () => {
      expect(typedHouseNumber('αρ. 20 Ιάσονος')).toBe('20')
      expect(typedHouseNumber('ΑΡ. 15 Ιάσονος')).toBe('15')
      expect(typedHouseNumber('Νο 20 Ιάσονος')).toBe('20')
      expect(typedHouseNumber('Ιάσονος no.20')).toBe('20')
      expect(typedHouseNumber('Ιάσονος Νο. 8')).toBe('8')
    })

    it('reads numbers separated by commas or followed by trailing punctuation', () => {
      expect(typedHouseNumber('Ιάσονος, 20, Βόλος')).toBe('20')
      expect(typedHouseNumber('Ιάσονος,20')).toBe('20')
      expect(typedHouseNumber('Ιάσονος 20,Βόλος')).toBe('20')
      expect(typedHouseNumber('Ιάσονος 20.')).toBe('20')
      expect(typedHouseNumber('Ιάσονος 20;')).toBe('20')
    })

    it('picks the first house number so a later floor number does not win', () => {
      expect(typedHouseNumber('Ιάσονος 20 όροφος 3')).toBe('20')
    })

    it('treats a number at the very start as part of the street name, never as the house number', () => {
      expect(typedHouseNumber('25 Μαρτίου')).toBeNull()
      expect(typedHouseNumber('28 Οκτωβρίου')).toBeNull()
      expect(typedHouseNumber('28ης Οκτωβρίου')).toBeNull()
      expect(typedHouseNumber('28η Οκτωβρίου')).toBeNull()
      expect(typedHouseNumber('20 Ιάσονος')).toBeNull()
    })

    it('extracts the house number on streets whose name starts with a number', () => {
      expect(typedHouseNumber('25 Μαρτίου 10')).toBe('10')
      expect(typedHouseNumber('28 Οκτωβρίου 14Α')).toBe('14Α')
      expect(typedHouseNumber('28ης Οκτωβρίου, 42, Βόλος')).toBe('42')
    })

    it('strips Greek postcodes (3 digits, space, 2 digits) before reading a number', () => {
      expect(typedHouseNumber('Ιάσονος, 382 21')).toBeNull()
      expect(typedHouseNumber('Ιάσονος 382 21')).toBeNull()
      expect(typedHouseNumber('Ιάσονος 12 382 21')).toBe('12')
      expect(typedHouseNumber('Ιάσονος 38221')).toBeNull()
    })

    it('returns null for 5+ digit numbers, bare numbers, or text without a house number', () => {
      expect(typedHouseNumber('Ιάσονος 12345')).toBeNull()
      expect(typedHouseNumber('Κουμουνδούρου')).toBeNull()
      expect(typedHouseNumber('123')).toBeNull()
      expect(typedHouseNumber('')).toBeNull()
      expect(typedHouseNumber('   ')).toBeNull()
    })
  })

  describe('streetWithNumber (AC-1)', () => {
    it('joins road and number in Greek order (street then number)', () => {
      expect(streetWithNumber('Κουμουνδούρου', '20')).toBe('Κουμουνδούρου 20')
      expect(streetWithNumber('  Ιάσονος  ', '  12Α  ')).toBe('Ιάσονος 12Α')
    })

    it('returns the trimmed road alone when number is null or blank', () => {
      expect(streetWithNumber('Κουμουνδούρου', null)).toBe('Κουμουνδούρου')
      expect(streetWithNumber('Κουμουνδούρου', '')).toBe('Κουμουνδούρου')
      expect(streetWithNumber('Κουμουνδούρου', '   ')).toBe('Κουμουνδούρου')
    })

    it('returns empty string when road is empty or whitespace, even if a number is given', () => {
      expect(streetWithNumber('', '20')).toBe('')
      expect(streetWithNumber('   ', '20')).toBe('')
    })
  })

  describe('townOf', () => {
    it('picks the first non-empty field in city > town > village > suburb > neighbourhood > city_district order', () => {
      expect(townOf({ city: 'Βόλος', town: 'Νέα Ιωνία' })).toBe('Βόλος')
      expect(townOf({ city: '   ', town: 'Νέα Ιωνία', village: 'Αγριά' })).toBe('Νέα Ιωνία')
      expect(townOf({ village: 'Αγριά', suburb: 'Ανάβρος' })).toBe('Αγριά')
      expect(townOf({ suburb: 'Ανάβρος', neighbourhood: 'Κέντρο' })).toBe('Ανάβρος')
      expect(townOf({ neighbourhood: 'Κέντρο', city_district: 'Δημοτική Ενότητα' })).toBe('Κέντρο')
      expect(townOf({ city_district: 'Βόλος' })).toBe('Βόλος')
    })

    it('returns empty string when no town field is present', () => {
      expect(townOf({})).toBe('')
      expect(townOf({ road: 'Ιάσονος', postcode: '38221' })).toBe('')
    })
  })

  describe('composedFormattedAddress (AC-7)', () => {
    it('builds "street number, town postcode" when all parts are present', () => {
      expect(composedFormattedAddress('Κουμουνδούρου 20', 'Βόλος', '38221')).toBe('Κουμουνδούρου 20, Βόλος 38221')
    })

    it('handles missing postcode, missing town, or street alone without stray commas or spaces', () => {
      expect(composedFormattedAddress('Κουμουνδούρου 20', 'Βόλος', '')).toBe('Κουμουνδούρου 20, Βόλος')
      expect(composedFormattedAddress('Κουμουνδούρου 20', '', '38221')).toBe('Κουμουνδούρου 20, 38221')
      expect(composedFormattedAddress('Κουμουνδούρου 20', '', '')).toBe('Κουμουνδούρου 20')
      expect(composedFormattedAddress('  Κουμουνδούρου 20  ', '  Βόλος  ', '  38221  ')).toBe(
        'Κουμουνδούρου 20, Βόλος 38221',
      )
    })
  })

  describe('resultLine (AC-4, AC-5)', () => {
    it('formats "road number, town" with postcode separated', () => {
      const result = makeResult('Ιάσονος 12, Βόλος, Θεσσαλία, 38221, Ελλάδα', {
        road: 'Ιάσονος',
        house_number: '12',
        city: 'Βόλος',
        postcode: '38221',
      })
      expect(resultLine(result)).toEqual({ main: 'Ιάσονος 12, Βόλος', postcode: '38221' })
    })

    it('uses an explicit number override (e.g. kept typed number) when supplied', () => {
      const result = makeResult('Κουμουνδούρου, Βόλος, 38221, Ελλάδα', {
        road: 'Κουμουνδούρου',
        city: 'Βόλος',
        postcode: '38221',
      })
      expect(resultLine(result, '20')).toEqual({ main: 'Κουμουνδούρου 20, Βόλος', postcode: '38221' })
      expect(resultLine(result, null)).toEqual({ main: 'Κουμουνδούρου, Βόλος', postcode: '38221' })
    })

    it('falls back to trimmed display_name with empty postcode when result has no road', () => {
      const result = makeResult('  Πλατεία Αγίου Νικολάου, Βόλος  ', {
        city: 'Βόλος',
        postcode: '38221',
      })
      expect(resultLine(result)).toEqual({ main: 'Πλατεία Αγίου Νικολάου, Βόλος', postcode: '' })
    })

    it('handles missing town and missing postcode cleanly', () => {
      const result = makeResult('Κουμουνδούρου, Ελλάδα', { road: 'Κουμουνδούρου' })
      expect(resultLine(result)).toEqual({ main: 'Κουμουνδούρου', postcode: '' })
    })
  })

  describe('distinctResults (AC-4)', () => {
    it('collapses two results that show the same line even when display_name differs by suburb', () => {
      const first = makeResult(
        'Κουμουνδούρου, Άγιος Νικόλαος, Βόλος, Θεσσαλία, 38221, Ελλάδα',
        { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221' },
        1,
      )
      const duplicateWithDifferentDisplayName = makeResult(
        'Κουμουνδούρου, Βόλος, Περιφέρεια Θεσσαλίας, 38221, Ελλάδα',
        { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221' },
        2,
      )

      const out = distinctResults([first, duplicateWithDifferentDisplayName], 5)
      expect(out).toHaveLength(1)
      expect(out[0].place_id).toBe(1)
    })

    it('collapses results that differ only in case or Greek accents', () => {
      const a = makeResult('Κουμουνδούρου, Βόλος', { road: 'Κουμουνδούρου', city: 'Βόλος', postcode: '38221' }, 1)
      const b = makeResult('ΚΟΥΜΟΥΝΔΟΥΡΟΥ, Βολος', { road: 'ΚΟΥΜΟΥΝΔΟΥΡΟΥ', city: 'Βολος', postcode: '38221' }, 2)
      const c = makeResult('κουμουνδουρου, βόλος', { road: 'κουμουνδουρου', city: 'βόλος', postcode: '38221' }, 3)

      const out = distinctResults([a, b, c], 5)
      expect(out).toHaveLength(1)
      expect(out[0].place_id).toBe(1)
    })

    it('keeps same-named streets in different towns (Volos vs Nea Ionia) as separate lines', () => {
      const volos = makeResult('Ιάσονος, Βόλος, 38221', { road: 'Ιάσονος', city: 'Βόλος', postcode: '38221' }, 1)
      const neaIonia = makeResult(
        'Ιάσονος, Νέα Ιωνία, 38446',
        { road: 'Ιάσονος', town: 'Νέα Ιωνία', postcode: '38446' },
        2,
      )

      const out = distinctResults([volos, neaIonia], 5)
      expect(out.map((r) => r.place_id)).toEqual([1, 2])
    })

    it('keeps results apart when their shown postcode differs, and handles missing postcodes', () => {
      const p1 = makeResult('Ερμού, Βόλος, 38221', { road: 'Ερμού', city: 'Βόλος', postcode: '38221' }, 1)
      const p2 = makeResult('Ερμού, Βόλος, 38222', { road: 'Ερμού', city: 'Βόλος', postcode: '38222' }, 2)
      const noPc1 = makeResult('Ερμού, Βόλος', { road: 'Ερμού', city: 'Βόλος' }, 3)
      const noPc2 = makeResult('Ερμού, Άλλο, Βόλος', { road: 'Ερμού', city: 'Βόλος' }, 4)

      const out = distinctResults([p1, p2, noPc1, noPc2], 5)
      expect(out.map((r) => r.place_id)).toEqual([1, 2, 3])
    })

    it('preserves service order and caps output at max (10 distinct -> 5 kept)', () => {
      const ten = Array.from({ length: 10 }, (_, i) =>
        makeResult(`Οδός ${i + 1}, Βόλος`, { road: `Οδός ${i + 1}`, city: 'Βόλος', postcode: '38221' }, i + 1),
      )

      const out = distinctResults(ten, 5)
      expect(out).toHaveLength(5)
      expect(out.map((r) => r.place_id)).toEqual([1, 2, 3, 4, 5])
    })

    it('collapses roadless results with identical folded display_name and handles empty input', () => {
      const r1 = makeResult('Πλατεία Ελευθερίας, Βόλος', { city: 'Βόλος' }, 1)
      const r2 = makeResult('πλατεια ελευθεριας, βολος', { city: 'Βόλος' }, 2)

      expect(distinctResults([r1, r2], 5).map((r) => r.place_id)).toEqual([1])
      expect(distinctResults([], 5)).toEqual([])
    })
  })

  describe('searchBoxText (AC-5)', () => {
    it('shows "street number, town" when street is present, ignoring long formattedAddress', () => {
      expect(
        searchBoxText({
          streetAddress: ['Κουμουνδούρου 20'],
          city: 'Βόλος',
          formattedAddress: 'Κουμουνδούρου, Βόλος, Θεσσαλία, 38221, Ελλάδα',
        }),
      ).toBe('Κουμουνδούρου 20, Βόλος')
    })

    it('shows the street alone when town is empty', () => {
      expect(
        searchBoxText({
          streetAddress: ['Κουμουνδούρου 20'],
          city: '',
          formattedAddress: 'Κουμουνδούρου 20, Βόλος',
        }),
      ).toBe('Κουμουνδούρου 20')
    })

    it('falls back to formattedAddress when street is empty even if town is set (never returns town alone)', () => {
      expect(
        searchBoxText({
          streetAddress: [''],
          city: 'Βόλος',
          formattedAddress: '  Long stored address  ',
        }),
      ).toBe('Long stored address')

      expect(
        searchBoxText({
          streetAddress: ['   '],
          city: 'Βόλος',
          formattedAddress: '',
        }),
      ).toBe('')
    })

    it('returns empty string for undefined or empty address', () => {
      expect(searchBoxText(undefined)).toBe('')
      expect(searchBoxText({})).toBe('')
    })
  })
})
