import { describe, expect, it } from 'vitest'
import { canChangeOrderStatus, ORDER_STATUS_FLOW } from './orderStatus'

describe('order status transitions', () => {
  it.each(Object.entries(ORDER_STATUS_FLOW).flatMap(([current, next]) => next.map(status => [current, status])))('allows %s → %s', (current, next) => {
    expect(canChangeOrderStatus(current, next)).toBe(true)
  })
  it.each([['pending', 'delivered'], ['paid', 'returned'], ['shipped', 'paid'], ['cancelled', 'paid'], ['unknown', 'paid'], ['paid', 'paid']])('rejects %s → %s', (current, next) => {
    expect(canChangeOrderStatus(current, next)).toBe(false)
  })
})
