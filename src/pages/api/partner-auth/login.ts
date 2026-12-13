import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import {
  buildSessionCookie,
  getBackendBaseUrl,
  getPartnerApiBasePath,
  sessionCookieMaxAge,
  unwrapBackendResult,
} from '../../../utils/partnerSession'
import { forwardedForHeader } from '../../../utils/forwardedFor'

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

// Row 246 rulings: a refusal of the email's shape carries this code, so the sign in page says the email looks wrong
// instead of "email and password do not match". Only the email: a password the backend refuses as too short (its
// MinLength(8)) can never be a restaurant's password, so "do not match" stays the right words for it.
const BAD_EMAIL_CODE = 'BAD_EMAIL'

// class-validator starts each refusal with the field's name ("email must be an email"), so an upstream 400 that
// names the email is one about the email's shape.
function namesTheEmail(message: string): boolean {
  return message.split('; ').some((part) => part.startsWith('email '))
}

// Next.js API route running exclusively on the Node server to handle partner authentication.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ message: 'Method Not Allowed' })
  }

  const parseResult = loginSchema.safeParse(req.body)
  if (!parseResult.success) {
    // `issues` lists what zod refused, each with the `path` of its field.
    const emailRefused = parseResult.error.issues.some((issue) => issue.path[0] === 'email')
    return res
      .status(400)
      .json({ message: 'Enter a valid email and password.', ...(emailRefused ? { code: BAD_EMAIL_CODE } : {}) })
  }

  const { email, password } = parseResult.data

  try {
    const upstreamUrl = `${getBackendBaseUrl()}${getPartnerApiBasePath()}/auth/login`
    const upstreamRes = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // The caller's own address, so the backend counts each restaurant's sign in apart (spec 0065).
        ...forwardedForHeader(req),
      },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(15000),
    })

    const body = await upstreamRes.json().catch(() => ({}))

    if (!upstreamRes.ok) {
      const rawMessage = body?.result?.[0]?.message ?? body?.message ?? 'Sign in failed.'
      const message = Array.isArray(rawMessage) ? rawMessage.join('; ') : String(rawMessage)
      const badEmail = upstreamRes.status === 400 && namesTheEmail(message)
      return res.status(upstreamRes.status).json({ message, ...(badEmail ? { code: BAD_EMAIL_CODE } : {}) })
    }

    const payload = unwrapBackendResult<{
      email?: string
      language?: string
      session?: { accessToken?: string; expiresIn?: number }
    }>(body)

    const accessToken = payload?.session?.accessToken
    // The backend's `expiresIn` field is in milliseconds; sessionCookieMaxAge converts it.
    const expiresInMs = payload?.session?.expiresIn

    if (!accessToken) {
      return res.status(502).json({ message: 'Backend did not return a session.' })
    }

    const maxAge = sessionCookieMaxAge(expiresInMs)
    const cookie = buildSessionCookie(accessToken, maxAge)

    res.setHeader('Set-Cookie', cookie)

    // The response body must contain ONLY email and the account's language (never accessToken, apiKey, or
    // session credentials). The language lets the sign in screen start the portal in it (spec 0054, cross check 2).
    const language = payload.language === 'el' || payload.language === 'en' ? payload.language : null
    return res.status(200).json({ email: payload.email ?? null, language })
  } catch {
    return res.status(502).json({ message: 'Backend unreachable.' })
  }
}
