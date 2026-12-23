// Spec 0032 (AC-9) and scope row 247: the "Report a product" card on a delivered order.
// Allows the restaurant to report a wrong or missing item, says why Send is disabled,
// presents labelled radio groups that announce their checked state, and lists previously
// sent reports on the order.
import React from 'react'
import '@testing-library/jest-dom'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { ReportProductCard } from './ReportProductCard'
import {
  fetchDeliveryProductReports,
  reportDeliveryProduct,
} from '../../api/manualRequestApi'
import { PartnerProductReportDto } from '../manual-request/types'
import { createI18n } from '../../i18n/createI18n'
import { formatDateTime } from '../../utils/format'

// Mock the partner API calls so tests never talk to a live backend.
jest.mock('../../api/manualRequestApi', () => ({
  reportDeliveryProduct: jest.fn(),
  fetchDeliveryProductReports: jest.fn(),
}))

const mockReportDeliveryProduct = reportDeliveryProduct as jest.MockedFunction<
  typeof reportDeliveryProduct
>
const mockFetchDeliveryProductReports = fetchDeliveryProductReports as jest.MockedFunction<
  typeof fetchDeliveryProductReports
>

const SAMPLE_ITEMS = [
  { name: 'Souvlaki', quantity: 2 },
  { name: 'Greek Salad', quantity: 1 },
]

function makeReport(overrides: Partial<PartnerProductReportDto> = {}): PartnerProductReportDto {
  return {
    id: 'report-1',
    kind: 'WRONG_ITEM',
    itemName: 'Souvlaki',
    note: 'Was pork instead of chicken',
    createdAt: '2026-12-11T20:30:00.000Z',
    resolved: false,
    resolvedAt: null,
    ...overrides,
  }
}

// A promise whose resolve/reject callbacks are held by the test to control async ordering.
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function renderInGreek(ui: React.ReactElement) {
  return render(<I18nextProvider i18n={createI18n('el')}>{ui}</I18nextProvider>)
}

