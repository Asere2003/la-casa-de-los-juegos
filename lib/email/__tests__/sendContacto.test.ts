import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockSend = vi.hoisted(() => vi.fn())
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: mockSend }
  },
}))

import { escapeHtml } from '../escapeHtml'
import { ContactEmailError, sendContacto } from '../sendContacto'

describe('escapeHtml', () => {
  it('escapa los cinco caracteres especiales sin alterar los saltos de linea', () => {
    expect(escapeHtml('&<>"\'\nsegunda linea')).toBe('&amp;&lt;&gt;&quot;&#39;\nsegunda linea')
  })
})

describe('sendContacto', () => {
  beforeEach(() => {
    mockSend.mockReset()
    mockSend.mockResolvedValue({ data: { id: 'test' }, error: null })
    process.env.ADMIN_EMAIL = 'admin@example.com'
    process.env.NEXT_PUBLIC_CONTACT_EMAIL = 'contact@example.com'
    process.env.RESEND_API_KEY = 'test-key'
  })

  it('muestra las etiquetas como texto e impide inyectar atributos en el correo', async () => {
    await sendContacto({
      nombre: '<h1 style="color:red">SOY UN BOT</h1>',
      email: 'test@example.com" onclick="alert(1)',
      asunto: '<script>alert(1)</script>',
      mensaje: 'Primera linea\n<h1 style="color:red">SOY UN BOT</h1> & \'texto\'',
    })

    expect(mockSend).toHaveBeenCalledOnce()
    const html = mockSend.mock.calls[0][0].html as string
    expect(html).toContain('&lt;h1 style=&quot;color:red&quot;&gt;SOY UN BOT&lt;/h1&gt;')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('Primera linea\n&lt;h1')
    expect(html).toContain('white-space: pre-wrap')
    expect(html).toContain('mailto:test@example.com&quot; onclick=&quot;alert(1)')

    const document = new DOMParser().parseFromString(html, 'text/html')
    expect(document.querySelector('h1, script, [onclick]')).toBeNull()
    expect(document.body.textContent).toContain('<h1 style="color:red">SOY UN BOT</h1>')
  })
  it('acepta el envio cuando Resend devuelve un id', async () => {
    await expect(sendContacto({ nombre: 'Ana', email: 'ana@example.com', asunto: 'otro', mensaje: 'Hola' })).resolves.toBeUndefined()
    expect(mockSend).toHaveBeenCalledOnce()
  })

  it('propaga un error devuelto por Resend', async () => {
    mockSend.mockResolvedValue({ data: null, error: { message: 'rechazado' } })
    await expect(sendContacto({ nombre: 'Ana', email: 'ana@example.com', asunto: 'otro', mensaje: 'Hola' }))
      .rejects.toMatchObject({ reason: 'delivery' })
  })

  it('propaga una excepcion de Resend sin revelar detalles', async () => {
    mockSend.mockRejectedValue(new Error('detalle interno'))
    await expect(sendContacto({ nombre: 'Ana', email: 'ana@example.com', asunto: 'otro', mensaje: 'Hola' }))
      .rejects.toEqual(new ContactEmailError('delivery'))
  })

  it.each(['ADMIN_EMAIL', 'NEXT_PUBLIC_CONTACT_EMAIL', 'RESEND_API_KEY'])('falla sin %s', async key => {
    delete process.env[key]
    await expect(sendContacto({ nombre: 'Ana', email: 'ana@example.com', asunto: 'otro', mensaje: 'Hola' }))
      .rejects.toMatchObject({ reason: 'configuration' })
    expect(mockSend).not.toHaveBeenCalled()
  })

})
