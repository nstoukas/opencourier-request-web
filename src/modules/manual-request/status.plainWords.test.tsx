// Row 241: the restaurant's order page shows plain words in the restaurant's language, the order code
// without the full internal id, the reference under its own label, no technical fields, and clean notes.
import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { createI18n } from '../../i18n/createI18n'
import DeliveryStatusPage from '../../pages/manual-request/[deliveryId]/status'
import {
  useGetManualRequestDeliveryQuery,
  useCancelManualRequestDeliveryMutation,
} from '../../api/manualRequestApi'
import { composeAdminNote } from './utils/orderForm'

const FULL_DELIVERY_ID = 'cly999888777666555473tlme'
const ORDER_CODE = '#73tlme'
const QUOTE_CUID = 'cm11122233344455566677788'
const OTHER_LEG_QUOTE_CUID = 'cm99988877766655544433322'

const mockRouter = {
  query: { deliveryId: FULL_DELIVERY_ID } as Record<string, unknown>,
}

jest.mock('next/router', () => ({
  useRouter: () => mockRouter,
}))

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

jest.mock('../complaints/RiderComplaintSection', () => ({
  RiderComplaintSection: () => null,
}))

function makeDelivery(overrides: Record<string, unknown> = {}) {
  return {
    id: FULL_DELIVERY_ID,
    status: 'ACCEPTED',
    orderReference: 'ORD-12345',
    quoteId: QUOTE_CUID,
    deliveryQuoteId: 'dq-internal-999',
    idempotencyKey: 'idem-key-secret-001',
    externalId: 'ext-id-001',
    externalStoreId: 'ext-store-001',
    externalUserInfo: { internalTag: 'debug-user-json' },
    currencyCode: 'EUR',
    totalCost: 450,
    fee: 450,
    tips: 0,
    orderTotalValue: 1850,
    deliverableAction: 'MEET_AT_DOOR',
    undeliverableAction: 'RETURN',
    undeliverableReason: null,
    requiresId: false,
    createdAt: '2026-12-12T10:00:00.000Z',
    courier: {
      id: 'courier-cuid-internal-77',
      firstName: 'Nikos',
      lastName: 'K.',
      phoneNumber: '+306900000001',
      vehicleType: 'MOTORCYCLE',
    },
    pickup: {
      id: 'pic-1',
      pickupName: 'Nosh',
      pickupBusinessName: 'Nosh Kitchen',
      pickupPhoneNumber: '+302421000001',
      formattedAddress: 'Ermou 120, Volos',
      latitude: 39.362812,
      longitude: 22.943519,
      pickupNotes: 'Side door',
    },
    dropoff: {
      id: 'drp-1',
      dropoffName: 'Elena K.',
      dropoffBusinessName: '',
      dropoffPhoneNumber: '+306912345678',
      formattedAddress: 'Iasonos 40, Volos',
      latitude: 39.361144,
      longitude: 22.942288,
      dropoffFloor: '3',
      dropoffDoorbell: 'Papadopoulou',
      dropoffNotes: 'Floor: 3 · Doorbell: Papadopoulou\nRing twice',
      dropoffSellerNotes: 'Ring twice',
    },
    ...overrides,
  }
}

function renderStatus(delivery: Record<string, unknown>, lang: 'en' | 'el' = 'en') {
  mockRouter.query = { deliveryId: delivery.id ?? FULL_DELIVERY_ID }
  ;(useGetManualRequestDeliveryQuery as jest.Mock).mockReturnValue({
    data: delivery,
    isLoading: false,
    error: undefined,
    refetch: jest.fn(),
  })
  const i18n = createI18n(lang)
  return render(
    <I18nextProvider i18n={i18n}>
      <DeliveryStatusPage />
    </I18nextProvider>,
  )
}

