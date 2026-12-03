'use client'

import { useActionState, useEffect, useState } from 'react'
import { TurnstileWidget } from '@/components/contacto/TurnstileWidget'
import { suscribirNewsletter, type NewsletterState } from '@/app/actions/newsletter'
import { useTranslations } from 'next-intl'

const initialState: NewsletterState = { success: false, error: null }

export default function FooterNewsletter() {
  const t = useTranslations('footer')
  const tExt = useTranslations('footer_extended')
  const tNewsletter = useTranslations('newsletter_form')
  const tTurnstile = useTranslations('contacto')
  const [state, formAction, isPending] = useActionState(suscribirNewsletter, initialState)
  const [token, setToken] = useState<string | null>(null)
  const [resetSignal, setResetSignal] = useState(0)

  useEffect(() => {
    if (!state.error) return
    queueMicrotask(() => {
      setToken(null)
      setResetSignal(value => value + 1)
    })
  }, [state])

  return (
    <div>
      <h2 className="font-mono text-[9px] uppercase tracking-widest text-[#c9a84c] mb-3">
        {t('newsletter_title')}
      </h2>
      <p className="text-[#c9a84c]/45 font-body italic text-sm mb-4">
        {t('newsletter_desc')}
      </p>

      {state.success ? (
        <p className="text-[#c9a84c] font-body italic text-sm" role="status" aria-live="polite">
          {tExt('subscribe_success')}
        </p>
      ) : (
        <form action={formAction} noValidate>
          <div className="relative">
            <label htmlFor="newsletter-email" className="sr-only">
              {tExt('subscribe_label')}
            </label>
            <input
              id="newsletter-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder={t('newsletter_placeholder')}
              className="w-full bg-transparent border-b border-[#c9a84c]/25 py-2 font-body italic text-[#fff1ec] placeholder:text-[#c9a84c]/25 focus:outline-none focus:border-[#c9a84c] text-sm"
            />
            <button
              type="submit"
              disabled={isPending || !token}
              aria-label={tExt('subscribe_btn_label')}
              className="absolute right-2 bottom-2 text-[#c9a84c] hover:text-[#fff1ec] transition-colors focus-visible:ring-2 focus-visible:ring-[#c9a84c] rounded disabled:opacity-50"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>

          <input type="hidden" name="turnstileToken" value={token ?? ''} />
          <TurnstileWidget
            action="newsletter"
            onToken={setToken}
            resetSignal={resetSignal}
            statusClassName="text-[#fff1ec]/70"
            labels={{
              loading: tTurnstile('turnstile_loading'),
              error: tTurnstile('turnstile_error'),
              expired: tTurnstile('turnstile_expired'),
              ready: tTurnstile('turnstile_ready'),
            }}
          />

          {state.error && (
            <p className="text-red-400 text-[11px] font-mono mt-2" role="alert">
              {tNewsletter(state.error)}
            </p>
          )}

          <p className="text-[9px] text-[#c9a84c]/25 mt-2 italic font-body">
            {t('newsletter_note')}
          </p>
        </form>
      )}
    </div>
  )
}