import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: { minutes?: number }) => {
    if (key === 'form_rate_limit') return 'Has enviado demasiados mensajes. Inténtalo de nuevo dentro de unos minutos.'
    if (key === 'form_rate_limit_wait') return 'Espera aproximada: ' + values?.minutes + ' min.'
    if (key === 'form_error') return 'Error genérico'
    return key
  },
}))
vi.mock('../TurnstileWidget', () => ({
  TurnstileWidget: ({ onToken }: { onToken: (token: string) => void }) =>
    <button type="button" onClick={() => onToken('verified')}>verify</button>,
}))

import { ContactForm } from '../ContactForm'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

beforeEach(() => vi.clearAllMocks())

async function submit(response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response))
  const { container } = render(<ContactForm />)
  fireEvent.click(screen.getByText('verify'))
  fireEvent.submit(container.querySelector('form')!)
  return response.status === 429
    ? screen.findByRole('alert')
    : screen.findByText('Error genérico')
}

describe('ContactForm: respuestas HTTP', () => {
  it('muestra el mensaje de 429 y el tiempo aproximado de Retry-After', async () => {
    const alert = await submit(new Response(null, { status: 429, headers: { 'Retry-After': '125' } }))
    expect(alert.textContent).toContain('Has enviado demasiados mensajes')
    expect(alert.textContent).toContain('3 min.')
    expect(alert.textContent).not.toContain('Error genérico')
  })

  it('muestra el mensaje de 429 sin tiempo si no hay Retry-After', async () => {
    const alert = await submit(new Response(null, { status: 429 }))
    expect(alert.textContent).toContain('Has enviado demasiados mensajes')
    expect(alert.textContent).not.toContain('Espera aproximada')
  })

  it('mantiene el error genérico para otras respuestas', async () => {
    const alert = await submit(new Response(null, { status: 503 }))
    expect(alert.textContent).toContain('Error genérico')
    expect(alert.textContent).not.toContain('Has enviado demasiados mensajes')
  })
})

describe('ContactForm: error de Resend', () => {
  it('no muestra exito si el endpoint devuelve 502', async () => {
    const message = await submit(new Response(null, { status: 502 }))
    expect(message.textContent).toContain('Error gen')
    expect(screen.queryByText('form_success_title')).toBeNull()
  })
})
