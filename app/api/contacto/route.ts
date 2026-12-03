import { NextResponse } from 'next/server'
import { ContactEmailError, sendContacto } from '@/lib/email/sendContacto'
import { verifyContactTurnstile } from '@/lib/contacto/verifyTurnstile'
import { reserveContactQuota } from '@/lib/contacto/contactRateLimit'
import { validateContact } from '@/lib/contacto/validateContact'

const MAX_CONTACT_BODY_BYTES = 16 * 1024

async function readContactBody(req: Request): Promise<unknown> {
  const declaredLength = Number(req.headers.get('content-length'))
  if (declaredLength > MAX_CONTACT_BODY_BYTES || !req.body) throw new Error('Invalid body')

  const reader = req.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let text = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_CONTACT_BODY_BYTES) {
      await reader.cancel()
      throw new Error('Body too large')
    }
    text += decoder.decode(value, { stream: true })
  }
  text += decoder.decode()
  return JSON.parse(text)
}

export async function POST(req: Request) {
  try {
    let body: unknown
    try {
      body = await readContactBody(req)
    } catch {
      return NextResponse.json({ error: 'Solicitud no válida o demasiado grande.' }, { status: 400 })
    }
    const contact = validateContact(body)
    if (!contact) {
      return NextResponse.json({ error: 'Revisa los datos del formulario.' }, { status: 400 })
    }
    const turnstileToken = (body as Record<string, unknown>).turnstileToken

    const verification = await verifyContactTurnstile(turnstileToken)
    if (verification !== 'valid') {
      const status = verification === 'unavailable' || verification === 'unconfigured' ? 503 : 400
      return NextResponse.json({ error: 'No se pudo verificar la solicitud.' }, { status })
    }

    const quota = await reserveContactQuota(req.headers)
    if (quota.kind === 'unavailable') {
      return NextResponse.json({ error: 'Servicio temporalmente no disponible.' }, { status: 503 })
    }
    if (quota.kind === 'limited') {
      return NextResponse.json(
        { error: 'Demasiados mensajes. Inténtalo más tarde.' },
        { status: 429, headers: { 'Retry-After': String(quota.retryAfter) } }
      )
    }

    await sendContacto(contact)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof ContactEmailError) {
      return NextResponse.json(
        { error: 'No se pudo enviar el mensaje. Inténtalo de nuevo más tarde.' },
        { status: error.reason === 'configuration' ? 503 : 502 }
      )
    }
    return NextResponse.json({ error: 'Error al enviar.' }, { status: 500 })
  }
}
