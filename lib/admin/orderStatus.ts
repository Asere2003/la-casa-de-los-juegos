export const ORDER_STATUS_FLOW: Record<string, readonly string[]> = {
  pending: ['paid', 'cancelled'],
  paid: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['return_requested'],
  return_requested: ['returned', 'delivered'],
  returned: [],
  cancelled: [],
}

export function canChangeOrderStatus(current: string, next: string): boolean {
  return ORDER_STATUS_FLOW[current]?.includes(next) ?? false
}
