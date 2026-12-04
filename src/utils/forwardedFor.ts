import type { IncomingMessage } from 'http'

// Spec 0065 (row 206): every restaurant reaches the backend from this server's one address, so this server passes the
// caller's own address on, and the backend counts each caller by it (the backend believes it only from the hops its
// TRUST_PROXY lists). The address is appended to any X-Forwarded-For a proxy in front of this server already sent, as
// every proxy does; the backend reads the chain from the right, so a made up entry on the left is never believed.
// Node writes an IPv4 caller on an IPv6 socket as `::ffff:1.2.3.4`; the prefix is dropped. No address seen: no header
// at all, since a chain with nothing of this server's own could be written entirely by the browser (row 206 review).
export function forwardedForHeader(req: IncomingMessage): Record<string, string> {
  const remote = req.socket?.remoteAddress?.replace(/^::ffff:/, '')
  const incoming = req.headers['x-forwarded-for']
  const chain = (Array.isArray(incoming) ? incoming.join(', ') : incoming ?? '').trim()
  if (!remote) return {}
  return { 'X-Forwarded-For': chain ? `${chain}, ${remote}` : remote }
}
