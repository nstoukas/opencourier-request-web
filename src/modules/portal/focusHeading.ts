// Spec 0095 (AC-6, AC-10): where the keyboard focus goes when the button that held it is gone, so it never falls back to
// the top of the document. The page's heading, else the page itself (both take focus from code only, tabIndex -1).
export function focusPageHeading(): void {
  const main = document.getElementById('main')
  const heading = main?.querySelector<HTMLElement>('h1[tabindex]')
  ;(heading ?? main)?.focus()
}
