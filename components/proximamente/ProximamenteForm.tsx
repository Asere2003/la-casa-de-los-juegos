'use client'

import { useActionState, useEffect, useState } from 'react'
import { TurnstileWidget } from '@/components/contacto/TurnstileWidget'
import { suscribirNewsletter, type NewsletterState } from '@/app/actions/newsletter'
import { useTranslations } from 'next-intl'

const initialState: NewsletterState = { success: false, error: null }

export default function ProximamenteForm() {
  const t = useTranslations('proximamente')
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

  if (state.success) {
    return (
      <div className="text-center">
        <div
          className="w-12 h-12 bg-[#c9a84c]/10 border border-[#c9a84c]/20 flex items-center justify-center mx-auto mb-4"
          style={{ borderRadius: '2px' }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
            stroke="#c9a84c" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <p
          className="text-[#c9a84c] text-base mb-1"
          style={{ fontFamily: 'Noto Serif, serif', fontStyle: 'italic' }}
        >
          {t('success_title')}
        </p>
        <p className="text-[#fff1ec]/40 text-sm font-body">
          {t('success_desc')}
        </p>
      </div>
    )
  }

  return (
    <form action={formAction} noValidate className="w-full">
      <div className="flex gap-0 w-full">
        <div className="flex-1">
          <label htmlFor="proximamente-email" className="sr-only">
            {t('email_label')}
          </label>
          <input
            id="proximamente-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="tu@email.com"
            className="w-full bg-[#fff1ec]/5 border border-[#c9a84c]/20 border-r-0 px-4 py-3 text-[#fff1ec] placeholder:text-[#fff1ec]/20 focus:outline-none focus:border-[#c9a84c]/50 text-sm font-body transition-colors"
            style={{ borderRadius: '2px 0 0 2px' }}
          />
        </div>
        <button
          type="submit"
          disabled={isPending || !token}
          className="bg-[#c9a84c] hover:bg-[#b8973b] text-[#2c1810] font-mono text-[11px] uppercase tracking-widest px-6 py-3 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
          style={{ borderRadius: '0 2px 2px 0' }}
        >
          {isPending ? t('notify_loading') : t('notify_btn')}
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
        <p className="text-red-400 text-[11px] font-mono mt-3 text-left" role="alert">
          {tNewsletter(state.error)}
        </p>
      )}
    </form>
  )
}