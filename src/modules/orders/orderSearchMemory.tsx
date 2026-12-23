import { createContext, useContext, useRef, type MutableRefObject, type ReactNode } from 'react'

// Spec 0097 (AC-22): what was typed in My Orders' search, so Back from an order shows the same search. In memory only,
// never in the address or the browser's storage: it can be a customer's name.
const OrderSearchMemoryContext = createContext<MutableRefObject<string> | null>(null)

/** Stands in the signed in frame, around every page: signing out takes it off the screen, and the text with it. */
export function OrderSearchMemory({ children }: { children: ReactNode }) {
  // useRef = a box whose content survives renders; writing in it draws nothing again.
  const text = useRef('')
  return <OrderSearchMemoryContext.Provider value={text}>{children}</OrderSearchMemoryContext.Provider>
}

/** The box with the last text, or null outside the frame. */
export function useOrderSearchMemory(): MutableRefObject<string> | null {
  return useContext(OrderSearchMemoryContext)
}
