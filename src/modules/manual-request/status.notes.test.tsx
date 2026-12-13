import React from 'react'
import '@testing-library/jest-dom'
import { render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import { useGetManualRequestDeliveryQuery, useCancelManualRequestDeliveryMutation } from '../../api/manualRequestApi'
import { getManualRequestApiMode } from '../../utils/manualRequestAuth'
import { createI18n } from '../../i18n/createI18n'

// Row 235: the order page keeps a note's line breaks. The restaurant's note box takes Enter, and the note
// stored for admin is two lines ("Floor: 3 · Doorbell: Papadopoulou", then the note); before the fix the page
// drew them run together on one line. JSDOM draws no CSS, so these tests pin that each note reaches its value
// cell with the line break intact, under the right label in both languages, in a cell that keeps line breaks.

const mockRouter = { query: { deliveryId: 'del-notes-235' } as Record<string, any> }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))

jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}))

jest.mock('../../api/manualRequestApi', () => ({
  useGetManualRequestDeliveryQuery: jest.fn(),
  useCancelManualRequestDeliveryMutation: jest.fn(),
  delayDeliveryReady: jest.fn(),
  markDeliveryFoodReady: jest.fn(),
}))

jest.mock('../../utils/manualRequestAuth', () => ({ getManualRequestApiMode: jest.fn() }))

jest.mock('../complaints/RiderComplaintSection', () => ({ RiderComplaintSection: () => null }))

// The two shapes the order form stores for admin (composeAdminNote), shared with orderForm.test.ts,
// DetailList.test.tsx and the courier app's jobCard tests.
const ADMIN_LINE = 'Floor: 3 · Doorbell: Papadopoulou'
const ADMIN_LINE_AND_NOTE = `${ADMIN_LINE}\nRing twice`
const SELLER_NOTE = 'Ring twice\nBlue door, second bell'

const i18nEn = createI18n('en')
const i18nEl = createI18n('el')

function partnerOrder(dropoffNotes: string) {
  return {
    data: {
      id: 'del-notes-235',
      status: 'ACCEPTED',
      createdAt: '2026-12-13T10:00:00Z',
      pickup: { pickupName: 'Nosh', addressLine1: 'Ermou 10', city: 'Volos' },
      dropoff: {
        dropoffName: 'Elena K.',
        dropoffPhoneNumber: '+306912345678',
        dropoffFloor: '3',
        dropoffDoorbell: 'Papadopoulou',
        dropoffNotes,
        dropoffSellerNotes: SELLER_NOTE,
        addressLine1: 'Dimitriadis 25',
        city: 'Volos',
      },
    },
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  }
}

// The value cell whose text is exactly `text`, line break included.
function valueCell(container: HTMLElement, text: string): HTMLElement {
  const cells = Array.from(container.querySelectorAll('dd')).filter((dd) => dd.textContent === text)
  expect(cells).toHaveLength(1)
  return cells[0] as HTMLElement
}

function renderIn(i18n: ReturnType<typeof createI18n>) {
  return render(
    <I18nextProvider i18n={i18n}>
      <DeliveryStatusPage />
    </I18nextProvider>
  )
}

describe('order page: notes keep their line breaks (row 235)', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    mockRouter.query = { deliveryId: 'del-notes-235' }
    ;(useCancelManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
    ;(getManualRequestApiMode as jest.Mock).mockReturnValue('partner')
  })

  it.each([
    ['en', i18nEn, 'Notes', 'Seller notes'],
    ['el', i18nEl, 'Σημειώσεις', 'Σημειώσεις καταστήματος'],
  ])(
    '(%s) the stored note and the restaurant note each keep their line break, under their own label',
    (_lang, i18n, notesLabel, sellerNotesLabel) => {
      ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue(partnerOrder(ADMIN_LINE_AND_NOTE))

      const { container } = renderIn(i18n)

      const notes = valueCell(container, 'Floor: 3 · Doorbell: Papadopoulou\nRing twice')
      expect(notes.previousElementSibling?.textContent).toBe(notesLabel)
      expect(notes).toHaveClass('whitespace-pre-line')

      const sellerNotes = valueCell(container, 'Ring twice\nBlue door, second bell')
      expect(sellerNotes.previousElementSibling?.textContent).toBe(sellerNotesLabel)
      expect(sellerNotes).toHaveClass('whitespace-pre-line')

      // Never the two lines run together, the way the page drew them before.
      expect(container.textContent).not.toContain('PapadopoulouRing twice')
      expect(container.textContent).not.toContain('Papadopoulou Ring twice')
    }
  )

  it('the floor line alone (an order with no note) shows as one line, under Notes', () => {
    ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue(partnerOrder(ADMIN_LINE))

    const { container } = renderIn(i18nEn)

    const notes = valueCell(container, 'Floor: 3 · Doorbell: Papadopoulou')
    expect(notes.previousElementSibling?.textContent).toBe('Notes')
    expect(notes).toHaveClass('whitespace-pre-line')
  })

  it.each([
    ['en', i18nEn, 'Notes'],
    ['el', i18nEl, 'Σημειώσεις'],
  ])('(%s) admin mode: the drop off note keeps its line break too', (_lang, i18n, notesLabel) => {
    ;(getManualRequestApiMode as jest.Mock).mockReturnValue('admin')
    ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue({
      data: {
        id: 'del-notes-235',
        status: 'DISPATCHED',
        pickupName: 'Nosh',
        dropoffName: 'Elena K.',
        dropoffNotes: ADMIN_LINE_AND_NOTE,
        deliverableAction: 'MEET_AT_DOOR',
        createdAt: '2026-12-13T10:00:00Z',
        updatedAt: '2026-12-13T10:05:00Z',
      },
      isLoading: false,
      error: undefined,
      refetch: jest.fn(),
    })

    const { container } = renderIn(i18n)

    const notes = valueCell(container, 'Floor: 3 · Doorbell: Papadopoulou\nRing twice')
    expect(notes.previousElementSibling?.textContent).toBe(notesLabel)
    expect(notes).toHaveClass('whitespace-pre-line')
  })
})
