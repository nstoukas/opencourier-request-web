// Chrome moves the keyboard focus to <body> when the focused button becomes `disabled`. jsdom leaves it on the button,
// so a test about where the focus is (row 392) would pass with `disabled` back. This makes jsdom do what Chrome does.
export function dropFocusWhenDisabled(): () => void {
  const observer = new MutationObserver(() => {
    const held = document.activeElement
    if (!held || held === document.body || !held.matches(':disabled') || !held.parentElement) return
    // jsdom's blur() does nothing on a disabled element. Focusing something else and removing it leaves <body>.
    const passing = document.createElement('input')
    held.parentElement.appendChild(passing)
    passing.focus()
    passing.remove()
  })
  observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['disabled'] })
  return () => observer.disconnect()
}
