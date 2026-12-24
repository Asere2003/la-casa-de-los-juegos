export type ProductListState = { search: string; category: string; page: number }

export function readProductListState(params: URLSearchParams): ProductListState {
  const rawPage = Number(params.get('page'))
  return {
    search: params.get('search') ?? '',
    category: params.get('category') ?? '',
    page: Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1,
  }
}

export function productListUrl(current: string, changes: Partial<ProductListState>): string {
  const url = new URL(current)
  const state = { ...readProductListState(url.searchParams), ...changes }
  for (const key of ['search', 'category', 'page'] as const) url.searchParams.delete(key)
  if (state.search) url.searchParams.set('search', state.search)
  if (state.category) url.searchParams.set('category', state.category)
  if (state.page > 1) url.searchParams.set('page', String(state.page))
  return url.pathname + (url.searchParams.size ? `?${url.searchParams}` : '') + url.hash
}
