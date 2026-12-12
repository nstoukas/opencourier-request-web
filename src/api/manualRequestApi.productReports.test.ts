// Row 247: fetchDeliveryProductReports reads GET deliveries/<id>/product-reports
// through manualRequestFetch (the same-origin partner proxy, never holding a credential).
import { fetchDeliveryProductReports } from './manualRequestApi'
import { onPartnerUnauthorized } from './partnerSessionEvents'
import { PartnerProductReportDto } from '../modules/manual-request/types'

describe('fetchDeliveryProductReports (row 247)', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  const sampleReports: PartnerProductReportDto[] = [
    {
      id: 'rep-1',
      kind: 'WRONG_ITEM',
      itemName: 'Pita Gyros',
      note: 'Sent chicken instead of pork',
      createdAt: '2026-12-11T20:30:00.000Z',
      resolved: true,
      resolvedAt: '2026-12-11T21:00:00.000Z',
    },
    {
      id: 'rep-2',
      kind: 'MISSING_ITEM',
      itemName: null,
      note: 'Napkins missing',
      createdAt: '2026-12-11T19:15:00.000Z',
      resolved: false,
      resolvedAt: null,
    },
  ]

  it('GETs /api/partner-proxy/deliveries/<id>/product-reports with same-origin credentials and unwraps result', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: jest.fn().mockResolvedValue(JSON.stringify({ result: sampleReports })),
    } as unknown as Response)

    const reports = await fetchDeliveryProductReports('del-247')

    expect(global.fetch).toHaveBeenCalledTimes(1)
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0]
    expect(url).toBe('/api/partner-proxy/deliveries/del-247/product-reports')
    // No method override means GET, and no body is sent
    expect(init.method).toBeUndefined()
    expect(init.body).toBeUndefined()
    // Browser never holds credentials: relies only on same-origin httpOnly session cookie
    expect(init.credentials).toBe('same-origin')
    expect(init.headers['Authorization']).toBeUndefined()
    expect(init.headers['x-api-key']).toBeUndefined()
    expect(reports).toEqual(sampleReports)
  })

  it('returns an unwrapped plain array when the proxy responds without a result envelope', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      text: jest.fn().mockResolvedValue(JSON.stringify(sampleReports)),
    } as unknown as Response)

    const reports = await fetchDeliveryProductReports('del-plain')
    expect(reports).toEqual(sampleReports)
  })

  it('rejects with the server message when the backend refuses the read', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
      json: jest.fn().mockResolvedValue({
        error: true,
        result: [{ message: 'Delivery not found', statusCode: 404 }],
      }),
    } as unknown as Response)

    await expect(fetchDeliveryProductReports('del-missing')).rejects.toThrow('Delivery not found')
  })

  it('notifies partner unauthorized listeners when the proxy returns 401', async () => {
    const onUnauthorized = jest.fn()
    const unsubscribe = onPartnerUnauthorized(onUnauthorized)

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: jest.fn().mockResolvedValue({ message: 'Unauthorized' }),
    } as unknown as Response)

    try {
      await expect(fetchDeliveryProductReports('del-unauth')).rejects.toThrow('Unauthorized')
      expect(onUnauthorized).toHaveBeenCalledTimes(1)
    } finally {
      unsubscribe()
    }
  })

  it('rejects when fetch itself fails (network outage)', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('Failed to fetch'))

    await expect(fetchDeliveryProductReports('del-offline')).rejects.toThrow('Failed to fetch')
  })
})
