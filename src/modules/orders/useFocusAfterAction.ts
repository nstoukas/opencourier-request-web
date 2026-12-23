import { useEffect, useRef, type MouseEvent } from 'react'
import { focusPageHeading } from '../portal/focusHeading'

/**
 * Spec 0096 (AC-14): a button that goes because of its own action (Food ready, Cancel) would leave the keyboard at the top
 * of the document, so the focus moves to the page's heading. A button that goes for another reason (a poll says the order
 * ended) moves nothing, or the page would jump while somebody reads it.
 *
 * Put `onClickCapture` on the box around the buttons and call `onActed` when a button's action went through. `data` is the
 * page's answer: if the button is still there once a new one arrived, it stays.
 */
export function useFocusAfterAction(data: unknown) {
  const tapped = useRef<Element | null>(null)
  const acted = useRef(false)

  // No list at the end: this looks after every render, because the button can go with the tap's answer or the next read.
  useEffect(() => {
    if (!acted.current || !tapped.current || tapped.current.isConnected) return
    acted.current = false
    // Only when the focus was lost with the button, never away from something else, such as an open dialog.
    if (document.activeElement === document.body) focusPageHeading()
  })

  // Runs after the effect above, which has then already seen this answer.
  useEffect(() => {
    acted.current = false
  }, [data])

  return {
    // `Capture` hears the click before the button does, so the button is known when its action answers.
    onClickCapture: (event: MouseEvent) => {
      const target = event.target as Element
      // React also passes on a click in a dialog that a part in this box opened. That button is not one of the page's.
      if (!event.currentTarget.contains(target)) return
      tapped.current = target.closest('button')
    },
    onActed: () => {
      acted.current = true
    },
  }
}
