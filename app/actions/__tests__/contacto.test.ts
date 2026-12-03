import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockSendContacto, mockReserveQuota } = vi.hoisted(() => ({ mockSendContacto: vi.fn(), mockReserveQuota: vi.fn() }))
vi.mock('@/lib/contacto/contactRateLimit', () => ({ reserveContactQuota: mockReserveQuota }))
vi.mock('@/lib/email/sendContacto', () => ({ sendContacto: mockSendContacto }))
vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))

import { enviarContacto } from '../contacto'

function form(token?: string) {
  const data = new FormData()
  data.set('nombre', 'Ana')
  data.set('email', 'ana@example.com')
  data.set('mensaje', 'Mensaje de prueba')
  if (token) data.set('turnstileToken', token)
  return data
}

describe('enviarContacto: vía alternativa', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockSendContacto.mockReset()
    mockReserveQuota.mockReset()
    mockReserveQuota.mockResolvedValue({ kind: 'allowed' })
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'test-site-key'
    process.env.NEXT_PUBLIC_SITE_URL = 'https://lacasadelosjuegos.com'
    vi.stubGlobal('fetch', vi.fn())
  })

  it('no envía correo sin token', async () => {
    expect((await enviarContacto({ success: false, error: null }, form())).success).toBe(false)
    expect(mockSendContacto).not.toHaveBeenCalled()
  })

  it('no envía correo con token rechazado', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ success: false }), { status: 200 }))
    expect((await enviarContacto({ success: false, error: null }, form('token'))).success).toBe(false)
    expect(mockSendContacto).not.toHaveBeenCalled()
  })

  it('solo envía correo tras la verificación correcta', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ success: true, hostname: 'lacasadelosjuegos.com', action: 'contacto' }), { status: 200 }))
    expect((await enviarContacto({ success: false, error: null }, form('token'))).success).toBe(true)
    expect(mockSendContacto).toHaveBeenCalledOnce()
  })
})

describe('enviarContacto: cuota', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockSendContacto.mockReset()
    mockReserveQuota.mockReset()
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'test-site-key'
    process.env.NEXT_PUBLIC_SITE_URL = 'https://lacasadelosjuegos.com'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, hostname: 'lacasadelosjuegos.com', action: 'contacto' }))))
  })

  it.each([{ kind: 'limited', retryAfter: 100 }, { kind: 'unavailable' }])('no envía correo con cuota %s', async (quota) => {
    mockReserveQuota.mockResolvedValue(quota)
    expect((await enviarContacto({ success: false, error: null }, form('token'))).success).toBe(false)
    expect(mockSendContacto).not.toHaveBeenCalled()
  })
})
