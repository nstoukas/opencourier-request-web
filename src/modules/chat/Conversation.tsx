import { Fragment, useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowClockwise, Package, PaperPlaneTilt, X } from '@phosphor-icons/react'
import { useTranslation } from 'react-i18next'
import { Button, Textarea } from '../../admin-web-components'
import type { ChatMessage } from '../../api/chatApi'
import { useFormat } from '../../i18n/useFormat'
import { cn } from '../../ui-shared-utils'
import { orderCodeOf } from '../../utils/orderCode'

export const CHAT_MESSAGE_MAX_LENGTH = 1000

const MESSAGE_BOX_ID = 'dispatch-message'
const ABOUT_ORDER_ID = 'dispatch-message-about'

export function focusMessageBox(): void {
  document.getElementById(MESSAGE_BOX_ID)?.focus()
}

// A message on its way. `reason` is the backend's own sentence when it refused the message (a 4xx),
// so the restaurant knows a retry will not help; a network failure has none.
// `deliveryId` is the order it was written about, kept here so a retry says the same order (spec 0096, AC-15).
export type Outgoing = {
  clientMessageId: string
  body: string
  deliveryId: string | null
  state: 'sending' | 'failed'
  reason?: string
}

interface ConversationProps {
  messages: ChatMessage[] | undefined
  loading: boolean
  failedToLoad: boolean
  pending: Outgoing[]
  text: string
  // The order the message being written is about, if any.
  aboutDeliveryId: string | null
  onTextChange: (text: string) => void
  onRemoveOrder: () => void
  onSubmit: () => void
  onRetry: (item: Outgoing) => void
}

/** The messages, day by day, and the box to write in. */
export function Conversation({ messages, loading, failedToLoad, pending, ...composer }: ConversationProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const endRef = useRef<HTMLDivElement>(null)
  const sent = messages ?? []

  // Row 401: a message that fails grows by its reason and Try again, so the list scrolls to its end then too.
  const failedCount = pending.filter((item) => item.state === 'failed').length

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length, pending.length, failedCount])

  // Dates are read on Greek time whatever the computer's zone (utils/format.ts), so days change when Volos's do.
  const today = format.date(new Date().toISOString())
  const dayLine = (day: string) => (
    <li className="text-center text-sm text-muted-foreground">{day === today ? t('chat.today') : day}</li>
  )

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {loading && !messages ? <p className="text-muted-foreground">{t('chat.loading')}</p> : null}
        {failedToLoad ? (
          <p role="status" className="text-destructive">
            {t('chat.unreachable')}
          </p>
        ) : null}
        {messages && messages.length === 0 && pending.length === 0 ? (
          <p className="text-muted-foreground">{t('chat.empty')}</p>
        ) : null}
        <ol className="space-y-4">
          {sent.map((message, index) => {
            const day = format.date(message.createdAt)
            return (
              // Fragment groups the day line and its message without an extra element, so both stay list items.
              <Fragment key={message.id}>
                {day !== format.date(sent[index - 1]?.createdAt) ? dayLine(day) : null}
                <MessageItem message={message} />
              </Fragment>
            )
          })}
          {/* What is on its way was written today, even when the last message is older. */}
          {pending.length > 0 && format.date(sent[sent.length - 1]?.createdAt) !== today ? dayLine(today) : null}
          {pending.map((item) => (
            <PendingItem key={item.clientMessageId} item={item} onRetry={() => composer.onRetry(item)} />
          ))}
        </ol>
        <div ref={endRef} />
      </div>
      <Composer {...composer} />
    </>
  )
}

type ComposerProps = Pick<ConversationProps, 'text' | 'aboutDeliveryId' | 'onTextChange' | 'onRemoveOrder' | 'onSubmit'>

