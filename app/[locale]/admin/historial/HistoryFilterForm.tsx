'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTransition, type FormEvent } from 'react'
import { activityHref, parseActivityFilters } from '@/lib/admin/activityFilters'

export default function HistoryFilterForm({ locale, filters }: {
  locale: string
  filters: ReturnType<typeof parseActivityFilters>
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isPending) return
    const form = new FormData(event.currentTarget)
    const next = parseActivityFilters({
      entity: String(form.get('entity') ?? ''),
      from: String(form.get('from') ?? ''),
      to: String(form.get('to') ?? ''),
    })
    startTransition(() => router.push(activityHref(locale, next, 1)))
  }

  return <form method="get" action={`/${locale}/admin/historial`} onSubmit={handleSubmit} aria-busy={isPending} className="flex flex-wrap items-end gap-3 mb-6">
    <label className="text-xs text-[#2c1810]">Entidad<select name="entity" defaultValue={filters.entity} className="block mt-1 border border-[#c0c9bc] rounded-sm bg-white p-2 text-sm">
      <option value="">Todas</option><option value="product">Producto</option><option value="order">Pedido</option><option value="user">Usuario</option>
    </select></label>
    <label className="text-xs text-[#2c1810]">Desde<input type="date" name="from" defaultValue={filters.from} className="block mt-1 border border-[#c0c9bc] rounded-sm bg-white p-2 text-sm" /></label>
    <label className="text-xs text-[#2c1810]">Hasta<input type="date" name="to" defaultValue={filters.to} className="block mt-1 border border-[#c0c9bc] rounded-sm bg-white p-2 text-sm" /></label>
    <button type="submit" disabled={isPending} className="bg-[#004317] text-white px-4 py-2 text-sm rounded-sm disabled:opacity-50">Filtrar</button>
    <Link href={`/${locale}/admin/historial`} className="text-sm text-[#004317] px-2 py-2">Limpiar</Link>
    {isPending && <span role="status" className="sr-only">Aplicando filtros del historial</span>}
  </form>
}
