// Row 249: the backend's four name length refusals are copied word for word into serverEn.ts and serverEl.ts, so a
// restaurant reads each in its own language. (translationsParity.test.ts checks the copies against the backend's
// files when they are beside this repo; this file pins the words even when they are not.)
import { createI18n } from './createI18n'
import { serverMessage, type ServerError } from './serverText'

// The backend's sentences (opencourier-backend src/localization/en.ts and el.ts, row 249), English then Greek.
const NAME_LIMIT_SENTENCES: Record<string, { en: string; el: string }> = {
  CUSTOMER_NAME_LENGTH: {
    en: 'Write the customer name in 100 characters or fewer.',
    el: 'Γράψτε το όνομα του πελάτη σε έως 100 χαρακτήρες.',
  },
  PICKUP_NAME_LENGTH: {
    en: 'Write the pickup contact name in 100 characters or fewer.',
    el: 'Γράψτε το όνομα επαφής παραλαβής σε έως 100 χαρακτήρες.',
  },
  PICKUP_BUSINESS_NAME_LENGTH: {
    en: 'Write the pickup business name in 100 characters or fewer.',
    el: 'Γράψτε το όνομα καταστήματος παραλαβής σε έως 100 χαρακτήρες.',
  },
  DROPOFF_BUSINESS_NAME_LENGTH: {
    en: "Write the customer's business name in 100 characters or fewer.",
    el: 'Γράψτε το όνομα της επιχείρησης του πελάτη σε έως 100 χαρακτήρες.',
  },
}

describe('Row 249: the name length refusals are worded in Greek and English', () => {
  const i18nEn = createI18n('en')
  const i18nEl = createI18n('el')

  it.each(Object.entries(NAME_LIMIT_SENTENCES))('words %s in both languages, never the raw English in Greek', (code, words) => {
    // The raw message differs from the template, so a pass proves the code was looked up.
    const error: ServerError = { statusCode: 400, code, message: 'raw backend English' }
    expect(serverMessage(error, i18nEn)).toBe(words.en)
    expect(serverMessage(error, i18nEl)).toBe(words.el)
  })
})

// Row 281: the same for the two note length refusals. Both drop off notes share one sentence.
describe('Row 281: the note length refusals are worded in Greek and English', () => {
  it.each([
    [
      'PICKUP_NOTE_LENGTH',
      'Write the pickup note in 255 characters or fewer.',
      'Γράψτε τη σημείωση παραλαβής σε έως 255 χαρακτήρες.',
    ],
    [
      'DROPOFF_NOTE_LENGTH',
      'Write the drop off note in 255 characters or fewer.',
      'Γράψτε τη σημείωση παράδοσης σε έως 255 χαρακτήρες.',
    ],
  ])('words %s in both languages, never the raw English in Greek', (code, english, greek) => {
    const error: ServerError = { statusCode: 400, code, message: 'raw backend English' }
    expect(serverMessage(error, createI18n('en'))).toBe(english)
    expect(serverMessage(error, createI18n('el'))).toBe(greek)
  })
})