function Composer({ text, aboutDeliveryId, onTextChange, onRemoveOrder, onSubmit }: ComposerProps) {
  const { t } = useTranslation()
  const code = orderCodeOf(aboutDeliveryId)

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      onSubmit()
    }
  }

  return (
    <form
      className="space-y-2 border-t p-4"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      {code ? (
        <div className="flex items-center gap-2 rounded-md bg-muted pl-3">
          <Package className="size-5 shrink-0" />
          <span id={ABOUT_ORDER_ID} data-testid="chat-about-order" className="min-w-0 flex-1 break-words">
            {t('chat.aboutOrder', { code })}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xl"
            className="shrink-0"
            aria-label={t('chat.removeOrder', { code })}
            title={t('chat.removeOrder', { code })}
            onClick={() => {
              onRemoveOrder()
              // This button goes away with the line, so the focus moves to the box.
              focusMessageBox()
            }}
          >
            <X className="size-5" />
          </Button>
        </div>
      ) : null}
      <label htmlFor={MESSAGE_BOX_ID} className="sr-only">
        {t('chat.messageLabel')}
      </label>
      <div className="flex items-end gap-2">
        <Textarea
          id={MESSAGE_BOX_ID}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t('chat.placeholder')}
          maxLength={CHAT_MESSAGE_MAX_LENGTH}
          // A screen reader reads the attached order together with the box.
          aria-describedby={code ? ABOUT_ORDER_ID : undefined}
          rows={2}
          className="min-w-0 flex-1 resize-none md:text-base"
        />
        <Button
          type="submit"
          size="icon-xl"
          className="shrink-0"
          aria-label={t('chat.send')}
          title={t('chat.send')}
          disabled={text.trim().length === 0}
        >
          <PaperPlaneTilt className="size-5" />
        </Button>
      </div>
    </form>
  )
}

/** One bubble: the restaurant's own on the right in ink, dispatch's on the left in grey, one not sent with a red edge. */
function Bubble({ mine, failed = false, children }: { mine: boolean; failed?: boolean; children: ReactNode }) {
  return (
    <p
      className={cn(
        'max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-4 py-2',
        mine ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm bg-secondary',
        failed && 'bg-background text-foreground ring-2 ring-inset ring-destructive',
      )}
    >
      {children}
    </p>
  )
}

function PendingItem({ item, onRetry }: { item: Outgoing; onRetry: () => void }) {
  const { t } = useTranslation()
  const failed = item.state === 'failed'
  const code = orderCodeOf(item.deliveryId)
  // filter(Boolean) drops the empty parts, so the dot stands only between two words.
  const meta = [failed ? '' : t('bar.sending'), code ? `#${code}` : ''].filter(Boolean).join(' · ')
  return (
    <li className="flex flex-col items-end gap-1">
      {meta ? <span className="text-sm text-muted-foreground">{meta}</span> : null}
      <Bubble mine failed={failed}>
        {item.body}
      </Bubble>
      {failed && item.reason ? <span className="text-right text-sm text-destructive">{item.reason}</span> : null}
      {failed ? (
        <Button
          type="button"
          variant="link"
          size="xl"
          className="h-auto min-h-12 gap-2 px-2 py-2 text-destructive"
          onClick={onRetry}
        >
          <ArrowClockwise className="shrink-0" />
          {t('chat.notSentRetry')}
        </Button>
      ) : null}
    </li>
  )
}

function MessageItem({ message }: { message: ChatMessage }) {
  const { t } = useTranslation()
  const format = useFormat()
  // The time only: the day stands on its own line above.
  const stamp = format.time(message.createdAt)
  // The order code the rider and dispatch also read (spec 0021), not the restaurant's free text reference.
  const code = orderCodeOf(message.deliveryId)
  const order = code ? ` · #${code}` : ''
  const mine = message.senderKind === 'PARTNER'
  return (
    <li className={cn('flex flex-col gap-1', mine ? 'items-end' : 'items-start')}>
      <span className="text-sm text-muted-foreground">
        {/* "You" for a screen reader, so it can tell the restaurant's messages from dispatch's. */}
        {mine ? <span className="sr-only">{t('chat.you')}</span> : null}
        {/* AC-5: a restaurant sees dispatch as "Dispatch", never a person, whatever senderName says. */}
        {mine ? stamp : t('chat.fromDispatch', { stamp })}
        {order}
        {/* AC-6: "read" once any dispatcher opened the thread after it. */}
        {mine && message.readByDispatch ? ` · ${t('chat.read')}` : ''}
      </span>
      <Bubble mine={mine}>{message.body}</Bubble>
    </li>
  )
}
