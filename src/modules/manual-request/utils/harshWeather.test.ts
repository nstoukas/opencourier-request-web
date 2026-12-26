// Spec 0112 (AC-13, AC-19, AC-21): the harsh weather line shown beside a price or delivery cost.
import { createI18n } from '../../../i18n/createI18n'
import { formatMoney } from '../../../utils/format'
import { harshWeatherLine } from './harshWeather'

// Intl puts a non-breaking space before € in Greek ("0,68\u00a0€"); normalize spaces for readable assertions.
const plain = (text: string | null) => (text === null ? null : text.replace(/[\u00a0\u202f]/g, ' '))

describe('harshWeatherLine (spec 0112, AC-13, AC-19, AC-21)', () => {
  it('words the supplement in English with English money format (€0.68)', () => {
    const i18n = createI18n('en')
    const format = { money: (cents: number | null | undefined, currency: string | null | undefined) => formatMoney(cents, currency, 'en') }

    expect(plain(harshWeatherLine(68, 'EUR', i18n.t, format))).toBe(
      'includes €0.68 for harsh weather, all of it to the rider',
    )
    expect(plain(harshWeatherLine(100, 'EUR', i18n.t, format))).toBe(
      'includes €1.00 for harsh weather, all of it to the rider',
    )
  })

  it('words the supplement in Greek with Greek money format (0,68 €)', () => {
    const i18n = createI18n('el')
    const format = { money: (cents: number | null | undefined, currency: string | null | undefined) => formatMoney(cents, currency, 'el') }

    expect(plain(harshWeatherLine(68, 'EUR', i18n.t, format))).toBe(
      'περιλαμβάνει 0,68 € για κακοκαιρία, όλο στον διανομέα',
    )
    expect(plain(harshWeatherLine(100, 'EUR', i18n.t, format))).toBe(
      'περιλαμβάνει 1,00 € για κακοκαιρία, όλο στον διανομέα',
    )
  })

  it.each([0, null, undefined, -50])('returns null when the supplement is %s (no line shown)', (cents) => {
    const i18n = createI18n('en')
    const format = { money: (value: number | null | undefined, currency: string | null | undefined) => formatMoney(value, currency, 'en') }

    expect(harshWeatherLine(cents, 'EUR', i18n.t, format)).toBeNull()
  })
})
