import { cancelDelivery, fetchPartnerDelivery } from '../api/manualRequestApi'
import { createI18n } from './createI18n'
import { serverEl } from './resources/serverEl'
import { serverEn } from './resources/serverEn'
import { serverMessage, type ServerError } from './serverText'

// Helper: mocks one failed HTTP response matching the backend's ResponseFormatMiddleware shape
// and runs a real API call so manualRequestFetch builds the exact ServerError the app receives.
async function partnerRefusal(
  call: () => Promise<unknown>,
  body: { code: string; message: string; statusCode: number; params?: Record<string, unknown> },
): Promise<ServerError> {
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: body.statusCode,
    json: async () => ({ error: true, result: [body] }),
  })
  return call().then(
    () => {
      throw new Error('the partner request should have been refused')
    },
    (error) => error,
  )
}

// Row 290: the backend answers an order this restaurant does not have with DELIVERY_NOT_FOUND and an English sentence,
// for which it has no Greek. The bodies below are the live backend's own (16 December).
function notFoundRefusal(message: string, call: () => Promise<unknown> = () => cancelDelivery('del-unknown', 'RESTAURANT')) {
  return partnerRefusal(call, { code: 'DELIVERY_NOT_FOUND', message, statusCode: 404 })
}

// Row 292: the backend answers a restaurant's own order past restaurantHistoryDays with HTTP 404 and
// code ORDER_OLDER_THAN_HISTORY, carrying the configured days and dayWord enum key (ONE or MANY).
function olderThanHistoryRefusal(
  days: number,
  unit: 'ONE' | 'MANY',
  call: () => Promise<unknown> = () => fetchPartnerDelivery('del-old'),
) {
  const unitWord = unit === 'ONE' ? 'day' : 'days'
  return partnerRefusal(call, {
    code: 'ORDER_OLDER_THAN_HISTORY',
    message: `This order is older than ${days} ${unitWord}. The co-op can look it up for you.`,
    statusCode: 404,
    params: { days, unit },
  })
}

describe('an order the restaurant does not have (row 290)', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  it.each([
    ['en', 'This order was not found.'],
    ['el', 'Η παραγγελία δεν βρέθηκε.'],
  ] as const)('is said in the reader’s language (%s) on cancel and on read', async (language, words) => {
    // Unknown order and another restaurant's old order both receive DELIVERY_NOT_FOUND / "Delivery not found".
    expect(serverMessage(await notFoundRefusal('Delivery not found'), createI18n(language))).toBe(words)
    expect(
      serverMessage(
        await notFoundRefusal('Delivery not found', () => fetchPartnerDelivery('del-other-old')),
        createI18n(language),
      ),
    ).toBe(words)
  })

  it.each(['en', 'el'] as const)(
    'with a server from before row 292 (DELIVERY_NOT_FOUND carrying the old history sentence), still shows its English sentence (%s)',
    async (language) => {
      const older = 'This order is older than 30 days. The co-op can look it up for you.'
      expect(serverMessage(await notFoundRefusal(older), createI18n(language))).toBe(older)
    },
  )
})

describe('an order older than the history period (row 292)', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  it('defines server.enum.dayWord ONE and MANY in both English and Greek', () => {
    expect(serverEn.server.enum.dayWord).toEqual({ ONE: 'day', MANY: 'days' })
    expect(serverEl.server.enum.dayWord).toEqual({ ONE: 'ημέρα', MANY: 'ημέρες' })
  })

  it.each([
    [
      30,
      'MANY',
      'This order is older than 30 days. The co-op can look it up for you.',
      'Η παραγγελία είναι παλαιότερη από 30 ημέρες. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    ],
    [
      7,
      'MANY',
      'This order is older than 7 days. The co-op can look it up for you.',
      'Η παραγγελία είναι παλαιότερη από 7 ημέρες. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    ],
    [
      1,
      'ONE',
      'This order is older than 1 day. The co-op can look it up for you.',
      'Η παραγγελία είναι παλαιότερη από 1 ημέρα. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    ],
  ] as const)(
    'words ORDER_OLDER_THAN_HISTORY with %i days (%s) in both languages through a real failed API call',
    async (days, unit, expectedEn, expectedEl) => {
      const error = await olderThanHistoryRefusal(days, unit)
      const inEn = serverMessage(error, createI18n('en'))
      const inEl = serverMessage(error, createI18n('el'))

      expect(inEn).toBe(expectedEn)
      expect(inEl).toBe(expectedEl)
      for (const text of [inEn, inEl]) {
        expect(text).not.toContain('ORDER_OLDER_THAN_HISTORY')
        expect(text).not.toContain('{{')
        expect(text).not.toContain('$t(')
      }
    },
  )

  it('also words ORDER_OLDER_THAN_HISTORY in Greek when returned by cancelDelivery', async () => {
    const error = await olderThanHistoryRefusal(30, 'MANY', () => cancelDelivery('del-old', 'RESTAURANT'))
    expect(serverMessage(error, createI18n('el'))).toBe(
      'Η παραγγελία είναι παλαιότερη από 30 ημέρες. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    )
  })

  it('falls back to the server English sentence for an unknown future error code', async () => {
    const error = await partnerRefusal(() => fetchPartnerDelivery('del-future'), {
      code: 'FUTURE_HISTORY_RULE',
      message: 'This order is archived.',
      statusCode: 404,
    })
    expect(serverMessage(error, createI18n('el'))).toBe('This order is archived.')
  })

  it('returns undefined when the server answers 500 with no restaurant-facing words', async () => {
    const error = await partnerRefusal(() => fetchPartnerDelivery('del-500'), {
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      statusCode: 500,
    })
    expect(serverMessage(error, createI18n('el'))).toBeUndefined()
  })
})
