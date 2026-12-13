import { streetAndNumber, streetWithNumber } from './address'

// Row 250: "Ermou 120 120". Some stored addresses keep the number in the street too; a line that shows a stored
// address says the number once. The rule is for showing only: the writer (`streetWithNumber`) always keeps the
// number (row 250 review, ruling 1).
describe('streetAndNumber, the number once when showing a stored address (row 250)', () => {
  it('says the number once when the stored street already ends with it ("Ermou 120" and "120")', () => {
    expect(streetAndNumber('Ermou 120', '120')).toBe('Ermou 120')
    expect(streetAndNumber('Ερμού 120', '120')).toBe('Ερμού 120')
  })

  it('joins a street and a number the street does not already end with', () => {
    expect(streetAndNumber('Ermou', '120')).toBe('Ermou 120')
    expect(streetAndNumber('Ιάσονος', '12')).toBe('Ιάσονος 12')
  })

  it('counts only the last word, so a street named after a date keeps its number ("25 Μαρτίου" and 25)', () => {
    expect(streetAndNumber('25 Μαρτίου', '25')).toBe('25 Μαρτίου 25')
    expect(streetAndNumber('28ης Οκτωβρίου', '28')).toBe('28ης Οκτωβρίου 28')
  })

  it('compares the number without regard to case ("Ερμού 12Α" and "12α" once)', () => {
    expect(streetAndNumber('Ερμού 12Α', '12α')).toBe('Ερμού 12Α')
  })

  it('shows the number alone with no street, and the street alone with no number', () => {
    expect(streetAndNumber('', '12')).toBe('12')
    expect(streetAndNumber('Iasonos', null)).toBe('Iasonos')
    expect(streetAndNumber('Iasonos', '')).toBe('Iasonos')
    expect(streetAndNumber('', null)).toBe('')
  })

  it('trims both parts before comparing', () => {
    expect(streetAndNumber('  Ermou 120  ', ' 120 ')).toBe('Ermou 120')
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