describe('Order page plain words, order code, reference, and notes (row 241)', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    ;(useCancelManualRequestDeliveryMutation as jest.Mock).mockReturnValue([jest.fn(), { isLoading: false }])
  })

  describe('Clause 1: every value is worded in the restaurant\'s language', () => {
    // Spec 0096 (AC-17): all riders are on mopeds, so no vehicle is shown.
    it('shows no vehicle, neither the word nor the code', () => {
      renderStatus(makeDelivery(), 'en')

      expect(document.body).not.toHaveTextContent('MOTORCYCLE')
      expect(document.body).not.toHaveTextContent('Moped')
      expect(screen.queryByText('Vehicle')).not.toBeInTheDocument()
    })

    // AC-20: Handover shows only when an order from the API carries one other than at the door.
    it('shows no Handover line for the usual handover at the door', () => {
      renderStatus(makeDelivery({ deliverableAction: 'MEET_AT_DOOR' }), 'en')

      expect(screen.queryByText('Handover')).not.toBeInTheDocument()
      expect(screen.queryByText('Handed to the customer')).not.toBeInTheDocument()
      expect(document.body).not.toHaveTextContent('MEET_AT_DOOR')
    })

    it('shows Leave at door in words under Handover / Τρόπος παράδοσης', () => {
      const delivery = makeDelivery({ deliverableAction: 'LEAVE_AT_DOOR', undeliverableAction: 'RETURN' })
      const enRender = renderStatus(delivery, 'en')
      expect(screen.getByText('Handover')).toBeInTheDocument()
      expect(screen.getByText('Left at the door')).toBeInTheDocument()
      expect(document.body).not.toHaveTextContent('LEAVE_AT_DOOR')
      enRender.unmount()

      renderStatus(delivery, 'el')
      expect(screen.getByText('Τρόπος παράδοσης')).toBeInTheDocument()
      expect(screen.getByText('Αφήνεται στην πόρτα')).toBeInTheDocument()
    })

    it.each([
      ['LEAVE_AT_DOOR', 'Left at the door', 'Αφήνεται στην πόρτα'],
      ['RETURN', 'Brought back to you', 'Επιστρέφεται σε εσάς'],
      ['DISCARD', 'Thrown away', 'Πετιέται'],
    ])('shows undeliverable action %s in words in English and Greek', (code, english, greek) => {
      const enRender = renderStatus(
        makeDelivery({ deliverableAction: 'MEET_AT_DOOR', undeliverableAction: code }),
        'en',
      )
      expect(screen.getByText('If the customer is not there')).toBeInTheDocument()
      expect(screen.getByText(english)).toBeInTheDocument()
      expect(screen.queryByText(code)).not.toBeInTheDocument()
      enRender.unmount()

      renderStatus(makeDelivery({ deliverableAction: 'MEET_AT_DOOR', undeliverableAction: code }), 'el')
      expect(screen.getByText('Αν ο πελάτης δεν είναι εκεί')).toBeInTheDocument()
      expect(screen.getByText(greek)).toBeInTheDocument()
      expect(screen.queryByText(code)).not.toBeInTheDocument()
    })

    it('shows unknown future server codes as they are so nothing is hidden', () => {
      renderStatus(
        makeDelivery({
          deliverableAction: 'DROP_IN_LOCKER',
          undeliverableAction: 'HOLD_AT_HUB',
        }),
        'en',
      )

      expect(screen.getByText('DROP_IN_LOCKER')).toBeInTheDocument()
      expect(screen.getByText('HOLD_AT_HUB')).toBeInTheDocument()
    })

    it("shows the rider's report only when undeliverableReason is present", () => {
      const emptyRender = renderStatus(makeDelivery({ undeliverableReason: null }), 'en')
      expect(screen.queryByTestId('rider-report')).not.toBeInTheDocument()
      emptyRender.unmount()

      const enRender = renderStatus(makeDelivery({ undeliverableReason: 'Customer did not answer phone' }), 'en')
      expect(screen.getByTestId('rider-report')).toHaveTextContent('The rider reported: Customer did not answer phone')
      enRender.unmount()

      renderStatus(makeDelivery({ undeliverableReason: 'Δεν απάντησε στο τηλέφωνο' }), 'el')
      expect(screen.getByTestId('rider-report')).toHaveTextContent('Ο διανομέας ανέφερε: Δεν απάντησε στο τηλέφωνο')
    })
  })

  describe('Clause 2: order code shown without the full internal id', () => {
    it('shows the 6-char order code and never renders the 25-character internal id', () => {
      renderStatus(makeDelivery(), 'en')

      expect(screen.getByTestId('order-code')).toHaveTextContent(ORDER_CODE)
      expect(screen.queryByText(FULL_DELIVERY_ID)).not.toBeInTheDocument()
    })
  })

  describe('Clause 3: reference has its own label and hides system quote ids', () => {
    it('shows a typed reference under "Your reference" in English and "Δικός σας αριθμός" in Greek (distinct from Κωδικός παραγγελίας)', () => {
      const enRender = renderStatus(makeDelivery({ orderReference: 'ORD-12345' }), 'en')
      expect(screen.getByText('Your reference')).toBeInTheDocument()
      expect(screen.getByText('ORD-12345')).toBeInTheDocument()
      enRender.unmount()

      renderStatus(makeDelivery({ orderReference: 'ORD-12345' }), 'el')
      expect(screen.getByText('Δικός σας αριθμός')).toBeInTheDocument()
      expect(screen.getByText('ORD-12345')).toBeInTheDocument()
      // Κωδικός παραγγελίας is the rider's order code, never the reference row label
      expect(screen.queryByText(/Κωδικός παραγγελίας/)).not.toBeInTheDocument()
    })

    it('shows only the typed part of "typed#quoteId"', () => {
      renderStatus(makeDelivery({ orderReference: `TABLE-7#${QUOTE_CUID}` }), 'en')

      expect(screen.getByText('Your reference')).toBeInTheDocument()
      expect(screen.getByText('TABLE-7')).toBeInTheDocument()
      expect(screen.queryByText(new RegExp(QUOTE_CUID))).not.toBeInTheDocument()
    })

    it.each([
      ['equals this order\'s quoteId', QUOTE_CUID],
      ['equals this order\'s deliveryQuoteId', 'dq-internal-999'],
      ['is a cuid from another leg\'s quote', OTHER_LEG_QUOTE_CUID],
      ['is null', null],
      ['is empty', '   '],
    ])('omits the "Your reference" row when orderReference %s', (_label, ref) => {
      renderStatus(makeDelivery({ orderReference: ref }), 'en')

      expect(screen.queryByText('Your reference')).not.toBeInTheDocument()
      if (typeof ref === 'string' && ref.trim()) {
        expect(screen.queryByText(ref.trim())).not.toBeInTheDocument()
      }
    })
  })

  describe('Clause 4: technical fields are gone and customer notes render as plain lines', () => {
    it('hides Identifiers section, quote ids, idempotency key, external ids, external user JSON, rider id, and coordinates', () => {
      renderStatus(makeDelivery(), 'en')

      // No Identifiers section or technical labels
      expect(screen.queryByText('Identifiers')).not.toBeInTheDocument()
      expect(screen.queryByText('Quote ID')).not.toBeInTheDocument()
      expect(screen.queryByText('Delivery quote ID')).not.toBeInTheDocument()
      expect(screen.queryByText('Idempotency key')).not.toBeInTheDocument()
      expect(screen.queryByText('External ID')).not.toBeInTheDocument()
      expect(screen.queryByText('External store ID')).not.toBeInTheDocument()
      expect(screen.queryByText('Courier ID')).not.toBeInTheDocument()

      // None of the technical values leak onto the page
      expect(screen.queryByText(QUOTE_CUID)).not.toBeInTheDocument()
      expect(screen.queryByText('dq-internal-999')).not.toBeInTheDocument()
      expect(screen.queryByText('idem-key-secret-001')).not.toBeInTheDocument()
      expect(screen.queryByText('ext-id-001')).not.toBeInTheDocument()
      expect(screen.queryByText('ext-store-001')).not.toBeInTheDocument()
      expect(screen.queryByText(/debug-user-json/)).not.toBeInTheDocument()
      expect(screen.queryByText('courier-cuid-internal-77')).not.toBeInTheDocument()

      // No raw pickup or dropoff coordinates
      expect(screen.queryByText(/39\.362812/)).not.toBeInTheDocument()
      expect(screen.queryByText(/22\.943519/)).not.toBeInTheDocument()
      expect(screen.queryByText(/39\.361144/)).not.toBeInTheDocument()
      expect(screen.queryByText(/22\.942288/)).not.toBeInTheDocument()
    })

    it('shows "Assigned" (en) / "Με διανομέα" (el) when a courier has no name, never the rider id', () => {
      const unnamedCourier = { id: 'courier-secret-id-88', firstName: null, lastName: null, vehicleType: 'MOTORCYCLE' }

      const enRender = renderStatus(makeDelivery({ courier: unnamedCourier }), 'en')
      expect(screen.getByText('Assigned')).toBeInTheDocument()
      expect(screen.queryByText('courier-secret-id-88')).not.toBeInTheDocument()
      enRender.unmount()

      renderStatus(makeDelivery({ courier: unnamedCourier }), 'el')
      expect(screen.getByText('Με διανομέα')).toBeInTheDocument()
      expect(screen.queryByText('courier-secret-id-88')).not.toBeInTheDocument()
    })

    it('renders customer notes as plain list lines, not JSON, and skips blank or non-string entries', () => {
      renderStatus(
        makeDelivery({
          customerNotes: ['No onions please', '   ', { raw: 'ignored' }, 'Leave receipt in bag'],
        }),
        'en',
      )

      const list = screen.getByTestId('customer-notes')
      const items = within(list).getAllByRole('listitem')
      expect(items.map((el) => el.textContent)).toEqual(['No onions please', 'Leave receipt in bag'])
      // Never rendered as a JSON array or object string
      expect(screen.queryByText(/^\["No onions/)).not.toBeInTheDocument()
      expect(screen.queryByText(/ignored/)).not.toBeInTheDocument()
    })

    it("omits the restaurant system's notes section when customerNotes has no non-empty strings", () => {
      renderStatus(makeDelivery({ customerNotes: ['   ', { bad: true }] }), 'en')

      expect(screen.queryByTestId('customer-notes')).not.toBeInTheDocument()
      expect(screen.queryByText('Notes from your own system')).not.toBeInTheDocument()
    })
  })

  describe('Clause 5: drop off note stripping and "Note as first sent"', () => {
    it('shows the drop off note without the matching "Floor: · Doorbell:" line and hides "Note as first sent" when unedited', () => {
      renderStatus(
        makeDelivery({
          dropoff: {
            dropoffName: 'Elena K.',
            dropoffPhoneNumber: '+306912345678',
            formattedAddress: 'Iasonos 40, Volos',
            dropoffFloor: '3',
            dropoffDoorbell: 'Papadopoulou',
            dropoffNotes: 'Floor: 3 · Doorbell: Papadopoulou\nRing twice',
            dropoffSellerNotes: 'Ring twice',
          },
        }),
        'en',
      )

      expect(screen.getByText('Ring twice')).toBeInTheDocument()
      expect(screen.queryByText(/Floor: 3 · Doorbell: Papadopoulou/)).not.toBeInTheDocument()
      expect(screen.queryByText('Note as first sent')).not.toBeInTheDocument()
    })

    it('keeps dropoffNotes whole if its prefix does not match this order\'s floor and doorbell', () => {
      renderStatus(
        makeDelivery({
          dropoff: {
            dropoffName: 'Elena K.',
            dropoffPhoneNumber: '+306912345678',
            formattedAddress: 'Iasonos 40, Volos',
            dropoffFloor: '3',
            dropoffDoorbell: 'Papadopoulou',
            dropoffNotes: 'Floor: 5 · Doorbell: Different\nRing once',
            dropoffSellerNotes: null,
          },
        }),
        'en',
      )

      expect(screen.getByText(/Floor: 5 · Doorbell: Different/)).toBeInTheDocument()
      expect(screen.getByText(/Ring once/)).toBeInTheDocument()
    })

    it('does NOT show "Note as first sent" when sending only cut a long first note to fit behind the floor line', () => {
      // 240-char note gets truncated to 221 chars behind "Floor: 3 · Doorbell: Papadopoulou\n" at creation
      const longFirstNote = 'x'.repeat(240)
      const storedAtCreation = composeAdminNote('3', 'Papadopoulou', longFirstNote)

      renderStatus(
        makeDelivery({
          dropoff: {
            dropoffName: 'Elena K.',
            dropoffPhoneNumber: '+306912345678',
            formattedAddress: 'Iasonos 40, Volos',
            dropoffFloor: '3',
            dropoffDoorbell: 'Papadopoulou',
            dropoffNotes: storedAtCreation,
            dropoffSellerNotes: longFirstNote,
          },
        }),
        'en',
      )

      expect(screen.getByText('x'.repeat(221))).toBeInTheDocument()
      expect(screen.queryByText('Note as first sent')).not.toBeInTheDocument()
    })

    it('shows "Note as first sent" (en) and "Σημείωση όπως στάλθηκε αρχικά" (el) only after an edit changed the note', () => {
      const editedDelivery = makeDelivery({
        dropoff: {
          dropoffName: 'Elena K.',
          dropoffPhoneNumber: '+306912345678',
          formattedAddress: 'Iasonos 40, Volos',
          dropoffFloor: '3',
          dropoffDoorbell: 'Papadopoulou',
          dropoffNotes: composeAdminNote('3', 'Papadopoulou', 'Do not ring, baby asleep'),
          dropoffSellerNotes: 'Ring twice',
        },
      })

      const enRender = renderStatus(editedDelivery, 'en')
      expect(screen.getByText('Do not ring, baby asleep')).toBeInTheDocument()
      expect(screen.getByText('Note as first sent')).toBeInTheDocument()
      expect(screen.getByText('Ring twice')).toBeInTheDocument()
      enRender.unmount()

      renderStatus(editedDelivery, 'el')
      expect(screen.getByText('Do not ring, baby asleep')).toBeInTheDocument()
      expect(screen.getByText('Σημείωση όπως στάλθηκε αρχικά')).toBeInTheDocument()
      expect(screen.getByText('Ring twice')).toBeInTheDocument()
    })
  })
})
