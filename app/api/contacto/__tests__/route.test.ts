import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockSendContacto, mockReserveQuota } = vi.hoisted(() => ({ mockSendContacto: vi.fn(), mockReserveQuota: vi.fn() }))
vi.mock('@/lib/contacto/contactRateLimit', () => ({ reserveContactQuota: mockReserveQuota }))
vi.mock('@/lib/email/sendContacto', () => ({
  sendContacto: mockSendContacto,
  ContactEmailError: class extends Error {
    constructor(readonly reason: 'configuration' | 'delivery') { super('contact email error') }
  },
}))

import { POST } from '../route'
import { ContactEmailError } from '@/lib/email/sendContacto'

const validBody = {
  nombre: 'Ana', email: 'ana@example.com', asunto: 'otro',
  mensaje: 'Mensaje de prueba', turnstileToken: 'token-de-prueba',
}

function request(body: Record<string, unknown> = validBody) {
  return new Request('http://localhost/api/contacto', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function siteverify(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('POST /api/contacto: Turnstile', () => {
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

  it('envía el correo solo con token válido, hostname y acción correctos', async () => {
    vi.mocked(fetch).mockResolvedValue(siteverify({ success: true, hostname: 'lacasadelosjuegos.com', action: 'contacto' }))
    const response = await POST(request())
    expect(response.status).toBe(200)
    expect(mockSendContacto).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledWith('https://challenges.cloudflare.com/turnstile/v0/siteverify', expect.objectContaining({ method: 'POST' }))
  })

  it('rechaza un token ausente sin contactar a Cloudflare ni Resend', async () => {
    const response = await POST(request({ ...validBody, turnstileToken: undefined }))
    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
    expect(mockSendContacto).not.toHaveBeenCalled()
  })

  it.each([
    [{ success: false, 'error-codes': ['invalid-input-response'] }, 'inválido'],
    [{ success: false, 'error-codes': ['timeout-or-duplicate'] }, 'caducado o reutilizado'],
    [{ success: true, hostname: 'otro.example', action: 'contacto' }, 'hostname no autorizado'],
    [{ success: true, hostname: 'lacasadelosjuegos.com', action: 'otro' }, 'acción incorrecta'],
  ])('rechaza token %s (%s) sin llamar a Resend', async (result, description) => {
    expect(description).toBeTruthy()
    vi.mocked(fetch).mockResolvedValue(siteverify(result))
    const response = await POST(request())
    expect(response.status).toBe(400)
    expect(mockSendContacto).not.toHaveBeenCalled()
  })

  it('rechaza un error de comunicación con Cloudflare sin llamar a Resend', async () => {
    vi.mocked(fetch).mockRejectedValue(new Error('network failure'))
    const response = await POST(request())
    expect(response.status).toBe(503)
    expect(mockSendContacto).not.toHaveBeenCalled()
  })

  it('rechaza una respuesta HTTP fallida de Cloudflare sin llamar a Resend', async () => {
    vi.mocked(fetch).mockResolvedValue(siteverify({}, 502))
    const response = await POST(request())
    expect(response.status).toBe(503)
    expect(mockSendContacto).not.toHaveBeenCalled()
  })

  it.each(['TURNSTILE_SECRET_KEY', 'NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'NEXT_PUBLIC_SITE_URL'])('rechaza configuración ausente: %s', async (name) => {
    delete process.env[name]
    const response = await POST(request())
    expect(response.status).toBe(503)
    expect(fetch).not.toHaveBeenCalled()
    expect(mockSendContacto).not.toHaveBeenCalled()
  })
})

describe('POST /api/contacto: cuota', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockSendContacto.mockReset()
    mockReserveQuota.mockReset()
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'test-site-key'
    process.env.NEXT_PUBLIC_SITE_URL = 'https://lacasadelosjuegos.com'
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => siteverify({ success: true, hostname: 'lacasadelosjuegos.com', action: 'contacto' })))
  })

  it('permite tres solicitudes y rechaza la cuarta con Retry-After', async () => {
    mockReserveQuota.mockResolvedValueOnce({ kind: 'allowed' })
      .mockResolvedValueOnce({ kind: 'allowed' })
      .mockResolvedValueOnce({ kind: 'allowed' })
      .mockResolvedValueOnce({ kind: 'limited', retryAfter: 899 })
    const responses = []
    for (let i = 0; i < 4; i++) responses.push(await POST(request()))
    expect(responses.map(response => response.status)).toEqual([200, 200, 200, 429])
    expect(responses[3].headers.get('Retry-After')).toBe('899')
    expect(mockSendContacto).toHaveBeenCalledTimes(3)
  })

  it('responde 503 sin correo si falla Supabase o la identificación de IP', async () => {
    mockReserveQuota.mockResolvedValue({ kind: 'unavailable' })
    const response = await POST(request())
    expect(response.status).toBe(503)
    expect(mockSendContacto).not.toHaveBeenCalled()
  })

  it('no consulta la cuota si falla Turnstile', async () => {
    vi.mocked(fetch).mockResolvedValue(siteverify({ success: false }))
    expect((await POST(request())).status).toBe(400)
    expect(mockReserveQuota).not.toHaveBeenCalled()
    expect(mockSendContacto).not.toHaveBeenCalled()
  })
})

