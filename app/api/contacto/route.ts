import { NextResponse } from 'next/server'
import { sendContacto } from '@/lib/email/sendContacto'
import { verifyContactTurnstile } from '@/lib/contacto/verifyTurnstile'
import { reserveContactQuota } from '@/lib/contacto/contactRateLimit'

export async function POST(req: Request) {
  try {
    const { nombre, email, asunto, mensaje, turnstileToken } = await req.json()

    if (!nombre || !email || !asunto || !mensaje) {
      return NextResponse.json({ error: 'Todos los campos son obligatorios.' }, { status: 400 })
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'El email no es válido.' }, { status: 400 })
    }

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

    await sendContacto({ nombre, email, asunto, mensaje })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Error al enviar.' }, { status: 500 })
  }
}
