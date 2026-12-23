// Spec 0096 (AC-15, AC-29): a message about one order, written from a button on that order's page. The real panel and
// the real wire between a page's button and it; only the chat's two server calls are faked.
import React from 'react'
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { fetchChatMessages, sendChatMessage, type ChatMessage } from '../../api/chatApi'
import { formatDate } from '../../utils/format'
import { orderCodeOf } from '../../utils/orderCode'
import { useDispatchChat } from './dispatchChat'
import { DispatchChatProvider } from './DispatchChatProvider'
import { MessageDispatch } from './MessageDispatch'

jest.mock('../../api/chatApi', () => ({
  fetchChatMessages: jest.fn(),
  sendChatMessage: jest.fn(),
}))

const FIRST = 'del-aaa111'
const SECOND = 'del-bbb222'
const ABOUT = (id: string) => `About order #${orderCodeOf(id)}`

// A page's button, as the order's page has it.
function PageButton({ id }: { id: string }) {
  const chat = useDispatchChat()
  return (
    <button type="button" onClick={() => chat.open({ deliveryId: id })}>
      Write about {id}
    </button>
  )
}

beforeEach(() => {
  jest.resetAllMocks()
  window.localStorage.clear()
  ;(fetchChatMessages as jest.Mock).mockResolvedValue([])
  ;(sendChatMessage as jest.Mock).mockResolvedValue({})
})

function show() {
  return render(
    <DispatchChatProvider>
      <MessageDispatch />
      <PageButton id={FIRST} />
      <PageButton id={SECOND} />
    </DispatchChatProvider>,
  )
}

// A click the way a person makes it: the button takes the focus, then is pressed.
function press(target: HTMLElement) {
  target.focus()
  fireEvent.click(target)
}

const box = () => screen.getByPlaceholderText('Write to Dispatch')
const attached = () => screen.queryByTestId('chat-about-order')?.textContent ?? null
const type = (text: string) => fireEvent.change(box(), { target: { value: text } })
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send' }))
const pageButton = (id: string) => screen.getByRole('button', { name: `Write about ${id}`, hidden: true })
const headerButton = () => screen.getByRole('button', { name: 'Message Dispatch', hidden: true })
const sent = (call = 0) => (sendChatMessage as jest.Mock).mock.calls[call][0]

async function openFrom(id: string) {
  press(pageButton(id))
  await screen.findByPlaceholderText('Write to Dispatch')
}

async function openFromHeader() {
  press(headerButton())
  await screen.findByPlaceholderText('Write to Dispatch')
}

async function close() {
  fireEvent.keyDown(box(), { key: 'Escape', code: 'Escape' })
  await waitFor(() => expect(screen.queryByPlaceholderText('Write to Dispatch')).not.toBeInTheDocument())
}

