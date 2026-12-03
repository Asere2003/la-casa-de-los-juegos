'use server'

import { sendNewsletterAdmin } from '@/lib/email/sendNewsletterAdmin'
import { verifyTurnstile } from '@/lib/contacto/verifyTurnstile'

export type NewsletterError = 'email_required' | 'email_invalid' | 'verification_failed' | 'send_failed'
export interface NewsletterState {
  success: boolean
  error: NewsletterError | null
}

export async function suscribirNewsletter(
  _prevState: NewsletterState,
  formData: FormData
): Promise<NewsletterState> {
  const rawEmail = formData.get('email')
  const email = typeof rawEmail === 'string' ? rawEmail.trim() : ''

  if (!email) return { success: false, error: 'email_required' }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, error: 'email_invalid' }
  }

  const verification = await verifyTurnstile(formData.get('turnstileToken'), 'newsletter')
  if (verification !== 'valid') return { success: false, error: 'verification_failed' }

  try {
    await sendNewsletterAdmin(email)
    return { success: true, error: null }
  } catch {
    return { success: false, error: 'send_failed' }
  }
}
