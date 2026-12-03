import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockRpc, mockAbortSignal } = vi.hoisted(() => ({ mockRpc: vi.fn(), mockAbortSignal: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc: mockRpc }) }))

import { getContactClientIp, reserveContactQuota } from '../contactRateLimit'

describe('IP del contacto', () => {
  beforeEach(() => {
    process.env.VERCEL = '1'
    delete process.env.CONTACT_RATE_LIMIT_LOCAL_IP
  })

  it('acepta solo la cabecera de Vercel con una IP válida', () => {
    expect(getContactClientIp(new Headers({ 'x-vercel-forwarded-for': '203.0.113.7' }))).toBe('203.0.113.7')
    expect(getContactClientIp(new Headers({ 'x-vercel-forwarded-for': '2001:db8::1' }))).toBe('2001:db8::1')
    expect(getContactClientIp(new Headers({ 'x-forwarded-for': '203.0.113.7' }))).toBeNull()
    expect(getContactClientIp(new Headers({ 'x-vercel-forwarded-for': '203.0.113.7, 198.51.100.2' }))).toBeNull()
    expect(getContactClientIp(new Headers({ 'x-vercel-forwarded-for': 'invalid' }))).toBeNull()
  })

  it('solo usa la IP local configurada de forma explícita fuera de producción', () => {
    delete process.env.VERCEL
    process.env.CONTACT_RATE_LIMIT_LOCAL_IP = '127.0.0.1'
    expect(getContactClientIp(new Headers({ 'x-vercel-forwarded-for': '8.8.8.8' }))).toBe('127.0.0.1')
  })
})

describe('reserva de cuota', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.VERCEL = '1'
    process.env.CONTACT_RATE_LIMIT_HMAC_KEY = 'a'.repeat(32)
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-role'
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
    mockRpc.mockReturnValue({ abortSignal: mockAbortSignal })
  })

  const headers = (ip: string) => new Headers({ 'x-vercel-forwarded-for': ip })

  it('envía solo HMAC SHA-256 a la RPC y distingue IPs', async () => {
    mockAbortSignal.mockResolvedValue({ data: [{ allowed: true, retry_after_seconds: 0 }], error: null })
    expect(await reserveContactQuota(headers('203.0.113.7'))).toEqual({ kind: 'allowed' })
    expect(await reserveContactQuota(headers('203.0.113.8'))).toEqual({ kind: 'allowed' })
    const hashes = mockRpc.mock.calls.map(call => call[1].p_ip_hash)
    expect(hashes[0]).toMatch(/^[a-f0-9]{64}$/)
    expect(hashes[0]).not.toBe(hashes[1])
    expect(JSON.stringify(mockRpc.mock.calls)).not.toContain('203.0.113.')
  })

  it('traduce el rechazo y el fallo de Supabase sin abrir el envío', async () => {
    mockAbortSignal.mockResolvedValueOnce({ data: [{ allowed: false, retry_after_seconds: 42 }], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'failed' } })
    expect(await reserveContactQuota(headers('203.0.113.7'))).toEqual({ kind: 'limited', retryAfter: 42 })
    expect(await reserveContactQuota(headers('203.0.113.7'))).toEqual({ kind: 'unavailable' })
  })

  it('falla cerrado si falta IP o configuración', async () => {
    expect(await reserveContactQuota(new Headers())).toEqual({ kind: 'unavailable' })
    delete process.env.CONTACT_RATE_LIMIT_HMAC_KEY
    expect(await reserveContactQuota(headers('203.0.113.7'))).toEqual({ kind: 'unavailable' })
    expect(mockRpc).not.toHaveBeenCalled()
  })
})
