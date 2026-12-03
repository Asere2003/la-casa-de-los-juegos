const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

type SiteverifyResponse = {
  success?: boolean
  hostname?: string
  action?: string
}

export type TurnstileResult = 'valid' | 'invalid' | 'unavailable' | 'unconfigured'

export async function verifyTurnstile(token: unknown, action: 'contacto' | 'newsletter'): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL

  if (!secret || !siteKey || !siteUrl) return 'unconfigured'
  if (typeof token !== 'string' || !token || token.length > 2048) return 'invalid'

  let allowedHostname: string
  try {
    allowedHostname = new URL(siteUrl).hostname.toLowerCase()
  } catch {
    return 'unconfigured'
  }

  const allowedHostnames = new Set([allowedHostname])
  if (process.env.NODE_ENV !== 'production') {
    allowedHostnames.add('localhost')
    allowedHostnames.add('127.0.0.1')
  }

  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    })
    if (!response.ok) return 'unavailable'

    const result: SiteverifyResponse = await response.json()
    if (result.success !== true) return 'invalid'
    if (typeof result.hostname !== 'string' || !allowedHostnames.has(result.hostname.toLowerCase())) return 'invalid'
    if (result.action !== action) return 'invalid'
    return 'valid'
  } catch {
    return 'unavailable'
  }
}

export function verifyContactTurnstile(token: unknown): Promise<TurnstileResult> {
  return verifyTurnstile(token, 'contacto')
}
