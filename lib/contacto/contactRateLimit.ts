import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { createAdminClient } from '@/lib/supabase/admin'

export type ContactQuota =
  | { kind: 'allowed' }
  | { kind: 'limited'; retryAfter: number }
  | { kind: 'unavailable' }

export function getContactClientIp(headers: Headers): string | null {
  if (process.env.VERCEL === '1') {
    const value = headers.get('x-vercel-forwarded-for')
    if (!value || value !== value.trim() || value.includes(',') || !isIP(value)) return null
    return value
  }

  // Solo para desarrollo local: nunca se acepta una IP proporcionada por el navegador.
  if (process.env.NODE_ENV === 'production') return null
  const localIp = process.env.CONTACT_RATE_LIMIT_LOCAL_IP
  return localIp && isIP(localIp) ? localIp : null
}

export async function reserveContactQuota(headers: Headers): Promise<ContactQuota> {
  const ip = getContactClientIp(headers)
  const key = process.env.CONTACT_RATE_LIMIT_HMAC_KEY
  if (!ip || !key || key.length < 32 || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return { kind: 'unavailable' }
  }

  const ipHash = createHmac('sha256', key).update(ip).digest('hex')
  try {
    const { data, error } = await createAdminClient()
      .rpc('reserve_contact_quota', { p_ip_hash: ipHash })
      .abortSignal(AbortSignal.timeout(5000))
    if (error || !Array.isArray(data) || data.length !== 1 || typeof data[0]?.allowed !== 'boolean') {
      return { kind: 'unavailable' }
    }
    if (data[0].allowed) return { kind: 'allowed' }
    const retryAfter = data[0].retry_after_seconds
    if (!Number.isInteger(retryAfter) || retryAfter < 1 || retryAfter > 900) return { kind: 'unavailable' }
    return { kind: 'limited', retryAfter }
  } catch {
    return { kind: 'unavailable' }
  }
}
