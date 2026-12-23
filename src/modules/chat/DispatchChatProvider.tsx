import { createContext, useMemo, useState, type ReactNode } from 'react'
import { DispatchChatContext, type DispatchChat } from './dispatchChat'

// One press of a button on a page that opens Message dispatch.
export interface ChatRequest {
  // The order the message is about, or null when the button names none.
  deliveryId: string | null
  // The button that was pressed, so the focus can go back to it.
  opener: HTMLElement | null
}

// The last press, for the panel. Every press makes a new object, so pressing the same button twice opens it twice.
export const ChatRequestContext = createContext<ChatRequest | null>(null)

/** Joins the chat panel in the header with the buttons on the pages (spec 0096, AC-15). Both must stand inside it. */
export function DispatchChatProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ChatRequest | null>(null)
  // useMemo with an empty list keeps the same `chat` for good, so a press does not draw every page again.
  const chat = useMemo<DispatchChat>(
    () => ({
      open: (about) => {
        const focused = document.activeElement
        // The page's body has the focus when nothing else does. It is not a button to go back to.
        const opener = focused instanceof HTMLElement && focused !== document.body ? focused : null
        setRequest({ deliveryId: about?.deliveryId ?? null, opener })
      },
    }),
    [],
  )
  return (
    <DispatchChatContext.Provider value={chat}>
      <ChatRequestContext.Provider value={request}>{children}</ChatRequestContext.Provider>
    </DispatchChatContext.Provider>
  )
}
