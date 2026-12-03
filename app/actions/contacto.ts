'use server'

import { sendContacto } from '@/lib/email/sendContacto'
import { verifyContactTurnstile } from '@/lib/contacto/verifyTurnstile'
import { reserveContactQuota } from '@/lib/contacto/contactRateLimit'
import { headers } from 'next/headers'
import { validateContact } from '@/lib/contacto/validateContact'

interface ContactoState {
  success: boolean
  error: string | null
}

export async function enviarContacto(
  _prevState: ContactoState,
  formData: FormData
): Promise<ContactoState> {
  const contact = validateContact({
    nombre: formData.get('nombre'),
    email: formData.get('email'),
    asunto: formData.get('asunto'),
    mensaje: formData.get('mensaje'),
  })
  if (!contact) {
    return { success: false, error: 'Revisa los datos del formulario.' }
  }

  const verification = await verifyContactTurnstile(formData.get('turnstileToken'))
  if (verification !== 'valid') {
    return { success: false, error: 'No se pudo verificar la solicitud.' }
  }

  const quota = await reserveContactQuota(await headers())
  if (quota.kind !== 'allowed') {
    return { success: false, error: quota.kind === 'limited'
      ? 'Demasiados mensajes. Inténtalo más tarde.'
      : 'Servicio temporalmente no disponible.' }
  }

  try {
    await sendContacto(contact)
    return { success: true, error: null }
  } catch {
    return { success: false, error: 'Error al enviar el mensaje. Inténtalo de nuevo.' }
  }
}