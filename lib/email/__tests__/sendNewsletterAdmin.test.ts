import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockSend = vi.hoisted(() => vi.fn())
vi.mock('resend', () => ({
  Resend: class {
    emails = { send: mockSend }
  },
}))

import { sendNewsletterAdmin } from '../sendNewsletterAdmin'

describe('sendNewsletterAdmin: HTML', () => {
  beforeEach(() => {
    mockSend.mockReset()
    mockSend.mockResolvedValue({ data: { id: 'test' }, error: null })
    process.env.ADMIN_EMAIL = 'admin@example.com'
  })

  it('muestra el HTML del email como texto', async () => {
    await sendNewsletterAdmin('<img src=x onerror=alert(1)>@example.com')
    expect(mockSend).toHaveBeenCalledOnce()
    const html = mockSend.mock.calls[0][0].html as string
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;@example.com')
    const document = new DOMParser().parseFromString(html, 'text/html')
    expect(document.querySelector('img[onerror]')).toBeNull()
    expect(document.body.textContent).toContain('<img src=x onerror=alert(1)>@example.com')
  })
})
