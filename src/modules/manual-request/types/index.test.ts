import { buildManualRequestFormattedAddress } from './index'

// The form emits partial snapshots while the user is still typing, which is why every
// field is optional/nullable. These cases pin that: half-filled input must format what
// is there rather than fail.

describe('buildManualRequestFormattedAddress (standard stored address order, decision 47.15)', () => {
  it('builds a full line in standard stored order (street and house, city, state, zip country, retaining GR)', () => {
    expect(
      buildManualRequestFormattedAddress({
        houseNumber: '12',
        streetAddress: ['Iasonos'],
        city: 'Volos',
        state: 'Thessaly',
        zipCode: '38221',
        countryCode: 'GR',
      }),
    ).toBe('12 Iasonos, Volos, Thessaly, 38221 GR')
  })

  it('includes country when it is not GR', () => {
    expect(
      buildManualRequestFormattedAddress({
        houseNumber: '12',
        streetAddress: ['Iasonos'],
        city: 'Volos',
        state: 'Thessaly',
        zipCode: '38221',
        countryCode: 'CY',
      }),
    ).toBe('12 Iasonos, Volos, Thessaly, 38221 CY')
  })

  it('keeps the house number even when the street text already holds it', () => {
    expect(
      buildManualRequestFormattedAddress({
        houseNumber: '12',
        streetAddress: ['12 Iasonos'],
        city: 'Volos',
      }),
    ).toBe('12 12 Iasonos, Volos')
  })

  // Row 280, the operator's rule: a house number is never dropped, showing it twice is better than missing.
  // In this line the number comes before the street. it.each runs the same test once per row of the table.
  it.each([
    ['25 Μαρτίου', '25', '25 25 Μαρτίου'],
    ['28ης Οκτωβρίου', '2', '2 28ης Οκτωβρίου'],
    ['Ερμού', '12Α', '12Α Ερμού'],
    ['3α Παρόδου', '3Α', '3Α 3α Παρόδου'],
    ['  25 Μαρτίου ', ' 25 ', '25 25 Μαρτίου'],
  ])('street %j with number %j gives "%s" before the town', (street, houseNumber, streetLine) => {
    expect(
      buildManualRequestFormattedAddress({
        houseNumber,
        streetAddress: [street],
        city: 'Βόλος',
        state: 'Θεσσαλία',
        zipCode: '38221',
        countryCode: 'GR',
      }),
    ).toBe(`${streetLine}, Βόλος, Θεσσαλία, 38221 GR`)
  })

  it.each([undefined, null, '', '   '])('shows the street alone, with no leading space, when the number is %j', (houseNumber) => {
    expect(
      buildManualRequestFormattedAddress({ houseNumber, streetAddress: ['25 Μαρτίου'], city: 'Βόλος' }),
    ).toBe('25 Μαρτίου, Βόλος')
  })

  it('formats a half-filled address instead of failing', () => {
    expect(
      buildManualRequestFormattedAddress({ city: 'Volos', countryCode: 'GR' }),
    ).toBe('Volos, GR')

    expect(
      buildManualRequestFormattedAddress({ city: 'Volos', countryCode: 'FR' }),
    ).toBe('Volos, FR')
  })

  it('accepts nulls for every field', () => {
    expect(
      buildManualRequestFormattedAddress({
        streetAddress: null,
        city: null,
        state: null,
        zipCode: null,
        countryCode: null,
        houseNumber: null,
      }),
    ).toBe('')
  })

  it('returns an empty string for an empty object', () => {
    expect(buildManualRequestFormattedAddress({})).toBe('')
  })

  it('trims surrounding whitespace and drops blank segments', () => {
    expect(
      buildManualRequestFormattedAddress({
        streetAddress: ['  Iasonos  '],
        city: '  Volos  ',
        state: '   ',
      }),
    ).toBe('Iasonos, Volos')
  })

  it('uses the house number alone when no street is given', () => {
    expect(
      buildManualRequestFormattedAddress({ houseNumber: '12', city: 'Volos' }),
    ).toBe('12, Volos')
  })
})
