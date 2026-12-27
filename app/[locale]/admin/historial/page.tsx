import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireAdmin } from '@/lib/supabase/requireAdmin'
import { ACTIVITY_PAGE_SIZE, activityHref, dayAfter, parseActivityFilters, type ActivitySearchParams } from '@/lib/admin/activityFilters'

export const dynamic = 'force-dynamic'

type LogEntry = {
  id: string; actor_id: string; entity_type: 'product' | 'order'; entity_id: string
  operation: string; field: string; old_value: string | null; new_value: string; created_at: string
}

export default async function AdminActivityPage({ params, searchParams }: {
  params: Promise<{ locale: string }>
  searchParams: Promise<ActivitySearchParams>
}) {
  const [{ locale }, search] = await Promise.all([params, searchParams])
  const auth = await requireAdmin()
  if ('error' in auth) redirect(auth.error === 'No autenticado' ? `/${locale}/login` : `/${locale}/`)

  const filters = parseActivityFilters(search)
  const db = createAdminClient()
  let query = db.from('admin_change_log')
    .select('id, actor_id, entity_type, entity_id, operation, field, old_value, new_value, created_at', { count: 'exact' })
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .range((filters.page - 1) * ACTIVITY_PAGE_SIZE, filters.page * ACTIVITY_PAGE_SIZE - 1)
  if (filters.entity) query = query.eq('entity_type', filters.entity)
  if (filters.from) query = query.gte('created_at', `${filters.from}T00:00:00.000Z`)
  if (filters.to) query = query.lt('created_at', dayAfter(filters.to))

  const { data, count, error } = await query
  const entries = (data ?? []) as LogEntry[]
  const total = count ?? 0
  const pages = Math.ceil(total / ACTIVITY_PAGE_SIZE)
  const actorIds = [...new Set(entries.map(entry => entry.actor_id))]
  const productIds = [...new Set(entries.filter(entry => entry.entity_type === 'product').map(entry => entry.entity_id))]
  const orderIds = [...new Set(entries.filter(entry => entry.entity_type === 'order').map(entry => entry.entity_id))]
  const [profiles, products, orders] = error ? [null, null, null] : await Promise.all([
    actorIds.length ? db.from('profiles').select('id, nombre').in('id', actorIds) : Promise.resolve(null),
    productIds.length ? db.from('products').select('id, name').in('id', productIds) : Promise.resolve(null),
    orderIds.length ? db.from('orders').select('id, shipping_name').in('id', orderIds) : Promise.resolve(null),
  ])
  const actors = new Map((profiles?.data ?? []).map(row => [row.id, row.nombre]))
  const productNames = new Map((products?.data ?? []).map(row => [row.id, row.name]))
  const orderNames = new Map((orders?.data ?? []).map(row => [row.id, row.shipping_name]))
  const dateLocale = locale === 'cat' ? 'ca-ES' : locale === 'en' ? 'en-GB' : 'es-ES'

  return <div>
    <div className="mb-8">
      <p className="text-xs uppercase tracking-widest text-[#c9a84c] font-medium mb-1">Panel de administración</p>
      <h1 className="font-['Noto_Serif'] text-3xl text-[#004317]">Historial de actividad</h1>
    </div>
    <form method="get" className="flex flex-wrap items-end gap-3 mb-6">
      <label className="text-xs text-[#2c1810]">Entidad<select name="entity" defaultValue={filters.entity} className="block mt-1 border border-[#c0c9bc] rounded-sm bg-white p-2 text-sm">
        <option value="">Todas</option><option value="product">Producto</option><option value="order">Pedido</option>
      </select></label>
      <label className="text-xs text-[#2c1810]">Desde<input type="date" name="from" defaultValue={filters.from} className="block mt-1 border border-[#c0c9bc] rounded-sm bg-white p-2 text-sm" /></label>
      <label className="text-xs text-[#2c1810]">Hasta<input type="date" name="to" defaultValue={filters.to} className="block mt-1 border border-[#c0c9bc] rounded-sm bg-white p-2 text-sm" /></label>
      <button type="submit" className="bg-[#004317] text-white px-4 py-2 text-sm rounded-sm">Filtrar</button>
      <Link href={`/${locale}/admin/historial`} className="text-sm text-[#004317] px-2 py-2">Limpiar</Link>
    </form>
    {error ? <div role="alert" className="bg-white border border-red-200 p-6 text-red-700">No se pudo cargar el historial. Inténtalo de nuevo más tarde.</div>
      : entries.length === 0 ? <div className="bg-white border border-[#c0c9bc]/40 p-8 text-center text-[#717a6f]">No hay registros para estos filtros.</div>
      : <div className="overflow-x-auto bg-white border border-[#c0c9bc]/40 rounded-sm"><table className="w-full text-sm text-left">
        <thead className="bg-[#004317]/5 text-[#004317] text-xs uppercase tracking-wide"><tr>
          {['Fecha', 'Administrador', 'Entidad', 'Operación', 'Campo', 'Anterior', 'Nuevo'].map(label => <th scope="col" key={label} className="p-3">{label}</th>)}
        </tr></thead><tbody>{entries.map(entry => {
          const entityName = entry.entity_type === 'product' ? productNames.get(entry.entity_id) : orderNames.get(entry.entity_id)
          const fallback = entry.entity_type === 'order' ? `#${entry.entity_id.slice(0, 8).toUpperCase()}` : entry.entity_id.slice(0, 8)
          return <tr key={entry.id} className="border-t border-[#c0c9bc]/40 text-[#2c1810]">
            <td className="p-3 whitespace-nowrap"><time dateTime={entry.created_at}>{new Intl.DateTimeFormat(dateLocale, { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Madrid' }).format(new Date(entry.created_at))}</time></td>
            <td className="p-3">{actors.get(entry.actor_id) || entry.actor_id.slice(0, 8)}</td>
            <td className="p-3">{entry.entity_type === 'product' ? 'Producto' : 'Pedido'}: {entityName || fallback}</td>
            <td className="p-3">{entry.operation === 'update' ? 'Actualización' : entry.operation}</td>
            <td className="p-3">{entry.field === 'stock' ? 'Stock' : entry.field === 'status' ? 'Estado' : entry.field}</td>
            <td className="p-3">{entry.old_value ?? '—'}</td><td className="p-3">{entry.new_value}</td>
          </tr>
        })}</tbody>
      </table></div>}
    {!error && <div className="flex flex-wrap justify-between items-center gap-3 mt-4 text-sm text-[#717a6f]">
      <p>Mostrando {entries.length ? (filters.page - 1) * ACTIVITY_PAGE_SIZE + 1 : 0}–{Math.min(filters.page * ACTIVITY_PAGE_SIZE, total)} de {total} registros</p>
      {pages > 1 && <nav aria-label="Paginación del historial" className="flex items-center gap-3">
        {filters.page > 1 && <Link href={activityHref(locale, filters, filters.page - 1)} className="text-[#004317]">Anterior</Link>}
        <span>Página {filters.page} de {pages}</span>
        {filters.page < pages && <Link href={activityHref(locale, filters, filters.page + 1)} className="text-[#004317]">Siguiente</Link>}
      </nav>}
    </div>}
  </div>
}
