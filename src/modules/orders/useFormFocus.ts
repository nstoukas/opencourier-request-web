import { useEffect, useRef } from 'react'
import type { ChoicePillsHandle } from '../manual-request/components/ChoicePills'
import { focusPageHeading } from '../portal/focusHeading'

/**
 * Where the keyboard goes in a form that opens in place of its button (Report a product, Complaint about the rider): into
 * the form when it opens, to the thanks after a send, and back to the button after Cancel.
 */
export function useFormFocus(open: boolean, sent: boolean) {
  const openButton = useRef<HTMLButtonElement>(null)
  const firstField = useRef<ChoicePillsHandle>(null)
  const sentLine = useRef<HTMLParagraphElement>(null)
  const wasOpen = useRef(open)

  useEffect(() => {
    if (open === wasOpen.current) return
    wasOpen.current = open
    if (open) firstField.current?.focus()
    else if (sent) sentLine.current?.focus()
    else if (openButton.current) openButton.current.focus()
    else focusPageHeading()
  }, [open, sent])

  return { openButton, firstField, sentLine }
}