describe('a message about an order (spec 0096, AC-15)', () => {
  it('shows the attached order over the box and sends its deliveryId, then lets it go', async () => {
    show()
    await openFrom(FIRST)

    expect(attached()).toBe(ABOUT(FIRST))
    expect(box()).toHaveFocus()
    expect(box()).toHaveAccessibleDescription(ABOUT(FIRST))

    type('Where is the rider?')
    send()

    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({ body: 'Where is the rider?', deliveryId: FIRST })
    expect(attached()).toBeNull()
  })

  it('after its own button takes it off, the message is sent with no deliveryId', async () => {
    show()
    await openFrom(FIRST)

    press(screen.getByRole('button', { name: `Remove order #${orderCodeOf(FIRST)} from the message` }))

    expect(attached()).toBeNull()
    expect(box()).toHaveFocus()
    type('Something else')
    send()
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
    expect(sent()).not.toHaveProperty('deliveryId')
  })

  it('a draft keeps its order when the panel closes and opens', async () => {
    show()
    await openFrom(FIRST)
    type('Half written')
    await close()

    await openFromHeader()

    expect(box()).toHaveValue('Half written')
    expect(attached()).toBe(ABOUT(FIRST))
    send()
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({ deliveryId: FIRST })
  })

  it.each([[''], ['   ']])('closing with an empty box (%p) drops the order', async (text) => {
    show()
    await openFrom(FIRST)
    type(text)
    await close()

    await openFromHeader()

    expect(attached()).toBeNull()
  })

  it('a draft written about one order keeps it when opened from another order\'s button', async () => {
    show()
    await openFrom(FIRST)
    type('About the sauce')
    await close()

    await openFrom(SECOND)

    expect(attached()).toBe(ABOUT(FIRST))
    expect(box()).toHaveValue('About the sauce')
    send()
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({ deliveryId: FIRST })
  })

  it.each([[''], ['   ']])('an empty box (%p) takes the order of the button just pressed', async (text) => {
    show()
    await openFrom(FIRST)
    type(text)

    // The panel was not closed in between, so the first order is still attached when the second button is pressed.
    fireEvent.click(pageButton(SECOND))

    await waitFor(() => expect(attached()).toBe(ABOUT(SECOND)))
  })

  it('a draft about no order takes the order of the button pressed', async () => {
    show()
    await openFromHeader()
    type('General question')
    await close()

    await openFrom(SECOND)

    expect(attached()).toBe(ABOUT(SECOND))
    expect(box()).toHaveValue('General question')
  })

  it('a draft about an order, opened again from the same order, stays about it', async () => {
    show()
    await openFrom(FIRST)
    type('Still about it')
    await close()

    await openFrom(FIRST)

    expect(attached()).toBe(ABOUT(FIRST))
    expect(box()).toHaveValue('Still about it')
  })

  it('a retry keeps the order it was written with, and its clientMessageId', async () => {
    ;(sendChatMessage as jest.Mock).mockRejectedValueOnce(new Error('Failed to fetch'))
    show()
    await openFrom(FIRST)
    type('First try')
    send()
    const retry = await screen.findByRole('button', { name: 'Not sent, tap to retry' })
    await close()

    // The box now holds a message about another order.
    await openFrom(SECOND)
    expect(attached()).toBe(ABOUT(SECOND))
    press(await screen.findByRole('button', { name: 'Not sent, tap to retry' }))

    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(2))
    expect(retry).toBeDefined()
    expect(sent(1)).toEqual({ body: 'First try', deliveryId: FIRST, clientMessageId: sent(0).clientMessageId })
  })

  it("closing gives the focus back to the page's button that opened it", async () => {
    show()
    await openFrom(SECOND)

    await close()

    await waitFor(() => expect(pageButton(SECOND)).toHaveFocus())
  })

  it("opened from the header afterwards, closing gives the focus to the header's button", async () => {
    show()
    await openFrom(FIRST)
    await close()

    await openFromHeader()
    await close()

    await waitFor(() => expect(headerButton()).toHaveFocus())
  })

  it('outside the signed in frame the button does nothing and nothing breaks', () => {
    render(<PageButton id={FIRST} />)

    fireEvent.click(screen.getByRole('button'))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('day lines (spec 0096, AC-29)', () => {
  it('a message on its way stands under "Today", after an older day', async () => {
    const old: ChatMessage = {
      id: 'm-old',
      senderKind: 'DISPATCH',
      senderName: 'Dispatch',
      body: 'From before',
      deliveryId: null,
      orderReference: null,
      createdAt: '2026-10-15T09:30:00.000Z',
    }
    ;(fetchChatMessages as jest.Mock).mockResolvedValue([old])
    ;(sendChatMessage as jest.Mock).mockReturnValue(new Promise(() => {}))
    show()
    await openFrom(FIRST)
    await screen.findByText('From before')

    type('New one')
    send()

    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      formatDate(old.createdAt),
      expect.stringContaining('From before'),
      'Today',
      expect.stringContaining('New one'),
    ])
    // The message on its way says which order it is about.
    expect(items[3]).toHaveTextContent(`#${orderCodeOf(FIRST)}`)
  })
})
