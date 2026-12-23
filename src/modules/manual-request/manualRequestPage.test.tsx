import React from 'react'
import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import ManualRequestPage from '../../pages/manual-request'

// Mock CreateDeliveryForm to isolate the page wrapper. The stand in draws the heading the page hands it, with a From
// line of its own, as the real form does with the line from its own profile read (spec 0095, AC-8).
jest.mock('./components/CreateDeliveryForm', () => ({
  CreateDeliveryForm: ({ heading }: { heading: (fromLine: React.ReactNode) => React.ReactNode }) => (
    <div data-testid="create-delivery-form">{heading('From: the form’s own read')}</div>
  ),
}))

// Pause and Busy have their own tests.
jest.mock('../availability/PauseAndBusy', () => ({
  PauseAndBusy: () => <div data-testid="pause-and-busy" />,
}))

// Mock next/head
jest.mock('next/head', () => ({
  __esModule: true,
  default: ({ children }: { children: Array<React.ReactElement> }) => <>{children}</>,
}))

describe('ManualRequestPage (/manual-request/index.tsx)', () => {
  it('is called New order, in the heading and the tab, with the form’s From line under it (spec 0095, AC-8)', () => {
    render(<ManualRequestPage />)

    const heading = screen.getByRole('heading', { level: 1, name: 'New order' })
    expect(screen.getByTestId('create-delivery-form')).toContainElement(heading)
    expect(document.querySelector('title')).toHaveTextContent('New order · OpenCourier')
    expect(screen.getByText('From: the form’s own read')).toBeInTheDocument()
    expect(screen.queryByText(/New Delivery/i)).not.toBeInTheDocument()
  })

  it('puts Pause and Busy beside the heading (AC-9), in a column at most 640 px (AC-11)', () => {
    render(<ManualRequestPage />)

    const heading = screen.getByRole('heading', { level: 1, name: 'New order' })
    const buttons = screen.getByTestId('pause-and-busy')
    // The same row as the heading.
    expect(heading.parentElement!.parentElement).toContainElement(buttons)
    expect(screen.getByTestId('create-delivery-form').parentElement).toHaveClass('max-w-[640px]')
  })
})
