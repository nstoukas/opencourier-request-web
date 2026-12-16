import { cancelDelivery } from '../api/manualRequestApi'
import { createI18n } from './createI18n'
import { serverMessage, type ServerError } from './serverText'

// Row 290: the backend answers an order this restaurant does not have with DELIVERY_NOT_FOUND and an English sentence,
// for which it has no Greek. The bodies below are the live backend's own (16 December).
async function refusal(message: string): Promise<ServerError> {
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 404,
    json: async () => ({ error: true, result: [{ code: 'DELIVERY_NOT_FOUND', message, statusCode: 404 }] }),
  })
  return cancelDelivery('del-unknown', 'RESTAURANT').then(
    () => {
      throw new Error('the cancel should have been refused')
    },
    (error) => error,
  )
}

describe('an order the restaurant does not have (row 290)', () => {
  const realFetch = global.fetch
  afterEach(() => {
    global.fetch = realFetch
  })

  it.each([
    ['en', 'This order was not found.'],
    ['el', 'Η παραγγελία δεν βρέθηκε.'],
  ] as const)('is said in the reader’s language (%s)', async (language, words) => {
    expect(serverMessage(await refusal('Delivery not found'), createI18n(language))).toBe(words)
  })

  it('leaves the older than the history period sentence, which has the same code, as the server wrote it', async () => {
    const older = 'This order is older than 30 days. The co-op can look it up for you.'
    expect(serverMessage(await refusal(older), createI18n('en'))).toBe(older)
  })
})
