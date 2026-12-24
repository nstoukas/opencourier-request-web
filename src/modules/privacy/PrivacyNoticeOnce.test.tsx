import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { PrivacyNoticeOnce } from './PrivacyNoticeOnce'
import * as privacyApi from '../../api/privacyNoticeApi'

// Spec 0078, AC-24: the one time screen. The notice and its showVersion come from the server; what the browser
// remembers is kept in localStorage under oc_privacy_seen.

const mockRouter = { pathname: '/manual-request/deliveries' }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))

jest.mock('../../api/privacyNoticeApi', () => ({
  fetchRestaurantNotice: jest.fn(),
}))

const fetchNotice = privacyApi.fetchRestaurantNotice as jest.Mock

function notice(over: Partial<privacyApi.RestaurantNotice> = {}): privacyApi.RestaurantNotice {
  return {
    content: '# Heading\n\nWe keep your orders for 1 month.',
    isDraft: false,
    approvedAt: '2026-12-01T10:00:00.000Z',
    showVersion: 'v1',
    customerNoticeUrl: null,
    ...over,
  }
}

const TITLE = 'Our privacy notice'

async function renderOnce() {
  const view = render(<PrivacyNoticeOnce />)
  // Let the read of the notice finish.
  await act(async () => {
    await Promise.resolve()
  })
  return view
}

describe('PrivacyNoticeOnce (AC-24)', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    fetchNotice.mockReset()
    window.localStorage.clear()
    mockRouter.pathname = '/manual-request/deliveries'
    document.querySelectorAll('[data-test-dialog]').forEach((n) => n.remove())
  })

  it('shows an approved notice once, on its own, with the approval date', async () => {
    fetchNotice.mockResolvedValue(notice())
    await renderOnce()
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText(TITLE)).toBeInTheDocument()
    expect(screen.getByText(/We keep your orders for 1 month/)).toBeInTheDocument()
    expect(screen.getByText(/Approved .*2026/)).toBeInTheDocument()
  })

  it('one tap closes it, remembers the version in oc_privacy_seen, and sends nothing to the server', async () => {
    fetchNotice.mockResolvedValue(notice({ showVersion: 'v7' }))
    const fetchSpy = jest.fn()
    ;(global as any).fetch = fetchSpy
    await renderOnce()
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(window.localStorage.getItem('oc_privacy_seen')).toBe('v7')
    // Closing it is not reported anywhere: no one record of who read it.
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(fetchNotice).toHaveBeenCalledTimes(1)
  })

  it('does not show again for the same showVersion (a reload after it was closed)', async () => {
    window.localStorage.setItem('oc_privacy_seen', 'v1')
    fetchNotice.mockResolvedValue(notice({ showVersion: 'v1' }))
    await renderOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows again when the server sends a new showVersion', async () => {
    window.localStorage.setItem('oc_privacy_seen', 'v1')
    fetchNotice.mockResolvedValue(notice({ showVersion: 'v2' }))
    await renderOnce()
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('never shows a draft, even with a showVersion', async () => {
    fetchNotice.mockResolvedValue(notice({ isDraft: true, approvedAt: null, showVersion: 'v1' }))
    await renderOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('never shows when the server has no showVersion (nothing approved yet)', async () => {
    fetchNotice.mockResolvedValue(notice({ showVersion: null }))
    await renderOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each(['/manual-request', '/privacy'])('never shows on %s', async (path) => {
    mockRouter.pathname = path
    fetchNotice.mockResolvedValue(notice())
    await renderOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows on the next page change after the order form', async () => {
    mockRouter.pathname = '/manual-request'
    fetchNotice.mockResolvedValue(notice())
    const view = await renderOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    mockRouter.pathname = '/manual-request/deliveries'
    view.rerender(<PrivacyNoticeOnce />)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('does not open over a dialog that is already open, then shows on the next page change', async () => {
    const other = document.createElement('div')
    other.setAttribute('role', 'dialog')
    other.setAttribute('data-test-dialog', '1')
    document.body.appendChild(other)
    fetchNotice.mockResolvedValue(notice())
    const view = await renderOnce()
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument()

    other.remove()
    mockRouter.pathname = '/manual-request/customers'
    view.rerender(<PrivacyNoticeOnce />)
    expect(await screen.findByText(TITLE)).toBeInTheDocument()
  })

  it('does not open over an alert dialog (the cancel and delete confirmations), then shows on the next page change', async () => {
    const other = document.createElement('div')
    other.setAttribute('role', 'alertdialog')
    other.setAttribute('data-test-dialog', '1')
    document.body.appendChild(other)
    fetchNotice.mockResolvedValue(notice())
    const view = await renderOnce()
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument()

    other.remove()
    mockRouter.pathname = '/manual-request/customers'
    view.rerender(<PrivacyNoticeOnce />)
    expect(await screen.findByText(TITLE)).toBeInTheDocument()
  })

  describe('never covers a form being filled in (focus in a field)', () => {
    const fields: Array<[string, () => HTMLElement]> = [
      ['an input', () => document.createElement('input')],
      ['a text area', () => document.createElement('textarea')],
      ['a select', () => document.createElement('select')],
      [
        'an editable element',
        () => {
          const div = document.createElement('div')
          div.setAttribute('contenteditable', 'true')
          div.tabIndex = 0
          return div
        },
      ],
    ]

    it.each(fields)('waits while focus is in %s, and opens on the next page change after it leaves', async (_name, make) => {
      const field = make()
      field.setAttribute('data-test-dialog', '1')
      document.body.appendChild(field)
      field.focus()
      expect(document.activeElement).toBe(field)
      fetchNotice.mockResolvedValue(notice())
      const view = await renderOnce()
      expect(screen.queryByText(TITLE)).not.toBeInTheDocument()

      field.blur()
      mockRouter.pathname = '/manual-request/customers'
      view.rerender(<PrivacyNoticeOnce />)
      expect(await screen.findByText(TITLE)).toBeInTheDocument()
      field.remove()
    })

    it('still opens when focus is on something that is not a field (a button)', async () => {
      const button = document.createElement('button')
      button.setAttribute('data-test-dialog', '1')
      document.body.appendChild(button)
      button.focus()
      fetchNotice.mockResolvedValue(notice())
      await renderOnce()
      expect(await screen.findByText(TITLE)).toBeInTheDocument()
      button.remove()
    })
  })

  it('does not crash when storage throws (private window), and still opens and closes', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    fetchNotice.mockResolvedValue(notice())
    await renderOnce()
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows nothing and does not crash when the notice cannot be read', async () => {
    fetchNotice.mockRejectedValue(new Error('offline'))
    await renderOnce()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  // Row 401 (R2-5): sticky counts from inside the dialog's 24 px padding. jsdom lays nothing out: this pins the class,
  // the gap itself needs a browser.
  it("pins the button's bar past the dialog's padding, to its bottom edge", async () => {
    fetchNotice.mockResolvedValue(notice())
    await renderOnce()

    const bar = (await screen.findByRole('button', { name: 'OK' })).parentElement!
    expect(bar).toHaveClass('sticky', '-bottom-6', '-mb-6')
    expect(bar).not.toHaveClass('bottom-0')
  })
})
