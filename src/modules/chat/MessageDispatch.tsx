import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ChatCircle } from '@phosphor-icons/react'
import { fetchChatMessages, sendChatMessage } from '../../api/chatApi'
import { usePolledFetch } from '../../hooks/usePolledFetch'
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '../../admin-web-components'
import { useTranslation } from 'react-i18next'
import type { i18n as I18n } from 'i18next'
import { serverMessage } from '../../i18n/serverText'
import { chatSeenKey, hasUnseen, markSeen, newestFromDispatch, readChatSeen, type ChatSeen } from './chatSeen'
import { CHAT_MESSAGE_MAX_LENGTH, Conversation, focusMessageBox, type Outgoing } from './Conversation'
import { ChatRequestContext } from './DispatchChatProvider'

// Spec 0034 (chat), AC-14: the restaurant asks again every 5 s while the sheet is open, and every 30 s
// while it is closed (for the unread dot), only while the tab is visible (usePolledFetch).
export const OPEN_POLL_MS = 5_000
export const CLOSED_POLL_MS = 30_000

function newClientMessageId(): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
  return `restaurant-${random}`
}

// The backend's sentence for a refusal (4xx), or nothing for a network failure or a 401 (the frame
// handles a 401 by checking the session again).
function refusalOf(error: unknown, i18n: I18n): string | undefined {
  const status = (error as { statusCode?: number } | null)?.statusCode
  if (typeof status !== 'number' || status < 400 || status >= 500 || status === 401) return undefined
  return error instanceof Error ? serverMessage(error, i18n) : undefined
}