describe('ReportProductCard (spec 0032 AC-9, row 247)', () => {
  beforeEach(() => {
    jest.resetAllMocks()
    // Default to no previously sent reports unless a test supplies its own list.
    mockFetchDeliveryProductReports.mockResolvedValue([])
  })

  describe('card opening and collapsing', () => {
    it('initially renders only the "Report a product" button when no reports exist', async () => {
      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalledWith('del-101'))

      expect(screen.getByRole('button', { name: 'Report a product' })).toBeInTheDocument()
      expect(screen.queryByTestId('report-product')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Send report' })).not.toBeInTheDocument()
    })

    it('clicking "Report a product" opens the form and hides the trigger button', async () => {
      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())

      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      expect(screen.getByTestId('report-product')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Report a product' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Send report' })).toBeInTheDocument()
    })
  })

  describe('labelled radio groups and item selection (row 247)', () => {
    it('renders two labelled radio groups ("What went wrong" and "Which item") with default selections announced via aria-checked', async () => {
      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      const kindGroup = screen.getByRole('radiogroup', { name: 'What went wrong' })
      const itemGroup = screen.getByRole('radiogroup', { name: 'Which item' })

      // Kind radios: Wrong item is checked by default, Missing item is not
      const wrongItemRadio = within(kindGroup).getByRole('radio', { name: 'Wrong item' })
      const missingItemRadio = within(kindGroup).getByRole('radio', { name: 'Missing item' })
      expect(wrongItemRadio).toHaveAttribute('aria-checked', 'true')
      expect(missingItemRadio).toHaveAttribute('aria-checked', 'false')

      // Item radios: first order item is checked by default
      const souvlakiRadio = within(itemGroup).getByRole('radio', { name: 'Souvlaki' })
      const saladRadio = within(itemGroup).getByRole('radio', { name: 'Greek Salad' })
      const somethingElseRadio = within(itemGroup).getByRole('radio', { name: 'Something else' })
      expect(souvlakiRadio).toHaveAttribute('aria-checked', 'true')
      expect(saladRadio).toHaveAttribute('aria-checked', 'false')
      expect(somethingElseRadio).toHaveAttribute('aria-checked', 'false')
    })

    it('renders the radio group labels and choices in Greek', async () => {
      renderInGreek(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Αναφορά προϊόντος' }))

      const kindGroup = screen.getByRole('radiogroup', { name: 'Τι πήγε στραβά' })
      const itemGroup = screen.getByRole('radiogroup', { name: 'Ποιο είδος' })

      expect(within(kindGroup).getByRole('radio', { name: 'Λάθος είδος' })).toHaveAttribute(
        'aria-checked',
        'true',
      )
      expect(within(kindGroup).getByRole('radio', { name: 'Είδος που λείπει' })).toHaveAttribute(
        'aria-checked',
        'false',
      )
      expect(within(itemGroup).getByRole('radio', { name: 'Souvlaki' })).toHaveAttribute(
        'aria-checked',
        'true',
      )
      expect(within(itemGroup).getByRole('radio', { name: 'Κάτι άλλο' })).toHaveAttribute(
        'aria-checked',
        'false',
      )
    })

    it('updates aria-checked when switching between "Wrong item" and "Missing item"', async () => {
      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      const wrongItemRadio = screen.getByRole('radio', { name: 'Wrong item' })
      const missingItemRadio = screen.getByRole('radio', { name: 'Missing item' })

      fireEvent.click(missingItemRadio)
      expect(missingItemRadio).toHaveAttribute('aria-checked', 'true')
      expect(wrongItemRadio).toHaveAttribute('aria-checked', 'false')

      fireEvent.click(wrongItemRadio)
      expect(wrongItemRadio).toHaveAttribute('aria-checked', 'true')
      expect(missingItemRadio).toHaveAttribute('aria-checked', 'false')
    })

    it('defaults to "Something else" checked when the order lists no items', async () => {
      render(<ReportProductCard deliveryId="del-101" orderItems={[]} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      const itemGroup = screen.getByRole('radiogroup', { name: 'Which item' })
      const somethingElseRadio = within(itemGroup).getByRole('radio', { name: 'Something else' })
      expect(somethingElseRadio).toHaveAttribute('aria-checked', 'true')
      expect(within(itemGroup).getAllByRole('radio')).toHaveLength(1)
    })

    it('deduplicates order lines with the same name into a single radio pill in order of appearance', async () => {
      const duplicateItems = [
        { name: 'Pita Gyros', quantity: 1 },
        { name: 'Greek Salad', quantity: 1 },
        { name: 'Pita Gyros', quantity: 2 },
      ]
      render(<ReportProductCard deliveryId="del-101" orderItems={duplicateItems} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      const itemGroup = screen.getByRole('radiogroup', { name: 'Which item' })
      expect(within(itemGroup).getAllByRole('radio', { name: 'Pita Gyros' })).toHaveLength(1)

      const radioLabels = within(itemGroup)
        .getAllByRole('radio')
        .map((radio) => radio.textContent)
      expect(radioLabels).toEqual(['Pita Gyros', 'Greek Salad', 'Something else'])
    })

    it('keeps an item literally named "__other__" separate from "Something else" and sends its bare name without the internal prefix', async () => {
      mockReportDeliveryProduct.mockResolvedValue({ id: 'report-other-item' })

      render(
        <ReportProductCard
          deliveryId="del-101"
          orderItems={[{ name: '__other__', quantity: 1 }]}
        />,
      )
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      const itemGroup = screen.getByRole('radiogroup', { name: 'Which item' })
      const literalOtherRadio = within(itemGroup).getByRole('radio', { name: '__other__' })
      const somethingElseRadio = within(itemGroup).getByRole('radio', { name: 'Something else' })
      const sendBtn = screen.getByRole('button', { name: 'Send report' })

      // The real item "__other__" is selected by default, not "Something else", so Send is enabled.
      expect(literalOtherRadio).toHaveAttribute('aria-checked', 'true')
      expect(somethingElseRadio).toHaveAttribute('aria-checked', 'false')
      expect(sendBtn).toBeEnabled()

      // Picking "Something else" switches selection cleanly and disables Send until a note is written.
      fireEvent.click(somethingElseRadio)
      expect(somethingElseRadio).toHaveAttribute('aria-checked', 'true')
      expect(literalOtherRadio).toHaveAttribute('aria-checked', 'false')
      expect(sendBtn).toBeDisabled()

      // Picking back "__other__" re-enables Send and submits the exact name "__other__" (no "item:" prefix).
      fireEvent.click(literalOtherRadio)
      expect(literalOtherRadio).toHaveAttribute('aria-checked', 'true')
      expect(somethingElseRadio).toHaveAttribute('aria-checked', 'false')
      expect(sendBtn).toBeEnabled()

      fireEvent.click(sendBtn)

      await waitFor(() => {
        expect(mockReportDeliveryProduct).toHaveBeenCalledWith('del-101', {
          kind: 'WRONG_ITEM',
          itemName: '__other__',
          note: undefined,
        })
      })
    })
  })

  describe('disabled Send reason and aria-describedby (row 247)', () => {
    it('is enabled with no reason line when an order item is selected even without a note', async () => {
      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      const sendBtn = screen.getByRole('button', { name: 'Send report' })
      expect(sendBtn).toBeEnabled()
      expect(sendBtn).not.toHaveAttribute('aria-describedby')
      expect(screen.queryByText('To send, pick an item or write a note.')).not.toBeInTheDocument()
      expect(
        screen.queryByText('This order lists no items. To send, write a note.'),
      ).not.toBeInTheDocument()
    })

    it('shows "To send, pick an item or write a note." linked by aria-describedby when "Something else" has no note, and clears it when a note or item is chosen', async () => {
      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      fireEvent.click(screen.getByRole('radio', { name: 'Something else' }))
      const sendBtn = screen.getByRole('button', { name: 'Send report' })
      const noteInput = screen.getByLabelText('Note')

      // Empty note: disabled with reason line above Send pointed to by aria-describedby
      expect(sendBtn).toBeDisabled()
      const reason = screen.getByText('To send, pick an item or write a note.')
      expect(reason).toBeInTheDocument()
      expect(reason.id).toBeTruthy()
      expect(sendBtn).toHaveAttribute('aria-describedby', reason.id)
      expect(sendBtn).toHaveAccessibleDescription('To send, pick an item or write a note.')
      // Reason appears above Send in the document
      expect(
        reason.compareDocumentPosition(sendBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()

      // Whitespace-only note: still disabled with the same reason
      fireEvent.change(noteInput, { target: { value: '   ' } })
      expect(sendBtn).toBeDisabled()
      expect(screen.getByText('To send, pick an item or write a note.')).toBeInTheDocument()

      // Typing a note removes the reason and enables Send
      fireEvent.change(noteInput, { target: { value: 'Extra sauce missing' } })
      expect(sendBtn).toBeEnabled()
      expect(sendBtn).not.toHaveAttribute('aria-describedby')
      expect(screen.queryByText('To send, pick an item or write a note.')).not.toBeInTheDocument()

      // Clearing the note brings the reason back
      fireEvent.change(noteInput, { target: { value: '' } })
      expect(sendBtn).toBeDisabled()
      expect(screen.getByText('To send, pick an item or write a note.')).toBeInTheDocument()

      // Picking an order item removes the reason and enables Send
      fireEvent.click(screen.getByRole('radio', { name: 'Souvlaki' }))
      expect(sendBtn).toBeEnabled()
      expect(sendBtn).not.toHaveAttribute('aria-describedby')
      expect(screen.queryByText('To send, pick an item or write a note.')).not.toBeInTheDocument()
    })

    it('shows "This order lists no items. To send, write a note." linked by aria-describedby on an order with no items, and clears it once a note is typed', async () => {
      render(<ReportProductCard deliveryId="del-101" orderItems={[]} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      const sendBtn = screen.getByRole('button', { name: 'Send report' })
      const noteInput = screen.getByLabelText('Note')

      expect(sendBtn).toBeDisabled()
      const reason = screen.getByText('This order lists no items. To send, write a note.')
      expect(reason).toBeInTheDocument()
      expect(reason.id).toBeTruthy()
      expect(sendBtn).toHaveAttribute('aria-describedby', reason.id)
      expect(sendBtn).toHaveAccessibleDescription(
        'This order lists no items. To send, write a note.',
      )
      expect(
        reason.compareDocumentPosition(sendBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()

      // Typing a note enables Send and removes the reason line
      fireEvent.change(noteInput, { target: { value: 'Napkins missing' } })
      expect(sendBtn).toBeEnabled()
      expect(sendBtn).not.toHaveAttribute('aria-describedby')
      expect(
        screen.queryByText('This order lists no items. To send, write a note.'),
      ).not.toBeInTheDocument()
    })

    it('shows the disabled reason in Greek for both orders with items and orders with no items', async () => {
      const { unmount } = renderInGreek(
        <ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />,
      )
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Αναφορά προϊόντος' }))
      fireEvent.click(screen.getByRole('radio', { name: 'Κάτι άλλο' }))

      const sendWithItems = screen.getByRole('button', { name: 'Αποστολή αναφοράς' })
      expect(sendWithItems).toBeDisabled()
      const reasonWithItems = screen.getByText(
        'Για αποστολή, διαλέξτε είδος ή γράψτε σημείωση.',
      )
      expect(sendWithItems).toHaveAttribute('aria-describedby', reasonWithItems.id)

      unmount()

      renderInGreek(<ReportProductCard deliveryId="del-102" orderItems={[]} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalledWith('del-102'))
      fireEvent.click(screen.getByRole('button', { name: 'Αναφορά προϊόντος' }))

      const sendNoItems = screen.getByRole('button', { name: 'Αποστολή αναφοράς' })
      expect(sendNoItems).toBeDisabled()
      const reasonNoItems = screen.getByText(
        'Η παραγγελία δεν έχει είδη. Για αποστολή, γράψτε σημείωση.',
      )
      expect(sendNoItems).toHaveAttribute('aria-describedby', reasonNoItems.id)
    })

    it('is disabled while the report request is in flight', async () => {
      const pending = deferred<{ id: string }>()
      mockReportDeliveryProduct.mockReturnValue(pending.promise)

      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      const sendBtn = screen.getByRole('button', { name: 'Send report' })
      expect(sendBtn).toBeEnabled()

      fireEvent.click(sendBtn)
      expect(sendBtn).toBeDisabled()

      pending.resolve({ id: 'report-1' })
      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent(
          'Thank you. The co-op has your report.',
        )
      })
    })
  })

  describe('sending report payloads (AC-1, AC-9, row 247)', () => {
    it('submits a wrong item report with an item (without prefix) and a trimmed note', async () => {
      mockReportDeliveryProduct.mockResolvedValue({ id: 'report-1' })

      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      fireEvent.click(screen.getByRole('radio', { name: 'Greek Salad' }))
      fireEvent.change(screen.getByLabelText('Note'), {
        target: { value: '  Came with onions despite note  ' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      await waitFor(() => {
        expect(mockReportDeliveryProduct).toHaveBeenCalledWith('del-101', {
          kind: 'WRONG_ITEM',
          itemName: 'Greek Salad',
          note: 'Came with onions despite note',
        })
      })

      // Thanks line announces with role="status", form closes, and the trigger button returns beside it.
      expect(screen.getByRole('status')).toHaveTextContent(
        'Thank you. The co-op has your report.',
      )
      expect(screen.queryByTestId('report-product')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Report a product' })).toBeInTheDocument()
    })

    it('submits a missing item report with an item and no note (note is undefined)', async () => {
      mockReportDeliveryProduct.mockResolvedValue({ id: 'report-2' })

      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      fireEvent.click(screen.getByRole('radio', { name: 'Missing item' }))
      fireEvent.click(screen.getByRole('radio', { name: 'Souvlaki' }))
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      await waitFor(() => {
        expect(mockReportDeliveryProduct).toHaveBeenCalledWith('del-101', {
          kind: 'MISSING_ITEM',
          itemName: 'Souvlaki',
          note: undefined,
        })
      })

      expect(screen.getByRole('status')).toHaveTextContent(
        'Thank you. The co-op has your report.',
      )
      expect(screen.getByRole('button', { name: 'Report a product' })).toBeInTheDocument()
    })

    it('submits a report for "Something else" with note (itemName is undefined)', async () => {
      mockReportDeliveryProduct.mockResolvedValue({ id: 'report-3' })

      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      fireEvent.click(screen.getByRole('radio', { name: 'Missing item' }))
      fireEvent.click(screen.getByRole('radio', { name: 'Something else' }))
      fireEvent.change(screen.getByLabelText('Note'), {
        target: { value: 'Cutlery and napkins missing' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      await waitFor(() => {
        expect(mockReportDeliveryProduct).toHaveBeenCalledWith('del-101', {
          kind: 'MISSING_ITEM',
          itemName: undefined,
          note: 'Cutlery and napkins missing',
        })
      })

      expect(screen.getByRole('status')).toHaveTextContent(
        'Thank you. The co-op has your report.',
      )
    })
  })

  describe('server refusal and error handling (AC-3, AC-9)', () => {
    it('shows the server sentence on refusal (e.g. 409 order not delivered)', async () => {
      mockReportDeliveryProduct.mockRejectedValue(
        new Error('You can report this once the order is delivered.'),
      )

      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      await waitFor(() => {
        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent('You can report this once the order is delivered.')
      })

      // Form remains visible so user can retry
      expect(screen.getByTestId('report-product')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Send report' })).toBeEnabled()
    })

    it('falls back to default message if refusal has no message', async () => {
      mockReportDeliveryProduct.mockRejectedValue({})

      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      await waitFor(() => {
        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent('The report could not be sent.')
      })
    })

    it('clears the error message when a retry succeeds', async () => {
      mockReportDeliveryProduct
        .mockRejectedValueOnce(new Error('Network temporary glitch'))
        .mockResolvedValueOnce({ id: 'report-retry' })

      render(<ReportProductCard deliveryId="del-101" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalled())
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))

      // First attempt fails
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))
      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Network temporary glitch')
      })

      // Retry succeeds
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))
      await waitFor(() => {
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
        expect(screen.getByRole('status')).toHaveTextContent(
          'Thank you. The co-op has your report.',
        )
      })
    })
  })

  describe('sent reports list on the order (row 247)', () => {
    it('shows sent reports in a heading-labelled list with kind, optional item, sent time, and "Resolved" only when resolved', async () => {
      const firstTime = '2026-12-11T20:30:00.000Z'
      const secondTime = '2026-12-11T19:15:00.000Z'
      mockFetchDeliveryProductReports.mockResolvedValue([
        makeReport({
          id: 'rep-1',
          kind: 'WRONG_ITEM',
          itemName: 'Pita Gyros',
          createdAt: firstTime,
          resolved: true,
          resolvedAt: '2026-12-11T21:00:00.000Z',
        }),
        makeReport({
          id: 'rep-2',
          kind: 'MISSING_ITEM',
          itemName: null,
          createdAt: secondTime,
          resolved: false,
          resolvedAt: null,
        }),
      ])

      render(<ReportProductCard deliveryId="del-201" orderItems={SAMPLE_ITEMS} />)

      const list = await screen.findByRole('list', { name: 'Reports you sent' })
      const heading = screen.getByRole('heading', { name: 'Reports you sent' })
      expect(heading.id).toBeTruthy()
      expect(list).toHaveAttribute('aria-labelledby', heading.id)

      const rows = within(list).getAllByRole('listitem')
      expect(rows).toHaveLength(2)

      // Resolved report with item name
      expect(rows[0]).toHaveTextContent('Wrong item · Pita Gyros')
      expect(within(rows[0]!).getByText(`Sent ${formatDateTime(firstTime, 'en')}`)).toBeInTheDocument()
      expect(within(rows[0]!).getByText('Resolved')).toBeInTheDocument()

      // Unresolved report with no item name: no "Resolved", no "null"
      expect(within(rows[1]!).getByText('Missing item')).toBeInTheDocument()
      expect(within(rows[1]!).getByText(`Sent ${formatDateTime(secondTime, 'en')}`)).toBeInTheDocument()
      expect(within(rows[1]!).getByText('With the co-op')).toBeInTheDocument()
      expect(rows[1]).not.toHaveTextContent('Resolved')
      expect(rows[1]).not.toHaveTextContent('null')

      // Opening the form keeps the sent reports list visible above the form
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))
      const listWhileOpen = screen.getByRole('list', { name: 'Reports you sent' })
      expect(listWhileOpen).toBeInTheDocument()
      expect(
        listWhileOpen.compareDocumentPosition(
          screen.getByRole('radiogroup', { name: 'What went wrong' }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    })

    it('shows sent reports in Greek with Greek kind words, formatted time, and "Επιλύθηκε" only when resolved', async () => {
      const firstTime = '2026-12-11T20:30:00.000Z'
      const secondTime = '2026-12-11T19:15:00.000Z'
      mockFetchDeliveryProductReports.mockResolvedValue([
        makeReport({
          id: 'rep-el-1',
          kind: 'WRONG_ITEM',
          itemName: 'Πίτα Γύρος',
          createdAt: firstTime,
          resolved: true,
          resolvedAt: '2026-12-11T21:00:00.000Z',
        }),
        makeReport({
          id: 'rep-el-2',
          kind: 'MISSING_ITEM',
          itemName: null,
          createdAt: secondTime,
          resolved: false,
          resolvedAt: null,
        }),
      ])

      renderInGreek(<ReportProductCard deliveryId="del-201" orderItems={SAMPLE_ITEMS} />)

      const list = await screen.findByRole('list', { name: 'Αναφορές που στείλατε' })
      const heading = screen.getByRole('heading', { name: 'Αναφορές που στείλατε' })
      expect(list).toHaveAttribute('aria-labelledby', heading.id)

      const rows = within(list).getAllByRole('listitem')
      expect(rows).toHaveLength(2)
      expect(rows[0]).toHaveTextContent('Λάθος είδος · Πίτα Γύρος')
      expect(within(rows[0]!).getByText(`Στάλθηκε ${formatDateTime(firstTime, 'el')}`)).toBeInTheDocument()
      expect(within(rows[0]!).getByText('Επιλύθηκε')).toBeInTheDocument()
      expect(within(rows[1]!).getByText('Είδος που λείπει')).toBeInTheDocument()
      expect(within(rows[1]!).getByText(`Στάλθηκε ${formatDateTime(secondTime, 'el')}`)).toBeInTheDocument()
      expect(within(rows[1]!).getByText('Στον συνεταιρισμό')).toBeInTheDocument()
      expect(rows[1]).not.toHaveTextContent('Επιλύθηκε')
    })

    it('never shows an admin resolution text even if the server payload includes a resolution field', async () => {
      // Simulate an older backend still returning an admin resolution string on the DTO.
      const reportWithResolution = {
        ...makeReport({
          id: 'rep-res-1',
          kind: 'WRONG_ITEM',
          itemName: 'Souvlaki',
          resolved: true,
          resolvedAt: '2026-12-11T21:00:00.000Z',
        }),
        resolution: 'Internal admin note: refunded customer via bank transfer',
      } as PartnerProductReportDto

      mockFetchDeliveryProductReports.mockResolvedValue([reportWithResolution])

      render(<ReportProductCard deliveryId="del-201" orderItems={SAMPLE_ITEMS} />)

      const list = await screen.findByRole('list', { name: 'Reports you sent' })
      expect(within(list).getByRole('listitem')).toHaveTextContent('Resolved')
      expect(
        screen.queryByText(/Internal admin note: refunded customer via bank transfer/),
      ).not.toBeInTheDocument()
    })

    it('draws no heading and no list when the order has no reports, and still lets the restaurant send a report', async () => {
      mockFetchDeliveryProductReports.mockResolvedValue([])
      mockReportDeliveryProduct.mockResolvedValue({ id: 'rep-new' })

      render(<ReportProductCard deliveryId="del-empty" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalledWith('del-empty'))

      expect(screen.queryByRole('heading', { name: 'Reports you sent' })).not.toBeInTheDocument()
      expect(screen.queryByRole('list')).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      await waitFor(() => {
        expect(mockReportDeliveryProduct).toHaveBeenCalledTimes(1)
      })
    })

    it('draws no heading, no list, and no error alert when reading reports fails, and still lets the restaurant open the form and send', async () => {
      mockFetchDeliveryProductReports.mockRejectedValue(new Error('503 Service Unavailable'))
      mockReportDeliveryProduct.mockResolvedValue({ id: 'rep-after-fail' })

      render(<ReportProductCard deliveryId="del-read-fail" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() =>
        expect(mockFetchDeliveryProductReports).toHaveBeenCalledWith('del-read-fail'),
      )

      expect(screen.queryByRole('heading', { name: 'Reports you sent' })).not.toBeInTheDocument()
      expect(screen.queryByRole('list')).not.toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      await waitFor(() => {
        expect(mockReportDeliveryProduct).toHaveBeenCalledWith('del-read-fail', {
          kind: 'WRONG_ITEM',
          itemName: 'Souvlaki',
          note: undefined,
        })
      })
      expect(screen.getByRole('status')).toHaveTextContent(
        'Thank you. The co-op has your report.',
      )
    })

    it('reloads the list after a successful send, shows the new report and status thanks, and opens a fresh form for a second report', async () => {
      const savedReport = makeReport({
        id: 'rep-saved-1',
        kind: 'MISSING_ITEM',
        itemName: 'Greek Salad',
        createdAt: '2026-12-11T20:45:00.000Z',
        resolved: false,
      })
      mockFetchDeliveryProductReports
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([savedReport])
      mockReportDeliveryProduct.mockResolvedValue({ id: 'rep-saved-1' })

      render(<ReportProductCard deliveryId="del-301" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalledTimes(1))

      // Open form, change every field, and send
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))
      fireEvent.click(screen.getByRole('radio', { name: 'Missing item' }))
      fireEvent.click(screen.getByRole('radio', { name: 'Greek Salad' }))
      fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'Forgot salad' } })
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      // List is read again and shows the new report; thanks line has role="status"
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalledTimes(2))
      const list = await screen.findByRole('list', { name: 'Reports you sent' })
      expect(within(list).getByRole('listitem')).toHaveTextContent('Missing item · Greek Salad')
      expect(screen.getByRole('status')).toHaveTextContent(
        'Thank you. The co-op has your report.',
      )

      // Clicking "Report a product" again clears the thanks line and opens a fresh form
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      expect(screen.getByRole('radio', { name: 'Wrong item' })).toHaveAttribute(
        'aria-checked',
        'true',
      )
      expect(screen.getByRole('radio', { name: 'Souvlaki' })).toHaveAttribute(
        'aria-checked',
        'true',
      )
      expect(screen.getByLabelText('Note')).toHaveValue('')
    })

    it('reads the list again even after a failed send (a timed-out send may have been saved)', async () => {
      const savedDespiteTimeout = makeReport({
        id: 'rep-timeout-saved',
        kind: 'WRONG_ITEM',
        itemName: 'Souvlaki',
      })
      mockFetchDeliveryProductReports
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([savedDespiteTimeout])
      mockReportDeliveryProduct.mockRejectedValue(new Error('Request timed out'))

      render(<ReportProductCard deliveryId="del-302" orderItems={SAMPLE_ITEMS} />)
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalledTimes(1))

      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('Request timed out')
      })
      // Reload happened after the failure and shows the saved report above the open form
      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalledTimes(2))
      const list = await screen.findByRole('list', { name: 'Reports you sent' })
      expect(within(list).getByRole('listitem')).toHaveTextContent('Wrong item · Souvlaki')
    })

    it('drops an older read that resolves after a newer read (latestRead guard)', async () => {
      const firstRead = deferred<PartnerProductReportDto[]>()
      const secondRead = deferred<PartnerProductReportDto[]>()
      mockFetchDeliveryProductReports
        .mockReturnValueOnce(firstRead.promise)
        .mockReturnValueOnce(secondRead.promise)
      mockReportDeliveryProduct.mockResolvedValue({ id: 'rep-fresh' })

      render(<ReportProductCard deliveryId="del-race" orderItems={SAMPLE_ITEMS} />)
      expect(mockFetchDeliveryProductReports).toHaveBeenCalledTimes(1)

      // Before the slow first read answers, the restaurant sends a report, kicking off read #2
      fireEvent.click(screen.getByRole('button', { name: 'Report a product' }))
      fireEvent.click(screen.getByRole('button', { name: 'Send report' }))

      await waitFor(() => expect(mockFetchDeliveryProductReports).toHaveBeenCalledTimes(2))

      // Read #2 answers first with the fresh report
      const freshReport = makeReport({
        id: 'rep-fresh',
        kind: 'WRONG_ITEM',
        itemName: 'Souvlaki',
      })
      await act(async () => {
        secondRead.resolve([freshReport])
      })

      const list = await screen.findByRole('list', { name: 'Reports you sent' })
      expect(within(list).getByRole('listitem')).toHaveTextContent('Wrong item · Souvlaki')

      // Read #1 now answers late with stale data (different item) — must NOT replace the newer list
      const staleReport = makeReport({
        id: 'rep-stale',
        kind: 'MISSING_ITEM',
        itemName: 'Stale Old Item',
      })
      await act(async () => {
        firstRead.resolve([staleReport])
      })

      const itemsAfterLateAnswer = within(
        screen.getByRole('list', { name: 'Reports you sent' }),
      ).getAllByRole('listitem')
      expect(itemsAfterLateAnswer).toHaveLength(1)
      expect(itemsAfterLateAnswer[0]).toHaveTextContent('Wrong item · Souvlaki')
      expect(screen.queryByText(/Stale Old Item/)).not.toBeInTheDocument()
    })

    it('clears the previous order reports and ignores a late answer when deliveryId changes', async () => {
      const orderARead = deferred<PartnerProductReportDto[]>()
      const orderBRead = deferred<PartnerProductReportDto[]>()
      mockFetchDeliveryProductReports
        .mockReturnValueOnce(orderARead.promise)
        .mockReturnValueOnce(orderBRead.promise)

      const { rerender } = render(
        <ReportProductCard deliveryId="del-A" orderItems={SAMPLE_ITEMS} />,
      )
      expect(mockFetchDeliveryProductReports).toHaveBeenCalledWith('del-A')

      // Switch to another order before order A's read settles
      rerender(<ReportProductCard deliveryId="del-B" orderItems={SAMPLE_ITEMS} />)
      expect(mockFetchDeliveryProductReports).toHaveBeenCalledWith('del-B')

      await act(async () => {
        orderBRead.resolve([
          makeReport({ id: 'rep-B', kind: 'MISSING_ITEM', itemName: 'Order B Item' }),
        ])
      })
      expect(await screen.findByText(/Order B Item/)).toBeInTheDocument()

      // Order A's slow read resolves afterwards and must not overwrite order B's list
      await act(async () => {
        orderARead.resolve([
          makeReport({ id: 'rep-A', kind: 'WRONG_ITEM', itemName: 'Order A Item' }),
        ])
      })

      expect(screen.getByText(/Order B Item/)).toBeInTheDocument()
      expect(screen.queryByText(/Order A Item/)).not.toBeInTheDocument()
    })
  })
})
