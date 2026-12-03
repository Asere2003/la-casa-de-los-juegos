import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockSend = vi.hoisted(() => vi.fn())
vi.mock('@/lib/email/sendNewsletterAdmin', () => ({ sendNewsletterAdmin: mockSend }))

import { suscribirNewsletter } from '../newsletter'

function form(token?: string, email = 'ana@example.com') {
  const data = new FormData()
  data.set('email', email)
  if (token) data.set('turnstileToken', token)
  return data
}

function verifyResponse(body: object) {
  return new Response(JSON.stringify(body), { status: 200 })
}

const initialState = { success: false, error: null }

describe('suscribirNewsletter: Turnstile', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockSend.mockReset()
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'test-site-key'
    process.env.NEXT_PUBLIC_SITE_URL = 'https://lacasadelosjuegos.com'
    vi.stubGlobal('fetch', vi.fn())
  })

  it('envía solo con token, hostname y acción newsletter válidos', async () => {
    vi.mocked(fetch).mockResolvedValue(verifyResponse({ success: true, hostname: 'lacasadelosjuegos.com', action: 'newsletter' }))
    expect(await suscribirNewsletter(initialState, form('token'))).toEqual({ success: true, error: null })
    expect(mockSend).toHaveBeenCalledWith('ana@example.com')
  })

  it('rechaza un token ausente sin llamar a Cloudflare ni Resend', async () => {
    expect((await suscribirNewsletter(initialState, form())).error).toBe('verification_failed')
    expect(fetch).not.toHaveBeenCalled()
    expect(mockSend).not.toHaveBeenCalled()
  })

  it.each([
    [{ success: false, 'error-codes': ['invalid-input-response'] }, 'inválido'],
    [{ success: false, 'error-codes': ['timeout-or-duplicate'] }, 'caducado o reutilizado'],
    [{ success: true, hostname: 'otro.example', action: 'newsletter' }, 'hostname incorrecto'],
    [{ success: true, hostname: 'lacasadelosjuegos.com', action: 'contacto' }, 'acción incorrecta'],
  ])('rechaza %s (%s) sin enviar correo', async (result, description) => {
    expect(description).toBeTruthy()
    vi.mocked(fetch).mockResolvedValue(verifyResponse(result))
    expect((await suscribirNewsletter(initialState, form('token'))).error).toBe('verification_failed')
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('rechaza un fallo de Cloudflare sin enviar correo', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('network failure'))
    expect((await suscribirNewsletter(initialState, form('token'))).error).toBe('verification_failed')
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('mantiene la validación básica del email', async () => {
    expect((await suscribirNewsletter(initialState, form('token', 'invalido'))).error).toBe('email_invalid')
    expect(mockSend).not.toHaveBeenCalled()
  })
})
