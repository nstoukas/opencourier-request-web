// Row 248 (F14): the backend's clock, as near as the browser can tell. A rule the backend checks against its own
// "now" (the 3 hour ready time guard) must be cut on the same clock here, or a button shows that the server
// refuses, or hides while it would still work, whenever the restaurant's computer clock is off.
//
// Every partner call passes through the partner proxy, which hands on the backend's `Date` header. Each answer
// tells us how far the backend's clock is from the browser's; `serverNow()` is the browser's clock moved by that.
// Before any answer arrived the difference is 0, the browser's own clock.

// How far the backend's clock runs ahead of the browser's, in milliseconds (negative: behind).
let offsetMs = 0

// Note one answer's `Date` header. `sentAtMs` and `receivedAtMs` are the browser's clock around the call: the
// backend stamped the header somewhere between the two, so the midpoint is our best guess for that moment. The
// header counts whole seconds and drops the rest, so half a second is added back.
export function noteServerDate(dateHeader: string | null | undefined, sentAtMs: number, receivedAtMs: number): void {
  if (!dateHeader) return
  const serverMs = Date.parse(dateHeader)
  if (Number.isNaN(serverMs)) return
  offsetMs = serverMs + 500 - (sentAtMs + receivedAtMs) / 2
}

// "Now" on the backend's clock, in milliseconds since 1970 (what `Date.now()` gives).
export function serverNow(): number {
  return Date.now() + offsetMs
}

// For tests: forget what earlier answers said.
export function resetServerClock(): void {
  offsetMs = 0
}
