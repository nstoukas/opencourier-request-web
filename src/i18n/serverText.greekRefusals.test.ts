// Row 251: Every server sentence a person reads has Greek words.
// Covers serverMessage wording and param substitution for every new code added in row 251:
// QUOTE_OUTSIDE_AREA, QUOTE_NO_COURIER, the eight SETTING_* range refusals, and the chat REPORT_LINE template.
import { createI18n } from './createI18n'
import { serverEl } from './resources/serverEl'
import { serverEn } from './resources/serverEn'
import { NO_ANSWER_CODE, serverMessage, type ServerError } from './serverText'
import { manualRequestFetch } from '../api/manualRequestApi'

describe('Row 251: serverMessage words quote and settings refusals in Greek and English', () => {
  // Each language gets its own bundled i18next instance so tests never leak language state.
  const i18nEl = createI18n('el')
  const i18nEn = createI18n('en')

  describe('quote refusals (QUOTE_OUTSIDE_AREA, QUOTE_NO_COURIER)', () => {
    it('words QUOTE_OUTSIDE_AREA in Greek and English and never returns raw English in Greek', () => {
      const error: ServerError = {
        statusCode: 503,
        code: 'QUOTE_OUTSIDE_AREA',
        message: 'Pickup or dropoff location is beyond the geo area this instance serves.',
      }

      const greek = serverMessage(error, i18nEl)
      const english = serverMessage(error, i18nEn)

      expect(greek).toBe(
        'Η παραλαβή ή η παράδοση είναι έξω από την περιοχή που εξυπηρετεί ο συνεταιρισμός.',
      )
      expect(greek).toBe(serverEl.server.error.QUOTE_OUTSIDE_AREA)
      expect(greek).not.toBe(error.message)

      expect(english).toBe(
        'Pickup or dropoff location is beyond the geo area this instance serves.',
      )
      expect(english).toBe(serverEn.server.error.QUOTE_OUTSIDE_AREA)
    })

    it('words QUOTE_NO_COURIER in Greek and English and never returns raw English in Greek', () => {
      const error: ServerError = {
        statusCode: 503,
        code: 'QUOTE_NO_COURIER',
        message: 'No couriers are currently available to fulfill this delivery quote.',
      }

      const greek = serverMessage(error, i18nEl)
      const english = serverMessage(error, i18nEn)

      expect(greek).toBe('Δεν υπάρχει διαθέσιμος διανομέας αυτή τη στιγμή.')
      expect(greek).toBe(serverEl.server.error.QUOTE_NO_COURIER)
      expect(greek).not.toBe(error.message)

      expect(english).toBe(
        'No couriers are currently available to fulfill this delivery quote.',
      )
      expect(english).toBe(serverEn.server.error.QUOTE_NO_COURIER)
    })

    it('uses the template by code even when the raw error message differs or is missing', () => {
      // Sending a different fallback message proves English also resolves via the code template.
      const differentMessage: ServerError = {
        statusCode: 503,
        code: 'QUOTE_NO_COURIER',
        message: 'Raw backend English fallback.',
      }
      expect(serverMessage(differentMessage, i18nEn)).toBe(
        'No couriers are currently available to fulfill this delivery quote.',
      )
      expect(serverMessage(differentMessage, i18nEl)).toBe(
        'Δεν υπάρχει διαθέσιμος διανομέας αυτή τη στιγμή.',
      )

      const bareCodedError: ServerError = { code: 'QUOTE_OUTSIDE_AREA' }
      expect(serverMessage(bareCodedError, i18nEn)).toBe(
        'Pickup or dropoff location is beyond the geo area this instance serves.',
      )
      expect(serverMessage(bareCodedError, i18nEl)).toBe(
        'Η παραλαβή ή η παράδοση είναι έξω από την περιοχή που εξυπηρετεί ο συνεταιρισμός.',
      )
    })

    it('preserves 503 quote refusal codes through manualRequestFetch so serverMessage translates them', async () => {
      const originalFetch = global.fetch
      // ResponseFormatMiddleware wraps backend errors in { error: true, result: [{ message, code, statusCode }] }.
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
        json: jest.fn().mockResolvedValue({
          error: true,
          result: [
            {
              statusCode: 503,
              code: 'QUOTE_NO_COURIER',
              message: 'No couriers are currently available to fulfill this delivery quote.',
            },
          ],
        }),
      } as unknown as Response)

      try {
        let caught: ServerError | undefined
        try {
          await manualRequestFetch('/delivery-quotes', { method: 'POST', body: '{}' })
        } catch (err) {
          caught = err as ServerError
        }

        expect(caught).toBeDefined()
        expect(caught?.statusCode).toBe(503)
        expect(caught?.code).toBe('QUOTE_NO_COURIER')
        expect(serverMessage(caught, i18nEl)).toBe(
          'Δεν υπάρχει διαθέσιμος διανομέας αυτή τη στιγμή.',
        )
        expect(serverMessage(caught, i18nEn)).toBe(
          'No couriers are currently available to fulfill this delivery quote.',
        )
      } finally {
        global.fetch = originalFetch
      }
    })
  })

  describe('settings range refusals (all eight SETTING_* codes)', () => {
    const settingCases: Array<{
      code: string
      params: Record<string, unknown>
      expectedEn: string
      expectedEl: string
    }> = [
      {
        code: 'SETTING_NOT_NUMBER',
        params: { setting: 'baseFeeCents' },
        expectedEn: 'baseFeeCents must be a number',
        expectedEl: 'Η ρύθμιση baseFeeCents πρέπει να είναι αριθμός.',
      },
      {
        code: 'SETTING_NEGATIVE',
        params: { setting: 'baseFeeCents' },
        expectedEn: 'baseFeeCents cannot be negative',
        expectedEl: 'Η ρύθμιση baseFeeCents δεν μπορεί να είναι αρνητική.',
      },
      {
        code: 'SETTING_WHOLE_CENTS',
        params: { setting: 'baseFeeCents' },
        expectedEn: 'baseFeeCents must be a whole number of cents',
        expectedEl: 'Η ρύθμιση baseFeeCents πρέπει να είναι ακέραια λεπτά του ευρώ.',
      },
      {
        code: 'SETTING_WHOLE_NUMBER',
        params: { setting: 'reviewAnswerDays' },
        expectedEn: 'reviewAnswerDays must be a whole number',
        expectedEl: 'Η ρύθμιση reviewAnswerDays πρέπει να είναι ακέραιος αριθμός.',
      },
      {
        code: 'SETTING_ZERO_REFUSED',
        params: { setting: 'offerTimeoutSeconds' },
        expectedEn: 'offerTimeoutSeconds cannot be 0',
        expectedEl: 'Η ρύθμιση offerTimeoutSeconds δεν μπορεί να είναι 0.',
      },
      {
        code: 'SETTING_MIN',
        params: { setting: 'reviewAnswerDays', min: 1 },
        expectedEn: 'reviewAnswerDays must be 1 or more',
        expectedEl: 'Η ρύθμιση reviewAnswerDays πρέπει να είναι 1 ή περισσότερο.',
      },
      {
        code: 'SETTING_MIN_OR_OFF',
        params: { setting: 'maxAssignmentDistance', min: 5 },
        expectedEn: 'maxAssignmentDistance must be 5 or more, or 0 to switch it off',
        expectedEl:
          'Η ρύθμιση maxAssignmentDistance πρέπει να είναι 5 ή περισσότερο, ή 0 για απενεργοποίηση.',
      },
      {
        code: 'SETTING_MAX',
        params: { setting: 'reviewAnswerDays', max: 14 },
        expectedEn: 'reviewAnswerDays must be 14 or less',
        expectedEl: 'Η ρύθμιση reviewAnswerDays πρέπει να είναι 14 ή λιγότερο.',
      },
    ]

    it.each(settingCases)(
      'words $code in both Greek and English and fills its params',
      ({ code, params, expectedEn, expectedEl }) => {
        const error: ServerError = {
          statusCode: 400,
          code,
          params,
          message: 'Plain English fallback from server',
        }

        const greek = serverMessage(error, i18nEl)
        const english = serverMessage(error, i18nEn)

        expect(greek).toBe(expectedEl)
        expect(greek).not.toContain('{{')
        expect(english).toBe(expectedEn)
        expect(english).not.toContain('{{')
      },
    )

    it('renders numeric 0 params as "0" instead of treating 0 as missing', () => {
      const minZeroError: ServerError = {
        statusCode: 400,
        code: 'SETTING_MIN',
        params: { setting: 'waitBonusCents', min: 0 },
        message: 'waitBonusCents must be 0 or more',
      }
      expect(serverMessage(minZeroError, i18nEl)).toBe(
        'Η ρύθμιση waitBonusCents πρέπει να είναι 0 ή περισσότερο.',
      )
      expect(serverMessage(minZeroError, i18nEn)).toBe('waitBonusCents must be 0 or more')

      const maxZeroError: ServerError = {
        statusCode: 400,
        code: 'SETTING_MAX',
        params: { setting: 'waitBonusCents', max: 0 },
        message: 'waitBonusCents must be 0 or less',
      }
      expect(serverMessage(maxZeroError, i18nEl)).toBe(
        'Η ρύθμιση waitBonusCents πρέπει να είναι 0 ή λιγότερο.',
      )
      expect(serverMessage(maxZeroError, i18nEn)).toBe('waitBonusCents must be 0 or less')
    })

    it('falls back cleanly when params are omitted on a parameterised setting code', () => {
      const noParamsError: ServerError = {
        statusCode: 400,
        code: 'SETTING_MAX',
        message: 'reviewAnswerDays must be 14 or less',
      }

      // Missing params render as empty strings rather than leaving raw {{placeholder}} markers.
      const greek = serverMessage(noParamsError, i18nEl)
      const english = serverMessage(noParamsError, i18nEn)
      expect(greek).not.toContain('{{')
      expect(english).not.toContain('{{')
    })
  })

  describe('report chat line template (server.chat.REPORT_LINE)', () => {
    const reasons: Array<{ reason: string; enLabel: string; elLabel: string }> = [
      { reason: 'WRONG_ADDRESS', enLabel: 'Wrong address', elLabel: 'Λάθος διεύθυνση' },
      {
        reason: 'NO_SIGNAL',
        enLabel: 'No internet, GPS or signal',
        elLabel: 'Χωρίς ίντερνετ, GPS ή σήμα',
      },
      {
        reason: 'ORDER_HANDED',
        enLabel: 'Order handed to the customer',
        elLabel: 'Η παραγγελία δόθηκε στον πελάτη',
      },
      {
        reason: 'FOOD_NOT_READY',
        enLabel: 'Marked ready but not ready',
        elLabel: 'Δηλώθηκε έτοιμη αλλά δεν ήταν',
      },
      { reason: 'OTHER', enLabel: 'Other', elLabel: 'Άλλο' },
    ]

    it.each(reasons)(
      'resolves server.chat.REPORT_LINE with nested deliveryIssueReason $reason in Greek and English',
      ({ reason, enLabel, elLabel }) => {
        expect(i18nEl.t('server.chat.REPORT_LINE', { reason })).toBe(`Αναφορά: ${elLabel}`)
        expect(i18nEn.t('server.chat.REPORT_LINE', { reason })).toBe(`Reported: ${enLabel}`)
      },
    )
  })

  describe('failure and fallback edge cases', () => {
    it('falls back to the server English message for an unknown or missing code', () => {
      expect(
        serverMessage(
          {
            statusCode: 503,
            code: 'FUTURE_QUOTE_REFUSAL_CODE',
            message: 'New refusal reason from newer backend.',
          },
          i18nEl,
        ),
      ).toBe('New refusal reason from newer backend.')

      expect(
        serverMessage(
          {
            statusCode: 503,
            message: 'Uncoded refusal sentence.',
          },
          i18nEl,
        ),
      ).toBe('Uncoded refusal sentence.')
    })

    it('falls back to the server message if reading a param throws during rendering', () => {
      // Simulates an unexpected getter error during template interpolation (safeRender guard).
      const brokenParams: Record<string, unknown> = {}
      Object.defineProperty(brokenParams, 'max', {
        get() {
          throw new Error('Unexpected param getter error')
        },
      })

      const error: ServerError = {
        statusCode: 400,
        code: 'SETTING_MAX',
        params: brokenParams,
        message: 'reviewAnswerDays must be 14 or less',
      }

      expect(serverMessage(error, i18nEl)).toBe('reviewAnswerDays must be 14 or less')
      expect(serverMessage(error, i18nEn)).toBe('reviewAnswerDays must be 14 or less')
    })

    it('returns undefined for NO_ANSWER_CODE so callers display their own localized fallback', () => {
      const noAnswer: ServerError = {
        statusCode: 503,
        code: NO_ANSWER_CODE,
        message: 'Request failed (HTTP 503)',
      }

      expect(serverMessage(noAnswer, i18nEl)).toBeUndefined()
      expect(serverMessage(noAnswer, i18nEn)).toBeUndefined()
    })
  })
})
