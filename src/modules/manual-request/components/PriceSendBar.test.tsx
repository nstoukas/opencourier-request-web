import React from 'react'
import '@testing-library/jest-dom'
import { act, render, screen, fireEvent } from '@testing-library/react'
import { PriceSendBar, BarPhase } from './PriceSendBar'
import { ManualRequestQuoteDto } from '../types'

describe('PriceSendBar (spec 0006, AC-12, AC-13)', () => {
  const sampleQuote: ManualRequestQuoteDto = {
    id: 'quote-100',
    quoteRangeFrom: 350,
    quoteRangeTo: 450,
    currency: 'EUR',
    duration: 15,
    distance: 2.4,
    distanceUnit: 'km',
    expiresAt: '2026-10-27T12:30:00.000Z',
    dropoffEta: null,
    createdAt: '2026-10-27T12:00:00.000Z',
  }

  const defaultProps = {
    phase: 'needs-price' as BarPhase,
    quote: null,
    pricedAddress: null,
    error: null,
    disabled: false,
    onSend: jest.fn(),
    onHeightChange: jest.fn(),
  }

  it('renders "Get price" button in needs-price phase with submit type', () => {
    render(<PriceSendBar {...defaultProps} phase="needs-price" />)
    const btn = screen.getByRole('button', { name: 'Get price' })
    expect(btn).toBeInTheDocument()
    expect(btn).toHaveAttribute('type', 'submit')
    expect(btn).not.toBeDisabled()
  })

  it('renders "Getting price…" in pricing phase, disabled with spinner', () => {
    render(<PriceSendBar {...defaultProps} phase="pricing" />)
    const btn = screen.getByRole('button', { name: /Getting price…/i })
    expect(btn).toBeDisabled()
  })

  it('renders "Send order" in priced phase, displaying price, ETA, distance, priced address and valid until', () => {
    render(
      <PriceSendBar
        {...defaultProps}
        phase="priced"
        quote={sampleQuote}
        pricedAddress="Iasonos 45, Volos, 38221, GR"
      />,
    )
    const btn = screen.getByRole('button', { name: 'Send order' })
    expect(btn).toBeInTheDocument()
    expect(btn).toHaveAttribute('type', 'button')

    // Price range
    expect(screen.getByText(/3[.,]50.*–.*4[.,]50/)).toBeInTheDocument()
    // ETA and distance
    expect(screen.getByText(/ETA ~15 min.*2[.,]4 km/i)).toBeInTheDocument()
    // Priced drop off address
    expect(screen.getByText('To: Iasonos 45, Volos, 38221, GR')).toBeInTheDocument()
    // Valid until
    expect(screen.getByText(/Valid until/i)).toBeInTheDocument()
  })

  it('renders single price when quoteRangeFrom equals quoteRangeTo', () => {
    const singlePriceQuote = { ...sampleQuote, quoteRangeFrom: 350, quoteRangeTo: 350 }
    render(<PriceSendBar {...defaultProps} phase="priced" quote={singlePriceQuote} pricedAddress={null} />)
    expect(screen.getByText(/3[.,]50/)).toBeInTheDocument()
    expect(screen.queryByText(/–/)).not.toBeInTheDocument()
  })

  it('AC-12: quote with no expiresAt shows no "valid until"', () => {
    const quoteNoExpiry = { ...sampleQuote, expiresAt: null }
    render(<PriceSendBar {...defaultProps} phase="priced" quote={quoteNoExpiry} pricedAddress={null} />)
    expect(screen.queryByText(/Valid until/i)).not.toBeInTheDocument()
  })

  it('AC-12: renders "This price has expired" and "Get a new price" in expired phase', () => {
    render(<PriceSendBar {...defaultProps} phase="expired" quote={sampleQuote} pricedAddress={null} />)
    expect(screen.getByText('This price has expired')).toBeInTheDocument()
    const btn = screen.getByRole('button', { name: 'Get a new price' })
    expect(btn).toBeInTheDocument()
    expect(btn).toHaveAttribute('type', 'submit')
  })

  it('renders "Sending…" in sending phase, disabled', () => {
    render(<PriceSendBar {...defaultProps} phase="sending" quote={sampleQuote} pricedAddress={null} />)
    const btn = screen.getByRole('button', { name: /Sending…/i })
    expect(btn).toBeDisabled()
  })

  it('AC-13: renders error message with role="alert" in plain words', () => {
    render(
      <PriceSendBar
        {...defaultProps}
        phase="needs-price"
        error="The price could not be worked out. Try again."
      />,
    )
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('The price could not be worked out. Try again.')
  })

  it('disabled prop disables button', () => {
    render(<PriceSendBar {...defaultProps} phase="needs-price" disabled={true} />)
    expect(screen.getByRole('button', { name: 'Get price' })).toBeDisabled()
  })

  it('clicking Send order calls onSend', () => {
    const onSend = jest.fn()
    render(<PriceSendBar {...defaultProps} phase="priced" quote={sampleQuote} pricedAddress={null} onSend={onSend} />)
    fireEvent.click(screen.getByRole('button', { name: 'Send order' }))
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  describe('disabledReason beside Get price (row 248, F15)', () => {
    it('shows the reason right above the disabled button with role="status" and links the button via aria-describedby', () => {
      render(
        <PriceSendBar
          {...defaultProps}
          phase="needs-price"
          disabled={true}
          disabledReason="Ordering is paused until 14:30."
        />,
      )

      const status = screen.getByTestId('price-bar-blocked')
      expect(status).toHaveAttribute('role', 'status')
      expect(status).toHaveTextContent('Ordering is paused until 14:30.')
      expect(status.id).toBeTruthy()

      const btn = screen.getByRole('button', { name: 'Get price' })
      expect(btn).toBeDisabled()
      expect(btn).toHaveAttribute('aria-describedby', status.id)
      // The reason appears directly before (above) the button in DOM order.
      expect(status.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('replaces a stale error alert while disabled with a reason', () => {
      render(
        <PriceSendBar
          {...defaultProps}
          phase="needs-price"
          disabled={true}
          disabledReason="Ordering is paused until 14:30."
          error="Old pricing error."
        />,
      )

      expect(screen.getByTestId('price-bar-blocked')).toHaveTextContent('Ordering is paused until 14:30.')
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByText('Old pricing error.')).not.toBeInTheDocument()
    })

    it('shows no reason line and omits aria-describedby when disabled without a reason (e.g. profile loading)', () => {
      render(
        <PriceSendBar
          {...defaultProps}
          phase="needs-price"
          disabled={true}
          disabledReason={null}
        />,
      )

      const btn = screen.getByRole('button', { name: 'Get price' })
      expect(btn).toBeDisabled()
      expect(btn).not.toHaveAttribute('aria-describedby')
      // Only the hidden, still empty, count line is a status.
      expect(screen.getByRole('status')).toBeEmptyDOMElement()
      expect(screen.queryByTestId('price-bar-blocked')).not.toBeInTheDocument()
    })

    it('shows no reason line and omits aria-describedby when enabled even if disabledReason was passed', () => {
      render(
        <PriceSendBar
          {...defaultProps}
          phase="needs-price"
          disabled={false}
          disabledReason="Ordering is paused until 14:30."
        />,
      )

      const btn = screen.getByRole('button', { name: 'Get price' })
      expect(btn).toBeEnabled()
      expect(btn).not.toHaveAttribute('aria-describedby')
      // Only the hidden, still empty, count line is a status.
      expect(screen.getByRole('status')).toBeEmptyDOMElement()
    })
  })

  // Spec 0095 (AC-22 to AC-24): the bar's words.
  describe('the hint, the count and an expired price (spec 0095)', () => {
    const HINT = 'Fill in the form to see the price'

    it('says the hint before a price, with Get price pressable', () => {
      render(<PriceSendBar {...defaultProps} phase="needs-price" />)
      expect(screen.getByText(HINT)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Get price' })).toBeEnabled()
    })

    it.each([
      ['a blocked reason', { disabled: true, disabledReason: 'Paused.' }],
      ['an error', { error: 'No price.' }],
      ['refused fields', { refusedCount: 2 }],
      ['a price being fetched', { phase: 'pricing' as const }],
    ])('has no hint beside %s', (_name, props) => {
      render(<PriceSendBar {...defaultProps} phase="needs-price" {...props} />)
      expect(screen.queryByText(HINT)).not.toBeInTheDocument()
    })

    it('counts refused fields, and says nothing of them beside a blocked reason', () => {
      const { rerender } = render(<PriceSendBar {...defaultProps} phase="needs-price" refusedCount={1} />)
      expect(screen.getByTestId('price-bar-count')).toHaveTextContent('Check 1 field')

      rerender(<PriceSendBar {...defaultProps} phase="needs-price" refusedCount={5} disabled disabledReason="Paused." />)
      expect(screen.queryByTestId('price-bar-count')).not.toBeInTheDocument()
      expect(screen.queryByText(/Check 5 fields/)).not.toBeInTheDocument()
    })

    it('keeps an expired price, struck through, with why, and offers a new one', () => {
      render(<PriceSendBar {...defaultProps} phase="expired" quote={sampleQuote} />)

      const price = screen.getByText(/€|EUR/)
      expect(price).toHaveClass('line-through')
      expect(screen.getByText('This price has expired')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /new price/i })).toBeEnabled()
    })
  })

  // Spec 0095 (AC-24): the count for the eye, and what a screen reader is told of it.
  describe('the count of refused fields', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    const seen = () => screen.queryByTestId('price-bar-count')
    // The spinner of a button at work is a status too, so the line is found by what it is.
    const spoken = () => document.querySelector('p[role="status"].sr-only')!.textContent
    const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms))
    const bar = (refusedCount: number, tries = 1) => (
      <PriceSendBar {...defaultProps} refusedCount={refusedCount} tries={tries} />
    )

    it('can be read by a screen reader where it stands, and follows each field', () => {
      const { rerender } = render(bar(3))
      expect(seen()).toHaveTextContent('Check 3 fields')
      expect(seen()!.closest('[aria-hidden]')).toBeNull()

      rerender(bar(2))
      expect(seen()).toHaveTextContent('Check 2 fields')
      rerender(bar(1))
      expect(seen()).toHaveTextContent('Check 1 field')
      rerender(bar(0))
      expect(seen()).toBeNull()
    })

    it('is said once after a moment, then the line is empty again, also at a step down', () => {
      const { rerender } = render(bar(3))
      expect(screen.getByRole('status')).toHaveClass('sr-only')
      wait(250)
      expect(spoken()).toBe('')
      wait(100) // 350 ms
      expect(spoken()).toBe('Check 3 fields')
      wait(1_800)
      expect(spoken()).toBe('Check 3 fields')
      wait(300)
      expect(spoken()).toBe('')

      rerender(bar(2))
      wait(5_000)
      expect(spoken()).toBe('')
      expect(seen()).toHaveTextContent('Check 2 fields')
    })

    it('is said again at the next refused press', () => {
      const { rerender } = render(bar(3, 1))
      wait(350)
      wait(2_100)
      expect(spoken()).toBe('')

      rerender(bar(3, 2))
      wait(350)
      expect(spoken()).toBe('Check 3 fields')
    })

    it('says the settled number only, when it steps down before being said', () => {
      const { rerender } = render(bar(7))
      wait(200)
      rerender(bar(6))
      wait(250)
      expect(spoken()).toBe('')
      wait(100)
      expect(spoken()).toBe('Check 6 fields')
      wait(2_100)
      expect(spoken()).toBe('')
      wait(5_000)
      expect(spoken()).toBe('')
    })

    it.each(['priced', 'expired'] as const)('shows beside a price that is %s', (phase) => {
      render(<PriceSendBar {...defaultProps} phase={phase} quote={sampleQuote} refusedCount={1} tries={1} />)
      expect(seen()).toHaveTextContent('Check 1 field')
      expect(screen.getByText(/3[.,]50/)).toBeInTheDocument()
      wait(350)
      expect(spoken()).toBe('Check 1 field')
    })

    it.each(['pricing', 'sending'] as const)('is neither shown nor said while %s', (phase) => {
      render(<PriceSendBar {...defaultProps} phase={phase} quote={sampleQuote} refusedCount={2} tries={1} />)
      expect(seen()).toBeNull()
      wait(1_000)
      expect(spoken()).toBe('')
    })
  })

  // A region that was not in the page is not always listened to, so the price's one stays while empty.
  it('keeps the price’s live region in the page while it is empty', () => {
    const { container } = render(<PriceSendBar {...defaultProps} />)
    const region = container.querySelector('[aria-live="polite"]')
    expect(region).toBeInTheDocument()
    expect(region).toBeEmptyDOMElement()
    expect(region).not.toHaveClass('empty:hidden')
  })
})
