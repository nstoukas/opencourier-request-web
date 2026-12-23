import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { CustomerNoticeCard } from './CustomerNoticeCard'
import * as privacyApi from '../../api/privacyNoticeApi'

// Spec 0078, AC-25: a short sentence and the customers' notice link, in Greek and English, each with a copy button.

jest.mock('../../api/privacyNoticeApi', () => ({
  fetchRestaurantNotice: jest.fn(),
}))
const mockToast = jest.fn()
jest.mock('../../admin-web-components', () => {
  const actual = jest.requireActual('../../admin-web-components')
  return { ...actual, useToast: () => ({ toast: mockToast }) }
})

const fetchNotice = privacyApi.fetchRestaurantNotice as jest.Mock
const URL_ = 'https://coop.example/privacy/customers'

describe('CustomerNoticeCard (AC-25)', () => {
  let writeText: jest.Mock
  beforeEach(() => {
    fetchNotice.mockReset()
    mockToast.mockReset()
    writeText = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  })

  it('shows a sentence with the link in Greek and in English', async () => {
    fetchNotice.mockResolvedValue({ customerNoticeUrl: URL_ })
    render(<CustomerNoticeCard />)
    expect(await screen.findByText('For your customers')).toBeInTheDocument()
    // Greek link is the bare link; English adds ?lang=en.
    expect(screen.getByText(/Δίνουμε το όνομα.*https:\/\/coop\.example\/privacy\/customers$/)).toBeInTheDocument()
    expect(screen.getByText(/We give your name.*https:\/\/coop\.example\/privacy\/customers\?lang=en$/)).toBeInTheDocument()
  })

  it('the Greek copy button copies the sentence and the customer link', async () => {
    fetchNotice.mockResolvedValue({ customerNoticeUrl: URL_ })
    render(<CustomerNoticeCard />)
    fireEvent.click(await screen.findByRole('button', { name: /Copy In Greek/ }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    const copied = writeText.mock.calls[0][0] as string
    expect(copied).toContain(URL_)
    expect(copied).not.toContain('?lang=en')
    expect(copied).toContain('Δίνουμε το όνομα')
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: 'Copied' }))
  })

  it('the English copy button copies the English sentence and the English link', async () => {
    fetchNotice.mockResolvedValue({ customerNoticeUrl: URL_ })
    render(<CustomerNoticeCard />)
    fireEvent.click(await screen.findByRole('button', { name: /Copy In English/ }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    const copied = writeText.mock.calls[0][0] as string
    expect(copied).toContain(`${URL_}?lang=en`)
    expect(copied).toContain('We give your name')
  })

  it('tells the restaurant when copying is refused, instead of failing quietly', async () => {
    fetchNotice.mockResolvedValue({ customerNoticeUrl: URL_ })
    writeText.mockRejectedValue(new Error('denied'))
    render(<CustomerNoticeCard />)
    fireEvent.click(await screen.findByRole('button', { name: /Copy In English/ }))
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })))
  })

  it('shows nothing while the co-op has no public address set', async () => {
    fetchNotice.mockResolvedValue({ customerNoticeUrl: null })
    const { container } = render(<CustomerNoticeCard />)
    await waitFor(() => expect(fetchNotice).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('shows an alert when the link cannot be loaded', async () => {
    fetchNotice.mockRejectedValue(new Error('down'))
    render(<CustomerNoticeCard />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('Try again asks again and moves the focus to the page\'s heading', async () => {
    fetchNotice.mockRejectedValueOnce(new Error('down'))
    fetchNotice.mockResolvedValue({ customerNoticeUrl: URL_ })
    render(
      <main id="main">
        <h1 tabIndex={-1}>Privacy</h1>
        <CustomerNoticeCard />
      </main>,
    )
    const tryAgain = await screen.findByRole('button', { name: 'Try again' })
    tryAgain.focus()

    fireEvent.click(tryAgain)

    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(await screen.findByText('For your customers')).toBeInTheDocument()
    expect(fetchNotice).toHaveBeenCalledTimes(2)
  })
})
