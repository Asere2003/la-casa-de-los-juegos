export type OrderListState = { search: string; status: string; page: number }

export function readOrderListState(params: URLSearchParams): OrderListState {
  const page = Number(params.get('page'))
  return {
    search: params.get('search') ?? '',
    status: params.get('status') ?? '',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  }
}

export function orderListUrl(current: string, changes: Partial<OrderListState>): string {
  const url = new URL(current)
  const state = { ...readOrderListState(url.searchParams), ...changes }
  for (const key of ['search', 'status', 'page'] as const) url.searchParams.delete(key)
  if (state.search) url.searchParams.set('search', state.search)
  if (state.status) url.searchParams.set('status', state.status)
  if (state.page > 1) url.searchParams.set('page', String(state.page))
  return url.pathname + (url.searchParams.size ? `?${url.searchParams}` : '')
}

export function orderReturnHref(locale: string, from: string): string {
  const base = `https://local.invalid/${locale}/admin/pedidos`
  return orderListUrl(base, readOrderListState(new URLSearchParams(from)))
}
