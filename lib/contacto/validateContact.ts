export const CONTACT_SUBJECTS = ['pedido', 'devolucion', 'producto', 'otro'] as const
export type ContactSubject = (typeof CONTACT_SUBJECTS)[number]

export type ContactData = {
  nombre: string
  email: string
  asunto: ContactSubject
  mensaje: string
}

export function validateContact(input: unknown): ContactData | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const fields = input as Record<string, unknown>
  if (typeof fields.nombre !== 'string' || typeof fields.email !== 'string' ||
      typeof fields.asunto !== 'string' || typeof fields.mensaje !== 'string') return null

  const nombre = fields.nombre.trim()
  const email = fields.email.trim()
  const asunto = fields.asunto.trim()
  const mensaje = fields.mensaje

  if (!nombre || !email || !mensaje.trim() || !asunto) return null
  if (nombre.length > 100 || email.length > 254 || mensaje.length > 3000) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  if (!CONTACT_SUBJECTS.some(value => value === asunto)) return null

  return { nombre, email, asunto: asunto as ContactSubject, mensaje }
}