// Spec 0034 (chat), AC-14: Message Dispatch, in the signed in header. A side sheet with the restaurant's
// one conversation with the co-op's dispatch. No presets: those are for riders on the road.
// What is being sent lives here, not in the sheet, so closing the sheet never loses it (AC-19).
export function MessageDispatch({ email = null }: { email?: string | null }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const seenKey = chatSeenKey(email)
  const [seen, setSeen] = useState<ChatSeen | null>(null)
  useEffect(() => setSeen(readChatSeen(seenKey)), [seenKey])

  const load = useCallback(() => fetchChatMessages(), [])
  const { data, error, isLoading, refetch } = usePolledFetch(load, {
    enabled: true,
    intervalMs: open ? OPEN_POLL_MS : CLOSED_POLL_MS,
  })

  // Opening asks at once, instead of waiting up to 5 s; the answer already on screen stays meanwhile.
  useEffect(() => {
    if (open) void refetch()
  }, [open, refetch])

  // What is on screen while the sheet is open is seen, in this browser only.
  useEffect(() => {
    if (open && data) setSeen((current) => markSeen(data, current, seenKey))
  }, [open, data, seenKey])

  // A screen reader hears a new message from dispatch that arrives while the sheet is open, and not
  // the whole conversation again each time it loads.
  const [announcement, setAnnouncement] = useState('')
  const newestDispatchId = newestFromDispatch(data)?.id ?? null
  const lastDispatchId = useRef<string | null>(null)
  useEffect(() => {
    if (open && lastDispatchId.current && newestDispatchId && newestDispatchId !== lastDispatchId.current) {
      setAnnouncement(t('chat.newMessageAnnouncement'))
    }
    lastDispatchId.current = newestDispatchId
    // `t` too: after a language switch the announcement is worded in the new language (row 129 review).
  }, [open, newestDispatchId, t])
  useEffect(() => {
    if (!open) setAnnouncement('')
  }, [open])

  const [text, setText] = useState('')
  // Spec 0096 (AC-15): the order the message being written is about. It lives here beside the text, so a draft that
  // survives a close keeps its order.
  const [aboutDeliveryId, setAboutDeliveryId] = useState<string | null>(null)
  // useRef holds the newest text for the effect below, which must run on a press only and not on every letter.
  const textRef = useRef(text)
  textRef.current = text
  // The page's button that opened the panel, or null when the header's own did.
  const openerRef = useRef<HTMLElement | null>(null)
  // useContext reads the nearest provider's value: here the last press of a button on a page.
  const request = useContext(ChatRequestContext)
  useEffect(() => {
    if (!request) return
    openerRef.current = request.opener
    // A draft written about one order keeps that order, or dispatch would read it as being about the other. An empty box,
    // or a draft about nothing in particular, takes the order of the button just pressed.
    setAboutDeliveryId((current) => (current && textRef.current.trim() ? current : request.deliveryId ?? current))
    setOpen(true)
  }, [request])

  function onOpenChange(next: boolean) {
    if (next) openerRef.current = null
    // Closed with nothing written: the next message is not about this order.
    else if (text.trim().length === 0) setAboutDeliveryId(null)
    setOpen(next)
  }

  const [outgoing, setOutgoing] = useState<Outgoing[]>([])
  const shownClientIds = useMemo(
    () => new Set((data ?? []).map((message) => message.clientMessageId).filter(Boolean)),
    [data],
  )
  // A sent message leaves this list once the server's list holds it.
  const pending = outgoing.filter((item) => !shownClientIds.has(item.clientMessageId))
  const notSent = pending.some((item) => item.state === 'failed')

  async function deliver(item: Outgoing) {
    setOutgoing((list) =>
      list.map((entry) => (entry.clientMessageId === item.clientMessageId ? { ...entry, state: 'sending', reason: undefined } : entry)),
    )
    try {
      // The same clientMessageId on a retry: the server never makes a second message (AC-19).
      await sendChatMessage({
        body: item.body,
        clientMessageId: item.clientMessageId,
        // Named only when there is one, so a message about nothing in particular is sent as before.
        ...(item.deliveryId ? { deliveryId: item.deliveryId } : {}),
      })
      void refetch()
    } catch (sendError) {
      const reason = refusalOf(sendError, i18n)
      setOutgoing((list) =>
        list.map((entry) => (entry.clientMessageId === item.clientMessageId ? { ...entry, state: 'failed', reason } : entry)),
      )
    }
  }

  function submit() {
    const body = text.trim()
    if (body.length === 0 || body.length > CHAT_MESSAGE_MAX_LENGTH) return
    const item: Outgoing = { clientMessageId: newClientMessageId(), body, deliveryId: aboutDeliveryId, state: 'sending' }
    setOutgoing((list) => [...list, item])
    setText('')
    setAboutDeliveryId(null)
    // The empty box switches the Send button off, and a button that is off loses the keyboard focus.
    focusMessageBox()
    void deliver(item)
  }

  const unseen = !open && hasUnseen(data, seen)
  const showDot = !open && (unseen || notSent)
  const buttonName = !open && notSent
    ? t('chat.buttonNotSent')
    : unseen
      ? t('chat.buttonNewMessage')
      : t('chat.button')

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {/* SheetTrigger: Radix gives focus back to its trigger when the sheet closes (WCAG 2.4.3). */}
      <SheetTrigger asChild>
        {/* Spec 0095 (AC-1): an icon at every width; its name is read out and shows as the tooltip. */}
        <Button
          type="button"
          variant="ghost"
          size="icon-xl"
          className="relative shrink-0"
          aria-label={buttonName}
          title={buttonName}
        >
          <ChatCircle aria-hidden="true" className="size-6" />
          {showDot ? (
            <span aria-hidden="true" className="absolute right-2 top-2 size-2.5 rounded-full bg-destructive" />
          ) : null}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
        onOpenAutoFocus={(event) => {
          // Straight into the message box, the reason the sheet was opened.
          event.preventDefault()
          focusMessageBox()
        }}
        onCloseAutoFocus={(event) => {
          // Back to the page's button that opened it. When that is gone or can't take the focus, Radix gives it to the
          // header's button, as always.
          const opener = openerRef.current
          openerRef.current = null
          opener?.focus()
          if (opener && document.activeElement === opener) event.preventDefault()
        }}
      >
        {/* pr-16 keeps the words clear of the close button. */}
        <SheetHeader className="space-y-1 border-b p-4 pr-16 text-left">
          <SheetTitle className="text-lg">{t('chat.dispatch')}</SheetTitle>
          <SheetDescription>{t('chat.description')}</SheetDescription>
        </SheetHeader>
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
        <Conversation
          messages={data}
          loading={isLoading}
          failedToLoad={Boolean(error) && !data}
          pending={pending}
          text={text}
          aboutDeliveryId={aboutDeliveryId}
          onTextChange={setText}
          onRemoveOrder={() => setAboutDeliveryId(null)}
          onSubmit={submit}
          onRetry={(item) => void deliver(item)}
        />
      </SheetContent>
    </Sheet>
  )
}
