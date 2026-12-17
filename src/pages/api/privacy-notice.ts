import type { NextApiRequest, NextApiResponse } from 'next'
import { forwardedForHeader } from '../../utils/forwardedFor'
import { getBackendBaseUrl } from '../../utils/partnerSession'

// Spec 0078 (AC-25): the restaurants' privacy notice, readable signed in or not. The backend's notice pages are public
// but sit outside the partner API the proxy forwards, and the browser does not know the backend's address, so this
// route reads the notice and passes on its text, whether it is a draft, and when it was approved.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ message: 'Method Not Allowed' })
  }
  // Greek unless English is asked for, as the backend does.
  const lang = req.query.lang === 'en' ? 'en' : 'el'
  try {
    const upstream = await fetch(`${getBackendBaseUrl()}/privacy/restaurants?lang=${lang}`, {
      // The backend counts readers by address (spec 0065): pass on the reader's own, or every reader shares this
      // server's one count and the notice stops loading for all of them (review of slice 4).
      headers: { Accept: 'application/json', ...forwardedForHeader(req) },
      signal: AbortSignal.timeout(10000),
    })
    // Checked before reading the body: a backend error page is not JSON.
    const body = upstream.ok ? await upstream.json().catch(() => null) : null
    // The backend wraps answers as { error, result }.
    const notice = body?.result
    if (typeof notice?.content !== 'string') {
      return res.status(502).json({ message: 'The notice could not be read.' })
    }
    return res.status(200).json({
      content: notice.content,
      isDraft: notice.isDraft === true,
      approvedAt: typeof notice.approvedAt === 'string' ? notice.approvedAt : null,
    })
  } catch {
    return res.status(502).json({ message: 'Backend unreachable.' })
  }
}
