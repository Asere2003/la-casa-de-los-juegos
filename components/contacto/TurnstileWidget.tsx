'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'

type TurnstileApi = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string
  reset: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

type Props = {
  onToken: (token: string | null) => void
  resetSignal: number
  action?: 'contacto' | 'newsletter'
  statusClassName?: string
  labels: { loading: string; error: string; expired: string; ready: string }
}

export function TurnstileWidget({ onToken, resetSignal, labels, action = 'contacto', statusClassName = 'text-[#2c1810]/70' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)
  const onTokenRef = useRef(onToken)
  const [scriptReady, setScriptReady] = useState(false)
  const [message, setMessage] = useState(labels.loading)
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

  useEffect(() => { onTokenRef.current = onToken }, [onToken])

  useEffect(() => {
    if (!scriptReady || !siteKey || !containerRef.current || !window.turnstile) return
    const id = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      action,
      callback: (token: string) => {
        onTokenRef.current(token)
        setMessage(labels.ready)
      },
      'error-callback': () => {
        onTokenRef.current(null)
        setMessage(labels.error)
      },
      'expired-callback': () => {
        onTokenRef.current(null)
        setMessage(labels.expired)
        if (widgetIdRef.current) window.turnstile?.reset(widgetIdRef.current)
      },
      'timeout-callback': () => {
        onTokenRef.current(null)
        setMessage(labels.expired)
        if (widgetIdRef.current) window.turnstile?.reset(widgetIdRef.current)
      },
    })
    widgetIdRef.current = id
    return () => {
      window.turnstile?.remove(id)
      widgetIdRef.current = null
    }
  }, [scriptReady, siteKey, action, labels.ready, labels.error, labels.expired])

  useEffect(() => {
    if (!resetSignal || !widgetIdRef.current) return
    onTokenRef.current(null)
    window.turnstile?.reset(widgetIdRef.current)
    queueMicrotask(() => setMessage(labels.loading))
  }, [resetSignal, labels.loading])

  if (!siteKey) return <p role="alert">{labels.error}</p>

  return (
    <div className="min-w-0 max-w-full" aria-label="Cloudflare Turnstile">
      <Script
        id="turnstile-widget-script"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
        onError={() => { onTokenRef.current(null); setMessage(labels.error) }}
      />
      <div ref={containerRef} className="max-w-full overflow-x-auto" />
      <p className={`mt-2 text-sm ${statusClassName}`} role="status" aria-live="polite">{message}</p>
    </div>
  )
}