describe('POST /api/contacto: errores de correo', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockSendContacto.mockReset()
    mockReserveQuota.mockResolvedValue({ kind: 'allowed' })
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'test-site-key'
    process.env.NEXT_PUBLIC_SITE_URL = 'https://lacasadelosjuegos.com'
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => siteverify({ success: true, hostname: 'lacasadelosjuegos.com', action: 'contacto' })))
  })

  it.each([
    ['delivery', 502],
    ['configuration', 503],
  ] as const)('no confirma el envio ante error %s', async (reason, status) => {
    mockSendContacto.mockRejectedValue(new ContactEmailError(reason))
    const response = await POST(request())
    expect(response.status).toBe(status)
    expect(await response.json()).not.toHaveProperty('ok', true)
  })
})

describe('POST /api/contacto: validación de datos', () => {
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

  it.each([
    [{ ...validBody, nombre: '   ' }, 'nombre vacío'],
    [{ ...validBody, email: '  ' }, 'email vacío'],
    [{ ...validBody, asunto: '  ' }, 'asunto vacío'],
    [{ ...validBody, mensaje: '  \n  ' }, 'mensaje vacío'],
    [{ ...validBody, nombre: 42 }, 'nombre no textual'],
    [{ ...validBody, email: {} }, 'email no textual'],
    [{ ...validBody, asunto: null }, 'asunto no textual'],
    [{ ...validBody, mensaje: [] }, 'mensaje no textual'],
    [{ ...validBody, nombre: 'a'.repeat(101) }, 'nombre largo'],
    [{ ...validBody, email: 'a'.repeat(250) + '@x.com' }, 'email largo'],
    [{ ...validBody, mensaje: 'x'.repeat(3001) }, 'mensaje largo'],
    [{ ...validBody, asunto: 'administrador' }, 'asunto no permitido'],
  ])('rechaza %s (%s) antes de servicios externos', async (body, description) => {
    expect(description).toBeTruthy()
    const response = await POST(request(body))
    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
    expect(mockReserveQuota).not.toHaveBeenCalled()
    expect(mockSendContacto).not.toHaveBeenCalled()
  })

  it('rechaza JSON demasiado grande antes de Turnstile y Resend', async () => {
    const response = await POST(request({ ...validBody, mensaje: 'x'.repeat(17000) }))
    expect(response.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
    expect(mockSendContacto).not.toHaveBeenCalled()
  })

  it('normaliza nombre y email, conserva el mensaje y permite HTML como texto', async () => {
    vi.mocked(fetch).mockResolvedValue(siteverify({ success: true, hostname: 'lacasadelosjuegos.com', action: 'contacto' }))
    const response = await POST(request({ ...validBody, nombre: '  Ana  ', email: '  ana@example.com  ', mensaje: '  <b>Hola</b>\n' }))
    expect(response.status).toBe(200)
    expect(mockSendContacto).toHaveBeenCalledWith(expect.objectContaining({
      nombre: 'Ana', email: 'ana@example.com', asunto: 'otro', mensaje: '  <b>Hola</b>\n',
    }))
  })
})
