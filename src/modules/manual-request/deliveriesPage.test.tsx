import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react'
import DeliveriesPage from '../../pages/manual-request/deliveries/index'
import { Toaster } from '../../admin-web-components'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import { TOO_MANY_REQUESTS_CODE } from '../../i18n/serverText'
import { usePartnerSession } from '../../hooks/usePartnerSession'
import {
  fetchPartnerDelivery,
  delayDeliveryReady,
  markDeliveryFoodReady,
  useListManualRequestDeliveriesQuery,
  useUpdateManualRequestDeliveryMutation,
  useCancelManualRequestDeliveryMutation,
  useWaitRecordQuery,
} from '../../api/manualRequestApi'

// Mock next/head
// The code itself; the View link says it too, for a screen reader.
const ORDER_CODE = '[data-testid="order-code"]'
import { answeringAsAsked } from '../../test-utils/listAnswer'

let mockQuery: Record<string, string> = {}

// My Orders reads its tab from the address (spec 0097): the bare one is In progress.
jest.mock('next/router', () => ({ useRouter: () => ({ query: mockQuery, pathname: '/manual-request/deliveries' }) }))
jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))

// Mock next/link
jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
}))

// Mock custom hooks
jest.mock('../../hooks/usePartnerSession', () => ({
  usePartnerSession: jest.fn(),
}))

jest.mock('../../api/manualRequestApi', () => ({
  fetchPartnerDelivery: jest.fn(),
  delayDeliveryReady: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
  useListManualRequestDeliveriesQuery: jest.fn(),
  useUpdateManualRequestDeliveryMutation: jest.fn(),
  useCancelManualRequestDeliveryMutation: jest.fn(),
  useWaitRecordQuery: jest.fn(),
}))

