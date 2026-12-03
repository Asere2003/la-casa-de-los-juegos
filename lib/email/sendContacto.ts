import { Resend } from 'resend'
import { formatearFechaES } from '@/lib/email/utils/formatearFecha'
import { escapeHtml } from '@/lib/email/escapeHtml'

interface SendContactoProps {
  nombre: string
  email: string
  mensaje: string
  asunto: string
}

export class ContactEmailError extends Error {
  constructor(readonly reason: 'configuration' | 'delivery') {
    super('No se pudo enviar el mensaje de contacto.')
  }
}

export async function sendContacto({ nombre, email, mensaje, asunto }: SendContactoProps) {
  const fechaEnvio = formatearFechaES()
  const adminEmail = process.env.ADMIN_EMAIL
  const fromEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL
  const apiKey = process.env.RESEND_API_KEY
  if (!adminEmail || !fromEmail || !apiKey) throw new ContactEmailError('configuration')

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://lacasadelosjuegos.com'

  const safeName = escapeHtml(nombre)
  const safeEmail = escapeHtml(email)
  const safeSubject = escapeHtml(asunto)
  const safeMessage = escapeHtml(mensaje)

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="margin: 0; padding: 0; background-color: #f5f5f5; font-family: Georgia, serif;">
      <div style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">

        <!-- Header -->
        <div style="background: #004317; border-radius: 2px; padding: 24px; margin-bottom: 24px; text-align: center;">
          <img
            src="https://res.cloudinary.com/db3v04xc1/image/upload/v1775222426/icons/logo_new.svg"
            alt="La Casa de los Juegos"
            width="80"
            height="80"
            style="display: block; margin: 0 auto 12px; filter: brightness(0) invert(1);"
          />
          <p style="font-family: monospace; font-size: 11px; text-transform: uppercase; letter-spacing: 3px; color: #c9a84c; margin: 0 0 6px;">
            Nuevo mensaje de contacto
          </p>
        </div>

        <!-- Remitente -->
        <div style="background: white; border: 1px solid #e0e0e0; border-radius: 2px; padding: 20px 24px; margin-bottom: 16px;">
          <p style="font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 2px; color: #717a6f; margin: 0 0 12px;">
            De
          </p>
          <p style="color: #2a170f; font-size: 15px; margin: 0;">
            <strong>${safeName}</strong><br/>
            <a href="mailto:${safeEmail}" style="color: #004317;">${safeEmail}</a>
          </p>
          <p style="font-family: monospace; font-size: 11px; color: #b0a090; margin: 4px 0 0; letter-spacing: 0.05em;">
            ${fechaEnvio}
          </p>
        </div>

        <!-- Asunto -->
        <div style="background: white; border: 1px solid #e0e0e0; border-radius: 2px; padding: 20px 24px; margin-bottom: 16px;">
          <p style="font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 2px; color: #717a6f; margin: 0 0 12px;">
            Asunto
          </p>
          <p style="color: #2a170f; font-size: 15px; margin: 0;">
            ${safeSubject}
          </p>
        </div>

        <!-- Mensaje -->
        <div style="background: white; border: 1px solid #e0e0e0; border-radius: 2px; padding: 20px 24px; margin-bottom: 24px;">
          <p style="font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 2px; color: #717a6f; margin: 0 0 12px;">
            Mensaje
          </p>
          <p style="color: #2a170f; font-size: 15px; line-height: 1.7; margin: 0; white-space: pre-wrap;">
            ${safeMessage}
          </p>
        </div>

        <!-- CTA -->
        <div style="text-align: center;">
          <a href="mailto:${safeEmail}"
             style="background-color: #004317; color: white; font-family: Georgia, serif; font-size: 15px; text-decoration: none; padding: 14px 32px; border-radius: 2px; display: inline-block;">
            Responder a ${safeName} →
          </a>
        </div>

        <!-- Footer -->
        <div style="text-align: center; margin-top: 40px; padding-top: 24px; border-top: 1px solid #e0e0e0;">
          <p style="font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 2px; color: #c9a84c; margin: 0;">
            La Casa de los Juegos · Granada
          </p>
          <p style="font-size: 12px; color: #717a6f; margin: 8px 0 0;">
            <a href="${siteUrl}" style="color: #004317;">lacasadelosjuegos.com</a>
          </p>
        </div>

      </div>
    </body>
    </html>
  `

  try {
    const { data, error } = await new Resend(apiKey).emails.send({
      from: `La Casa de los Juegos <${fromEmail}>`,
      to: adminEmail,
      replyTo: email,
      subject: `✉️ Nuevo mensaje de ${nombre}`,
      html,
    })

    if (error || !data?.id) throw new ContactEmailError('delivery')
  } catch {
    throw new ContactEmailError('delivery')
  }
}
