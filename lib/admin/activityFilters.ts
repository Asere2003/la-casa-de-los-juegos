export const ACTIVITY_PAGE_SIZE = 20

export type ActivitySearchParams = {
  entity?: string
  from?: string
  to?: string
  page?: string
}

function validDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : ''
}

export function parseActivityFilters(params: ActivitySearchParams) {
  const entity = params.entity === 'product' || params.entity === 'order' || params.entity === 'user' ? params.entity : ''
  const from = validDate(params.from)
  const to = validDate(params.to)
  const requestedPage = Number(params.page)
  const page = params.page && Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? requestedPage : 1
  return { entity, from, to, page }
}

export function activityHref(locale: string, filters: ReturnType<typeof parseActivityFilters>, page: number) {
  const params = new URLSearchParams()
  if (filters.entity) params.set('entity', filters.entity)
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  if (page > 1) params.set('page', String(page))
  const query = params.toString()
  return `/${locale}/admin/historial${query ? `?${query}` : ''}`
}

export function dayAfter(date: string) {
  const next = new Date(`${date}T00:00:00.000Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return next.toISOString()
}
