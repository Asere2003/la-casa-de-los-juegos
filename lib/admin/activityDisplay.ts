import { ORDER_STATUS_FLOW } from './orderStatus'

type Entry = { entity_type: string; operation: string; field: string }

export function deletedProductSnapshot(value: string | null): { name: string; sku: string | null } | null {
  if (!value) return null
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || !('name' in parsed) || typeof parsed.name !== 'string') return null
    const sku = 'sku' in parsed && typeof parsed.sku === 'string' ? parsed.sku : null
    return { name: parsed.name, sku }
  } catch {
    return null
  }
}

export function activityValue(entry: Entry, value: string | null, orderLabels: Record<string, string>): string {
  if (value === null || value === '') return '—'
  if (entry.entity_type === 'order' && entry.field === 'status' && Object.hasOwn(ORDER_STATUS_FLOW, value)) {
    return orderLabels[`status_${value}`] || value
  }
  if (entry.entity_type === 'user' && entry.field === 'role') {
    return value === 'admin' ? 'Administrador' : value === 'user' ? 'Usuario' : value
  }
  if (entry.entity_type === 'product' && (entry.operation === 'delete' || entry.operation === 'create') && entry.field === 'identity') {
    const snapshot = deletedProductSnapshot(value)
    if (snapshot) return `${snapshot.name}${snapshot.sku ? ` · SKU: ${snapshot.sku}` : ''}`
  }
  return value
}
