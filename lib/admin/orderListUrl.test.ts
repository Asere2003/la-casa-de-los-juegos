import { describe, expect, it } from 'vitest'
import { orderListUrl, orderReturnHref, readOrderListState } from './orderListUrl'

describe('admin order list URLs', () => {
  it('restores status, search and page on reload', () => {
    expect(readOrderListState(new URLSearchParams('status=paid&search=Catan&page=2'))).toEqual({ status: 'paid', search: 'Catan', page: 2 })
  })
  it('resets page when changing a filter', () => {
    expect(orderListUrl('https://example.com/es/admin/pedidos?status=paid&page=3', { search: 'abc', page: 1 })).toBe('/es/admin/pedidos?search=abc&status=paid')
  })
  it('builds a localized and restricted return link', () => {
    expect(orderReturnHref('cat', 'status=shipped&search=abc&page=2&evil=1')).toBe('/cat/admin/pedidos?search=abc&status=shipped&page=2')
  })
})
