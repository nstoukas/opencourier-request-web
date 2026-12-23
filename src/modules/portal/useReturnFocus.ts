import { useState } from 'react'
import { focusPageHeading } from './focusHeading'

/**
 * For a dialog a page mounts only while it is open. Radix gives the focus back only to its own Trigger, which such a
 * dialog has not, so the keyboard would land at the top of the document. Pass the answer to `onCloseAutoFocus`: the
 * focus goes back to the button that opened the dialog, or to the page's heading when that button is gone. A page that
 * moves the focus itself after the button went passes its own `whenGone`.
 */
export function useReturnFocus(whenGone: () => void = focusPageHeading) {
  // useState with a function runs it once, on the first render, while the button still has the focus.
  const [opener] = useState<Element | null>(() => (typeof document === 'undefined' ? null : document.activeElement))
  return (event: Event) => {
    event.preventDefault()
    // Safari gives a clicked button no focus. Then nothing had it, and nothing gets it.
    if (!(opener instanceof HTMLElement) || opener === document.body) return
    if (opener.isConnected) opener.focus()
    else whenGone()
  }
}
