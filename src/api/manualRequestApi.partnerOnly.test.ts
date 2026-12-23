// Row 314: the app talks to the restaurant's (partner) API only, whatever the old mode variable says.
import { act, renderHook, waitFor } from '@testing-library/react'
import {
  cancelDelivery,
  createDelivery,
  requestQuote,
  useCancelManualRequestDeliveryMutation,
  useGetManualRequestDeliveryQuery,
  useListManualRequestDeliveriesQuery,
  usePartnerProfileQuery,
  useUpdateManualRequestDeliveryMutation,
} from './manualRequestApi'
import { ManualRequestDeliveryInput, ManualRequestPackageSize } from '../modules/manual-request/types'

const VARIABLE = 'NEXT_PUBLIC_MANUAL_REQUEST_API_MODE'

const input: ManualRequestDeliveryInput = {
  quoteId: 'quote-1',
  idempotencyKey: 'key-1',
  pickupName: 'Nosh',
  pickupPhoneNumber: '+302421012345',
  pickupBusinessName: 'Nosh',
  pickupAddress: { streetAddress: ['Ermou 120'], city: 'Volos', state: 'Thessaly', zipCode: '38221', countryCode: 'GR' },
  pickupLatitude: 39.3628,
  pickupLongitude: 22.9435,
  dropoffName: 'Vassilis Spanoulis',
  dropoffPhoneNumber: '+306911223344',
  dropoffAddress: { streetAddress: ['Iasonos 80'], city: 'Volos', state: 'Thessaly', zipCode: '38221', countryCode: 'GR' },
  dropoffLatitude: 39.361,
  dropoffLongitude: 22.942,
  orderTotalValue: 0,
  boxSize: ManualRequestPackageSize.SMALL,
}

describe.each([
  ["set to 'admin'", 'admin'],
  ['unset', undefined],
])('row 314: the calls with the old mode variable %s', (_name, mode) => {
  const originalFetch = global.fetch
  const originalMode = process.env[VARIABLE]

  beforeEach(() => {
    if (mode === undefined) delete process.env[VARIABLE]
    else process.env[VARIABLE] = mode
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: jest.fn().mockResolvedValue(JSON.stringify({ result: { id: 'del-1', status: 'ACCEPTED' } })),
    } as any)
  })

  afterEach(() => {
    if (originalMode === undefined) delete process.env[VARIABLE]
    else process.env[VARIABLE] = originalMode
    global.fetch = originalFetch
  })

  const calls = () =>
    (global.fetch as jest.Mock).mock.calls.map(([url, init]) => ({
      url: String(url),
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(init.body) : undefined,
    }))

  it('a price goes to /delivery-quotes in the partner shape', async () => {
    await requestQuote(input)

    expect(calls()).toHaveLength(1)
    expect(calls()[0]).toMatchObject({ url: '/api/partner-proxy/delivery-quotes', method: 'POST' })
    // The partner body carries no idempotency key on a quote, and no pickup: the backend takes it from the account.
    expect(calls()[0].body).not.toHaveProperty('idempotencyKey')
    expect(calls()[0].body).not.toHaveProperty('pickupName')
  })

  it('an order goes to /deliveries in the partner shape', async () => {
    await createDelivery(input)

    expect(calls()).toHaveLength(1)
    expect(calls()[0]).toMatchObject({ url: '/api/partner-proxy/deliveries', method: 'POST' })
    expect(calls()[0].body).toMatchObject({ quoteId: 'quote-1', idempotencyKey: 'key-1' })
  })

  it('one order is read from /deliveries/:id', async () => {
    const { result } = renderHook(() => useGetManualRequestDeliveryQuery('del-1'))

    await waitFor(() => expect(result.current.data).toMatchObject({ id: 'del-1' }))
    expect(calls()[0]).toMatchObject({ url: '/api/partner-proxy/deliveries/del-1', method: 'GET' })
  })

  it('a cancel goes to /deliveries/:id/cancel saying who cancelled, by function and by hook', async () => {
    await cancelDelivery('del-1', 'CUSTOMER')
    const { result } = renderHook(() => useCancelManualRequestDeliveryMutation())
    await act(async () => {
      await result.current[0]({ deliveryId: 'del-1', cancelledBy: 'RESTAURANT' })
    })

    expect(calls()).toEqual([
      { url: '/api/partner-proxy/deliveries/del-1/cancel', method: 'POST', body: { cancelledBy: 'CUSTOMER' } },
      { url: '/api/partner-proxy/deliveries/del-1/cancel', method: 'POST', body: { cancelledBy: 'RESTAURANT' } },
    ])
  })

  it('an edit, the order list and the profile are not refused', async () => {
    const edit = renderHook(() => useUpdateManualRequestDeliveryMutation())
    await act(async () => {
      await edit.result.current[0]({ deliveryId: 'del-1', dropoffNotes: 'Side door' })
    })
    renderHook(() => useListManualRequestDeliveriesQuery())
    renderHook(() => usePartnerProfileQuery())

    await waitFor(() =>
      expect(calls().map((call) => `${call.method} ${call.url}`)).toEqual(
        expect.arrayContaining([
          'POST /api/partner-proxy/deliveries/del-1',
          'GET /api/partner-proxy/deliveries',
          'GET /api/partner-proxy/partner/profile',
        ]),
      ),
    )
  })
})
