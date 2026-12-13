import { streetAndNumber, streetWithNumber } from './address'

// Operator ruling run9.61 (13 Dec, row 250): "Losing the number should never happen, better to show it twice."
// `streetAndNumber` used to drop a number equal to the street's last word ("Ermou 120" and 120 read "Ermou 120"),
// but no rule can tell that stored repeat from a street whose name ends in its own number ("Πάροδος 3" at number 3),
// and its line is also SENT as the pickup street on every quote and order. So the number always follows the street.
describe('streetAndNumber, the number never dropped (ruling run9.61)', () => {
  it('keeps a number equal to the street name\'s last word ("Πάροδος 3" at number 3 gives "Πάροδος 3 3")', () => {
    expect(streetAndNumber('Πάροδος 3', '3')).toBe('Πάροδος 3 3')
  })

  it('shows a stored repeat twice rather than lose it ("Ermou 120" and "120" gives "Ermou 120 120")', () => {
    expect(streetAndNumber('Ermou 120', '120')).toBe('Ermou 120 120')
    expect(streetAndNumber('Ερμού 120', '120')).toBe('Ερμού 120 120')
  })

  it('keeps the number whatever the case or the spacing around the street\'s last word', () => {
    expect(streetAndNumber('Ερμού 12Α', '12α')).toBe('Ερμού 12Α 12α')
    expect(streetAndNumber('Ερμού 12α', '12Α')).toBe('Ερμού 12α 12Α')
    expect(streetAndNumber('Ermou, 120', '120')).toBe('Ermou, 120 120')
    expect(streetAndNumber('Ermou   120', '120')).toBe('Ermou   120 120')
  })

  it('joins a street and a number the street does not end with, and a street named after a date', () => {
    expect(streetAndNumber('Ermou', '120')).toBe('Ermou 120')
    expect(streetAndNumber('Ιάσονος', '12')).toBe('Ιάσονος 12')
    expect(streetAndNumber('25 Μαρτίου', '25')).toBe('25 Μαρτίου 25')
  })

  it('shows the number alone with no street, and the street alone with no number', () => {
    expect(streetAndNumber('', '12')).toBe('12')
    expect(streetAndNumber('   ', '3')).toBe('3')
    expect(streetAndNumber('Iasonos', null)).toBe('Iasonos')
    expect(streetAndNumber('Iasonos', '')).toBe('Iasonos')
    expect(streetAndNumber('Iasonos', '   ')).toBe('Iasonos')
    expect(streetAndNumber('', null)).toBe('')
  })

  it('trims both parts, and still keeps the number', () => {
    expect(streetAndNumber('  Ermou 120  ', ' 120 ')).toBe('Ermou 120 120')
    expect(streetAndNumber('  Πάροδος 3 ', ' 3 ')).toBe('Πάροδος 3 3')
    expect(streetAndNumber('  Ιάσονος  ', ' 12 ')).toBe('Ιάσονος 12')
  })
})

describe('streetWithNumber, the street line that is written, always keeps its number (row 250 ruling 1)', () => {
  it('keeps a number equal to the street name\'s last word ("Πάροδος 3" at number 3)', () => {
    expect(streetWithNumber('Πάροδος 3', '3')).toBe('Πάροδος 3 3')
    expect(streetWithNumber('Ermou 120', '120')).toBe('Ermou 120 120')
  })

  it('still gives no line without a street name, even with a number', () => {
    expect(streetWithNumber('', '12')).toBe('')
    expect(streetWithNumber('   ', '12')).toBe('')
  })

  it('joins the street then the number, as before', () => {
    expect(streetWithNumber('Ιάσονος', '12')).toBe('Ιάσονος 12')
    expect(streetWithNumber('Ιάσονος', null)).toBe('Ιάσονος')
  })
})
