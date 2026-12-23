// Spec 0096 (AC-15): the chat panel lives in the frame, and a button on any page can open it. This is the wire between
// the two: the frame provides `open`, a page calls it. Outside the signed in frame it does nothing.
import { createContext, useContext } from 'react'

export interface DispatchChat {
  // Opens Message dispatch. With a delivery, the message being written is about that order.
  open: (about?: { deliveryId: string }) => void
}

export const DispatchChatContext = createContext<DispatchChat>({ open: () => undefined })

export function useDispatchChat(): DispatchChat {
  return useContext(DispatchChatContext)
}
