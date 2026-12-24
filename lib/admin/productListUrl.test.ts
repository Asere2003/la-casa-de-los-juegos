import { describe, expect, it } from 'vitest'
import { productListUrl, readProductListState } from './productListUrl'

describe('product list URL state', () => {
  it('restores category, search and page from a reloadable URL', () => {
    const params = new URLSearchParams('category=juegos-mesa&search=Catan&page=2')
    expect(readProductListState(params)).toEqual({ category: 'juegos-mesa', search: 'Catan', page: 2 })
  })
  it('keeps other filters when one changes and resets page explicitly', () => {
    const url = productListUrl('https://example.com/es/admin/productos?category=juegos-mesa&page=2', { search: 'Catan', page: 1 })
    expect(url).toBe('/es/admin/productos?search=Catan&category=juegos-mesa')
  })
  it('removes empty filters and keeps the locale path', () => {
    expect(productListUrl('https://example.com/cat/admin/productos?category=juegos-mesa&search=Catan&page=2', { category: '', search: '', page: 1 })).toBe('/cat/admin/productos')
  })
  it.each(['0', '-2', 'NaN', '1.5'])('uses first page for invalid page=%s', page => {
    expect(readProductListState(new URLSearchParams({ page })).page).toBe(1)
  })
})
