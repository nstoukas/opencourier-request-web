// Row 292: when the backend refuses a complaints call for an order past restaurantHistoryDays with
// ORDER_OLDER_THAN_HISTORY, RiderComplaintSection shows the sentence in the restaurant's language
// (Greek or English) with the server's day count, and never leaks raw codes or template tokens.
import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { RiderComplaintSection } from './RiderComplaintSection'
import { complaintCategoryLabel } from './complaintText'
import { createI18n } from '../../i18n/createI18n'

function errorResponse(body: {
  code: string
  message: string
  statusCode: number
  params?: Record<string, unknown>
}) {
  return {
    ok: false,
    status: body.statusCode,
    json: async () => ({ error: true, result: [body] }),
  }
}

function emptyComplaintsResponse() {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ result: { data: [] } }),
  }
}

function renderComplaints(language: 'el' | 'en') {
  // I18nextProvider hands the section a Greek or English i18n instance instead of jest.setup.js's default English one.
  return render(
    <I18nextProvider i18n={createI18n(language)}>
      <RiderComplaintSection deliveryId="del-old-292" status="DROPPED_OFF" />
    </I18nextProvider>,
  )
}

function expectNoRawTokens(container: HTMLElement) {
  const text = container.textContent ?? ''
  expect(text).not.toContain('ORDER_OLDER_THAN_HISTORY')
  expect(text).not.toContain('DELIVERY_NOT_FOUND')
  expect(text).not.toContain('{{')
  expect(text).not.toContain('$t(')
}

describe('RiderComplaintSection: order older than history period (row 292)', () => {
  const realFetch = global.fetch

  afterEach(() => {
    global.fetch = realFetch
  })

  it.each([
    [
      'el',
      30,
      'MANY',
      'Η παραγγελία είναι παλαιότερη από 30 ημέρες. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    ],
    [
      'el',
      7,
      'MANY',
      'Η παραγγελία είναι παλαιότερη από 7 ημέρες. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    ],
    [
      'el',
      1,
      'ONE',
      'Η παραγγελία είναι παλαιότερη από 1 ημέρα. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    ],
    [
      'en',
      30,
      'MANY',
      'This order is older than 30 days. The co-op can look it up for you.',
    ],
    [
      'en',
      1,
      'ONE',
      'This order is older than 1 day. The co-op can look it up for you.',
    ],
  ] as const)(
    'shows the translated sentence in %s when loading complaints fails with %i days (%s)',
    async (language, days, unit, expected) => {
      const unitWord = unit === 'ONE' ? 'day' : 'days'
      global.fetch = jest.fn().mockResolvedValue(
        errorResponse({
          code: 'ORDER_OLDER_THAN_HISTORY',
          message: `This order is older than ${days} ${unitWord}. The co-op can look it up for you.`,
          statusCode: 404,
          params: { days, unit },
        }),
      )

      const { container } = renderComplaints(language)

      expect(await screen.findByText(expected)).toBeInTheDocument()
      expectNoRawTokens(container)
    },
  )

  it('shows the Greek sentence in the form alert when filing a complaint fails with ORDER_OLDER_THAN_HISTORY', async () => {
    // 1st call: initial load of complaints succeeds; 2nd call: filing is refused as past history;
    // 3rd call: reload after the failed submit (keeps listError empty so only the form alert shows it).
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(emptyComplaintsResponse())
      .mockResolvedValueOnce(
        errorResponse({
          code: 'ORDER_OLDER_THAN_HISTORY',
          message: 'This order is older than 30 days. The co-op can look it up for you.',
          statusCode: 404,
          params: { days: 30, unit: 'MANY' },
        }),
      )
      .mockResolvedValueOnce(emptyComplaintsResponse())

    const el = createI18n('el')
    const { container } = render(
      <I18nextProvider i18n={el}>
        <RiderComplaintSection deliveryId="del-old-292" status="DROPPED_OFF" />
      </I18nextProvider>,
    )

    // Open the complaint form, choose a category, write text, and submit.
    fireEvent.click(await screen.findByRole('button', { name: el.t('complaints.open') }))
    fireEvent.click(screen.getByRole('radio', { name: el.t(complaintCategoryLabel('LATE')) }))
    fireEvent.change(screen.getByRole('textbox', { name: el.t('complaints.textLabel') }), {
      target: { value: 'Ο διανομέας άργησε πολύ.' },
    })
    fireEvent.click(screen.getByRole('button', { name: el.t('complaints.send') }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'Η παραγγελία είναι παλαιότερη από 30 ημέρες. Ο συνεταιρισμός μπορεί να τη βρει για εσάς.',
    )
    expectNoRawTokens(container)
  })

  it('still shows the Greek not-found sentence when loading complaints fails with DELIVERY_NOT_FOUND', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      errorResponse({
        code: 'DELIVERY_NOT_FOUND',
        message: 'Delivery not found',
        statusCode: 404,
      }),
    )

    const { container } = renderComplaints('el')

    expect(await screen.findByText('Η παραγγελία δεν βρέθηκε.')).toBeInTheDocument()
    expectNoRawTokens(container)
  })

  it('shows the Greek general list-failed line instead of server words on a 500 error', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      errorResponse({
        code: 'INTERNAL_ERROR',
        message: 'Internal server error',
        statusCode: 500,
      }),
    )

    const { container } = renderComplaints('el')

    expect(
      await screen.findByText('Τα παράπονά σας για αυτή την παραγγελία δεν φόρτωσαν.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Internal server error')).not.toBeInTheDocument()
    expectNoRawTokens(container)
  })
})
