import type { TFunction } from 'i18next'
import type { useFormat } from '../../../i18n/useFormat'

// Spec 0112 (AC-19): "includes €1.00 for harsh weather, all of it to the rider", said beside a price that has the
// supplement in it; null when it has none (or an older server said nothing).
export function harshWeatherLine(
  cents: number | null | undefined,
  currency: string,
  t: TFunction,
  // Pick keeps only `money` of what useFormat gives: all this needs.
  format: Pick<ReturnType<typeof useFormat>, 'money'>,
): string | null {
  return cents && cents > 0 ? t('price.harshWeather', { amount: format.money(cents, currency) }) : null
}