describe('DeliveriesPage (/manual-request/deliveries/index.tsx)', () => {
  const mockCancel = jest.fn()
  const mockRefetch = jest.fn()

  beforeEach(() => {
    jest.resetAllMocks()
    mockQuery = {}
    ;(useUpdateManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(useCancelManualRequestDeliveryMutation as jest.Mock).mockReturnValue([mockCancel, { isLoading: false }])
    ;(useWaitRecordQuery as jest.Mock).mockReturnValue({ data: undefined, error: undefined, isLoading: false, refetch: jest.fn() })
  })

  it('shows grey blocks, not a list or the empty words, while the first answer is on its way (spec 0096, AC-3)', () => {
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: undefined,
      isLoading: true,
      error: undefined,
      refetch: mockRefetch,
    }))

    render(<DeliveriesPage />)

    // "Loading" is said once, in a status a screen reader hears; the blocks themselves are hidden from it.
    expect(screen.getAllByText('Loading')).toHaveLength(1)
    expect(screen.getByText('Loading').closest('[role="status"]')).toHaveTextContent(/^Loading$/)
    const blocks = screen.getByTestId('page-loading').querySelector('[aria-hidden="true"]') as HTMLElement
    expect(blocks.children.length).toBeGreaterThan(0)
    expect(blocks).toHaveTextContent('')
    expect(screen.queryByText('Nothing in progress')).not.toBeInTheDocument()
    expect(useListManualRequestDeliveriesQuery).toHaveBeenCalledWith({
      state: 'open',
      search: '',
      page: 1,
      perPage: 20,
    })
  })

  it('renders My Orders description with historyDays ("30 days" and singular "1 day"), and nothing when missing, on Finished (spec 0017, AC-4; spec 0097, AC-16)', () => {
    mockQuery = { show: 'finished' }

    // Case 1: historyDays = 30
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [],
        pagination: { currentPage: 1, totalPages: 1 },
        historyDays: 30,
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))

    const { rerender } = render(<DeliveriesPage />)
    expect(
      screen.getByText('Your orders from the last 30 days')
    ).toBeInTheDocument()

    // Case 2: historyDays = 1 (singular "1 day")
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [],
        pagination: { currentPage: 1, totalPages: 1 },
        historyDays: 1,
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))

    rerender(<DeliveriesPage />)
    expect(
      screen.getByText('Your orders from the last 1 day')
    ).toBeInTheDocument()

    // Case 3: historyDays missing / undefined
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [],
        pagination: { currentPage: 1, totalPages: 1 },
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))

    // Another page load with no period at all: no sentence about it.
    cleanup()
    render(<DeliveriesPage />)
    expect(screen.queryByText(/Your orders from the last/)).not.toBeInTheDocument()
  })

  it('renders My Orders heading and all deliveries returned from partner API query, with no sign in link branch', () => {
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [
          {
            id: 'del-001',
            status: 'ACCEPTED',
            orderReference: 'ORD-999',
            totalCost: 500,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T10:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer A', city: 'Volos' },
          },
          {
            id: 'del-002',
            status: 'IN_TRANSIT',
            orderReference: 'ORD-1000',
            totalCost: 750,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T11:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer B', city: 'Volos' },
          },
        ],
        pagination: { currentPage: 1, totalPages: 1 },
        historyDays: 30,
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))

    render(<DeliveriesPage />)

    expect(screen.getByRole('heading', { name: 'My Orders' })).toBeInTheDocument()
    expect(useListManualRequestDeliveriesQuery).toHaveBeenCalledWith({
      state: 'open',
      search: '',
      page: 1,
      perPage: 20,
    })

    // Case 14 assertion: Both deliveries render (nothing filtered in browser)
    // Row 241: each card shows its 6-character order code (#el-001, #el-002), never the full internal id,
    // and the restaurant's own reference on its own labelled line.
    expect(screen.getByText('#el-001', { selector: ORDER_CODE })).toBeInTheDocument()
    expect(screen.queryByText('del-001')).not.toBeInTheDocument()
    expect(screen.getByText('Your reference: ORD-999')).toBeInTheDocument()
    expect(screen.getByText('#el-002', { selector: ORDER_CODE })).toBeInTheDocument()
    expect(screen.queryByText('del-002')).not.toBeInTheDocument()
    expect(screen.getByText('Your reference: ORD-1000')).toBeInTheDocument()
    expect(screen.getByText('Customer A')).toBeInTheDocument()
    expect(screen.getByText('Customer B')).toBeInTheDocument()

    // Spec 0017 AC-5: No sign-in link branch
    expect(screen.queryByText(/Please sign in/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /sign in/i })).not.toBeInTheDocument()
  })

  it('renders WaitRecordCard ("Your record") on My Orders (spec 0030, AC-8)', () => {
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [],
        pagination: { currentPage: 1, totalPages: 1 },
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))
    ;(useWaitRecordQuery as jest.Mock).mockReturnValue({
      data: {
        days: 30,
        orderCount: 15,
        waitSamples: 14,
        averageWaitMinutes: 3.5,
        lateShare: 0.1,
        prepSamples: 15,
        medianPrepMinutes: 16,
        usualPrepMinutes: 15,
      },
      error: undefined,
      isLoading: false,
      refetch: jest.fn(),
    })

    render(<DeliveriesPage />)

    expect(screen.getByTestId('wait-record')).toBeInTheDocument()
    expect(screen.getByText('Your record')).toBeInTheDocument()
    expect(screen.getByText('3.5 min on average')).toBeInTheDocument()
    expect(screen.getByText('10%')).toBeInTheDocument()
    expect(screen.getByText('16 min')).toBeInTheDocument()
  })

  it('a failed poll keeps the list on screen and shows "Could not refresh the list just now..." (spec 0017, AC-4)', () => {
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [
          {
            id: 'del-001',
            status: 'ACCEPTED',
            orderReference: 'ORD-999',
            totalCost: 500,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T10:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer A', city: 'Volos' },
          },
        ],
        pagination: { currentPage: 1, totalPages: 1 },
        historyDays: 30,
      },
      isLoading: false,
      error: new Error('Network error on poll'),
      refetch: mockRefetch,
    }))

    render(<DeliveriesPage />)

    // List is kept on screen
    expect(screen.getByText('#el-001', { selector: ORDER_CODE })).toBeInTheDocument()
    expect(screen.getByText('Your reference: ORD-999')).toBeInTheDocument()

    // Refresh failure notice is shown with role="status"
    const notice = screen.getByText(/Could not refresh/).closest('[role="status"]') as HTMLElement
    expect(notice).toHaveTextContent('Could not refresh the list just now. It tries again in 30 seconds.')
  })

  it('renders statuses through StatusBadge for terminal statuses (DROPPED_OFF and CANCELED)', () => {
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      isLoading: false,
    })
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [
          {
            id: 'del-completed',
            status: 'DROPPED_OFF',
            orderReference: 'ORD-DONE',
            totalCost: 1200,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T12:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer C', city: 'Volos' },
          },
          {
            id: 'del-canceled',
            status: 'CANCELED',
            orderReference: 'ORD-CANCEL',
            totalCost: 800,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T13:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer D', city: 'Volos' },
          },
        ],
        pagination: { currentPage: 1, totalPages: 1 },
      },
      isLoading: false,
      error: undefined,
      refetch: jest.fn(),
    }))

    const { container } = render(<DeliveriesPage />)

    // Verify DROPPED_OFF renders as "Delivered" on default variant (bg-primary)
    expect(screen.getByText('Delivered')).toBeInTheDocument()
    const droppedOffBadge = container.querySelector('[data-status="DROPPED_OFF"]')
    expect(droppedOffBadge).toBeInTheDocument()
    expect(droppedOffBadge).toHaveClass('bg-primary')
    expect(screen.queryByText('DROPPED_OFF')).not.toBeInTheDocument()

    // Verify CANCELED renders as "Cancelled" on destructive variant (bg-destructive)
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
    const canceledBadge = container.querySelector('[data-status="CANCELED"]')
    expect(canceledBadge).toBeInTheDocument()
    expect(canceledBadge).toHaveClass('bg-destructive')
    expect(screen.queryByText('CANCELED')).not.toBeInTheDocument()

    // Terminal statuses must not render a Cancel button
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
  })

  it('clicking Cancel does NOT cancel at once but opens dialog, and Keep it closes without cancelling', async () => {
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      isLoading: false,
    })
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [
          {
            id: 'del-001',
            status: 'ACCEPTED',
            orderReference: 'ORD-999',
            totalCost: 500,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T10:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer A', city: 'Volos' },
          },
        ],
        pagination: { currentPage: 1, totalPages: 1 },
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))

    render(<DeliveriesPage />)

    const cancelBtn = screen.getByRole('button', { name: 'Cancel' })
    expect(cancelBtn).toBeInTheDocument()

    // 1. Clicking Cancel does NOT cancel at once (no request until dialog confirm)
    fireEvent.click(cancelBtn)
    expect(mockCancel).not.toHaveBeenCalled()

    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByText('Cancel this delivery?')).toBeInTheDocument()

    // 2. Keep it dismisses dialog without cancelling
    const keepBtn = within(dialog).getByRole('button', { name: 'Keep it' })
    fireEvent.click(keepBtn)

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
    expect(mockCancel).not.toHaveBeenCalled()
    expect(mockRefetch).not.toHaveBeenCalled()
  })

  it('confirming cancellation in dialog cancels, updates status message and refreshes', async () => {
    mockCancel.mockResolvedValueOnce({ id: 'del-001', status: 'CANCELED' })
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      isLoading: false,
    })
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [
          {
            id: 'del-001',
            status: 'ACCEPTED',
            orderReference: 'ORD-999',
            totalCost: 500,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T10:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer A', city: 'Volos' },
          },
        ],
        pagination: { currentPage: 1, totalPages: 1 },
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))

    render(
      <>
        <DeliveriesPage />
        <Toaster />
      </>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    const dialog = screen.getByRole('alertdialog')

    // Confirm with default RESTAURANT selection
    const confirmBtn = within(dialog).getByRole('button', { name: /Cancel delivery/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(mockCancel).toHaveBeenCalledWith({
        deliveryId: 'del-001',
        cancelledBy: 'RESTAURANT',
      })
      expect(mockRefetch).toHaveBeenCalled()
      // The toast (the Toaster also copies it into a live region, so it can be found twice).
      expect(screen.getAllByText('Delivery cancelled.').length).toBeGreaterThan(0)
    })

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
  })

  it('allows choosing customer cancellation and confirms with CUSTOMER', async () => {
    mockCancel.mockResolvedValueOnce({ id: 'del-001', status: 'CANCELED' })
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      isLoading: false,
    })
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [
          {
            id: 'del-001',
            status: 'ACCEPTED',
            orderReference: 'ORD-999',
            totalCost: 500,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T10:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer A', city: 'Volos' },
          },
        ],
        pagination: { currentPage: 1, totalPages: 1 },
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))

    render(<DeliveriesPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    const dialog = screen.getByRole('alertdialog')

    // Select CUSTOMER option
    fireEvent.click(within(dialog).getByLabelText('The customer asked to cancel'))

    const confirmBtn = within(dialog).getByRole('button', { name: /Cancel delivery/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(mockCancel).toHaveBeenCalledWith({
        deliveryId: 'del-001',
        cancelledBy: 'CUSTOMER',
      })
      expect(mockRefetch).toHaveBeenCalled()
    })
  })

  it('does not render Cancel button for FAILED terminal status', () => {
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      isLoading: false,
    })
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [
          {
            id: 'del-failed',
            status: 'FAILED',
            orderReference: 'ORD-FAIL',
            totalCost: 500,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T10:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer X', city: 'Volos' },
          },
        ],
        pagination: { currentPage: 1, totalPages: 1 },
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))

    render(<DeliveriesPage />)

    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
  })

  describe('spec 0023 (AC-8): ready time on My Orders, and the edit dialog', () => {
    const card = (fields: Record<string, unknown>) => ({
      id: 'del-ready-1',
      status: 'ACCEPTED',
      orderReference: 'ORD-R1',
      totalCost: 500,
      currencyCode: 'EUR',
      // Row 248: placed time relative to now so the 3-hour delay guard keeps +5/+10/+15 visible.
      createdAt: new Date(Date.now() - 10 * 60_000).toISOString(),
      pickupReadyAt: '2026-11-03T12:15:00Z',
      readyAt: '2026-11-03T12:32:00Z',
      foodReadyAt: null,
      pickup: { pickupName: 'Nosh', city: 'Volos' },
      dropoff: { dropoffName: 'Customer R', city: 'Volos' },
      ...fields,
    })

    function listOf(...deliveries: Record<string, unknown>[]) {
      ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
        data: { data: deliveries, pagination: { currentPage: 1, totalPages: 1 } },
        isLoading: false,
        error: undefined,
        refetch: mockRefetch,
      }))
    }

    function cardOf(orderReference: string): HTMLElement {
      // The card is the nearest ancestor holding both the reference line and the ready controls.
      let node: HTMLElement | null = screen.getByText(`Your reference: ${orderReference}`)
      while (node && !node.querySelector('[data-testid="ready-controls"]')) node = node.parentElement
      if (!node) throw new Error(`no card with ready controls for ${orderReference}`)
      return node
    }

    it('each card shows its own ready line: buttons before pickup, "Food ready at" once marked, none after pickup', () => {
      listOf(
        card({ id: 'del-a', orderReference: 'ORD-A' }),
        card({ id: 'del-b', orderReference: 'ORD-B', foodReadyAt: '2026-11-03T12:30:00Z' }),
        card({ id: 'del-c', orderReference: 'ORD-C', status: 'ON_THE_WAY' }),
      )

      render(<DeliveriesPage />)

      const a = cardOf('ORD-A')
      expect(within(a).getByText('Ready at 14:32')).toBeInTheDocument()
      for (const name of ['+5', '+10', '+15', 'Food ready']) {
        expect(within(a).getByRole('button', { name })).toBeEnabled()
      }

      const b = cardOf('ORD-B')
      expect(within(b).getByText('Food ready at 14:30')).toBeInTheDocument()
      expect(within(b).queryByRole('button', { name: '+10' })).not.toBeInTheDocument()
      expect(within(b).queryByRole('button', { name: 'Food ready' })).not.toBeInTheDocument()

      const c = cardOf('ORD-C')
      expect(within(c).queryByRole('button', { name: '+10' })).not.toBeInTheDocument()
      expect(within(c).queryByRole('button', { name: 'Food ready' })).not.toBeInTheDocument()
    })

    it('+10 on a card sends that order\'s id and readyAt, shows the answer at once, then asks for the list again', async () => {
      listOf(card({ id: 'del-a', orderReference: 'ORD-A' }), card({ id: 'del-b', orderReference: 'ORD-B' }))
      ;(delayDeliveryReady as jest.Mock).mockResolvedValue({
        id: 'del-b',
        status: 'ACCEPTED',
        readyAt: '2026-11-03T12:42:00Z',
        foodReadyAt: null,
      })

      render(<DeliveriesPage />)

      fireEvent.click(within(cardOf('ORD-B')).getByRole('button', { name: '+10' }))

      expect(delayDeliveryReady).toHaveBeenCalledWith('del-b', 10, '2026-11-03T12:32:00Z')
      expect(await within(cardOf('ORD-B')).findByText('Ready at 14:42')).toBeInTheDocument()
      // The other card is untouched.
      expect(within(cardOf('ORD-A')).getByText('Ready at 14:32')).toBeInTheDocument()
      await waitFor(() => expect(mockRefetch).toHaveBeenCalledTimes(1))
    })

    it('Food ready on a card calls markDeliveryFoodReady with that order\'s id', async () => {
      listOf(card({ id: 'del-a', orderReference: 'ORD-A' }))
      ;(markDeliveryFoodReady as jest.Mock).mockResolvedValue({
        id: 'del-a',
        status: 'ACCEPTED',
        readyAt: '2026-11-03T12:32:00Z',
        foodReadyAt: '2026-11-03T12:30:00Z',
      })

      render(<DeliveriesPage />)

      fireEvent.click(within(cardOf('ORD-A')).getByRole('button', { name: 'Food ready' }))

      expect(markDeliveryFoodReady).toHaveBeenCalledWith('del-a')
      expect(await within(cardOf('ORD-A')).findByText('Food ready at 14:30')).toBeInTheDocument()
    })

    it('row 248: passes createdAt to ReadyControls so a card over 3 hours old hides delay buttons and shows the limit line', () => {
      listOf(card({ id: 'del-old', orderReference: 'ORD-OLD', createdAt: new Date(Date.now() - 185 * 60_000).toISOString() }))

      render(<DeliveriesPage />)

      const oldCard = cardOf('ORD-OLD')
      expect(within(oldCard).queryByRole('button', { name: '+5' })).not.toBeInTheDocument()
      expect(within(oldCard).queryByRole('button', { name: '+10' })).not.toBeInTheDocument()
      expect(within(oldCard).queryByRole('button', { name: '+15' })).not.toBeInTheDocument()
      expect(within(oldCard).getByRole('button', { name: 'Food ready' })).toBeEnabled()
      expect(within(oldCard).getByText('Ready time: at most 3 hours after the order.')).toBeInTheDocument()
    })

    async function openEditDialog(stored: Record<string, unknown>) {
      listOf(card({ id: 'del-edit', orderReference: 'ORD-EDIT' }))
      ;(fetchPartnerDelivery as jest.Mock).mockResolvedValue(
        card({
          id: 'del-edit',
          orderReference: 'ORD-EDIT',
          pickupDeadlineAt: '2026-11-03T13:00:00Z',
          dropoffReadyAt: null,
          dropoffDeadlineAt: '2026-11-03T14:00:00Z',
          pickup: { pickupName: 'Nosh', city: 'Volos', pickupNotes: '' },
          dropoff: { dropoffName: 'Customer R', city: 'Volos', dropoffNotes: '', latitude: 39.36, longitude: 22.94 },
          ...stored,
        }),
      )
      render(<DeliveriesPage />)
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
      return screen.findByRole('dialog')
    }

    it('the edit dialog offers no pickup "Ready At" field (the asked drop off time stays, by that name)', async () => {
      const dialog = await openEditDialog({ dropoffReadyAt: '2026-11-03T13:30:00Z' })

      expect(dialog.querySelector('#edit-pickup-ready')).toBeNull()
      // Spec 0096 (AC-23): it never moves the ready promise, so it is not called "Ready At".
      expect(within(dialog).queryByText(/Ready At/)).not.toBeInTheDocument()
      expect(within(dialog).getByLabelText('Drop off time asked')).toHaveAttribute('id', 'edit-dropoff-ready')
      expect(within(dialog).getByLabelText('Pickup deadline', { selector: '#edit-pickup-deadline' })).toBeInTheDocument()
    })

    it('Save leaves out pickupReadyAt when a ready time was stored (the edit never moves the ready time)', async () => {
      // The restaurants' browsers run on Athens time; pin it so the result does not depend on the
      // machine running the test. Node reads process.env.TZ again whenever it is assigned.
      const originalTz = process.env.TZ
      process.env.TZ = 'Europe/Athens'
      try {
        const mockUpdate = jest.fn().mockResolvedValue({})
        ;(useUpdateManualRequestDeliveryMutation as jest.Mock).mockReturnValue([mockUpdate, { isLoading: false }])

        // As the form stores it: Get price time plus the chosen minutes, seconds included.
        const stored = '2026-11-03T12:15:42.123Z'
        const dialog = await openEditDialog({ pickupReadyAt: stored })
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1))
        const sent = mockUpdate.mock.calls[0][0]
        expect(sent.deliveryId).toBe('del-edit')
        // Decision 168.2 (spec 0023, decision 21.9): the edit dialog never sends pickupReadyAt,
        // so the ready time cannot move through an edit (it moves only by audited buttons).
        expect('pickupReadyAt' in sent).toBe(false)
        expect(sent.pickupReadyAt).toBeUndefined()
      } finally {
        if (originalTz === undefined) delete process.env.TZ
        else process.env.TZ = originalTz
      }
    })

    it('Save leaves out pickupReadyAt when none was stored (the edit never moves the ready time)', async () => {
      const mockUpdate = jest.fn().mockResolvedValue({})
      ;(useUpdateManualRequestDeliveryMutation as jest.Mock).mockReturnValue([mockUpdate, { isLoading: false }])

      const dialog = await openEditDialog({ pickupReadyAt: null })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1))
      const sent = mockUpdate.mock.calls[0][0]
      expect(sent.deliveryId).toBe('del-edit')
      // Decision 168.2: the update input has no pickupReadyAt key, whether a ready time was stored or not.
      expect('pickupReadyAt' in sent).toBe(false)
      expect(sent.pickupReadyAt).toBeUndefined()
    })
  })

  it('renders "Ακύρωση" (orders.cancel, not common.cancel "Άκυρο") on the row cancel button in Greek (Finding 2, decision 47.14)', () => {
    ;(usePartnerSession as jest.Mock).mockReturnValue({
      isSignedIn: true,
      isLoading: false,
    })
    ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
      data: {
        data: [
          {
            id: 'del-001',
            status: 'ACCEPTED',
            orderReference: 'ORD-999',
            totalCost: 500,
            currencyCode: 'EUR',
            createdAt: '2026-07-29T10:00:00Z',
            pickup: { pickupName: 'Nosh', city: 'Volos' },
            dropoff: { dropoffName: 'Customer A', city: 'Volos' },
          },
        ],
        pagination: { currentPage: 1, totalPages: 1 },
      },
      isLoading: false,
      error: undefined,
      refetch: mockRefetch,
    }))

    const i18n = createI18n('el')
    render(
      <I18nextProvider i18n={i18n}>
        <DeliveriesPage />
      </I18nextProvider>,
    )

    // Row action button must be "Ακύρωση", NOT "Άκυρο"
    const cancelBtn = screen.getByRole('button', { name: 'Ακύρωση' })
    expect(cancelBtn).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Άκυρο' })).not.toBeInTheDocument()

    // Clicking it opens the cancel dialog
    fireEvent.click(cancelBtn)
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  describe('429 rate-limit handling on edit and cancel (spec 0065, AC-6)', () => {
    const sampleOrder = {
      id: 'del-429',
      status: 'ACCEPTED',
      orderReference: 'ORD-429',
      totalCost: 500,
      currencyCode: 'EUR',
      createdAt: '2026-07-29T10:00:00Z',
      pickup: { pickupName: 'Nosh', city: 'Volos', pickupNotes: '' },
      dropoff: { dropoffName: 'Customer A', city: 'Volos', dropoffNotes: '' },
    }

    function makeTooManyRequestsError() {
      return Object.assign(new Error('ThrottlerException: Too Many Requests'), {
        statusCode: 429,
        code: TOO_MANY_REQUESTS_CODE,
      })
    }

    beforeEach(() => {
      ;(usePartnerSession as jest.Mock).mockReturnValue({
        isSignedIn: true,
        isLoading: false,
      })
      ;(useListManualRequestDeliveriesQuery as jest.Mock).mockImplementation(answeringAsAsked({
        data: {
          data: [sampleOrder],
          pagination: { currentPage: 1, totalPages: 1 },
          historyDays: 30,
        },
        isLoading: false,
        error: undefined,
        refetch: mockRefetch,
      }))
    })

    it('shows common.tooManyRequests when opening Edit fails with 429', async () => {
      ;(fetchPartnerDelivery as jest.Mock).mockRejectedValueOnce(makeTooManyRequestsError())

      render(<DeliveriesPage />)

      fireEvent.click(screen.getByRole('button', { name: 'Edit' }))

      expect(
        await screen.findByText('Too many requests. Wait a minute and try again.'),
      ).toBeInTheDocument()
      expect(screen.queryByText(/ThrottlerException/)).not.toBeInTheDocument()
      expect(screen.queryByText('Failed to load delivery details.')).not.toBeInTheDocument()
    })

    it('shows common.tooManyRequests when saving Edit fails with 429 and keeps typed changes', async () => {
      const mockUpdate = jest.fn().mockRejectedValueOnce(makeTooManyRequestsError())
      ;(useUpdateManualRequestDeliveryMutation as jest.Mock).mockReturnValue([mockUpdate, { isLoading: false }])
      ;(fetchPartnerDelivery as jest.Mock).mockResolvedValueOnce(sampleOrder)

      render(<DeliveriesPage />)

      fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
      const dialog = await screen.findByRole('dialog')

      const refInput = within(dialog).getByLabelText('Your reference') as HTMLInputElement
      fireEvent.change(refInput, { target: { value: 'ORD-429-EDITED' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))

      expect(
        await within(dialog).findByText('Too many requests. Wait a minute and try again.'),
      ).toBeInTheDocument()
      expect(within(dialog).queryByText(/ThrottlerException/)).not.toBeInTheDocument()
      expect(refInput.value).toBe('ORD-429-EDITED')
    })

    it('shows common.tooManyRequests when confirming Cancel fails with 429', async () => {
      mockCancel.mockRejectedValueOnce(makeTooManyRequestsError())

      render(<DeliveriesPage />)

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      const dialog = screen.getByRole('alertdialog')

      fireEvent.click(within(dialog).getByRole('button', { name: /Cancel delivery/i }))

      const alert = await within(dialog).findByRole('alert')
      expect(alert).toHaveTextContent('Too many requests. Wait a minute and try again.')
      expect(alert).not.toHaveTextContent('ThrottlerException')
      expect(mockRefetch).not.toHaveBeenCalled()
    })
  })
})
