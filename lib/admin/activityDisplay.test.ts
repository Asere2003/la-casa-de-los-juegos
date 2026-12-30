import { describe, expect, it } from 'vitest'
import es from '@/messages/es.json'
import en from '@/messages/en.json'
import cat from '@/messages/cat.json'
import { activityValue, deletedProductSnapshot } from './activityDisplay'

const statusEntry = { entity_type: 'order', operation: 'update', field: 'status' }
const deleteEntry = { entity_type: 'product', operation: 'delete', field: 'identity' }

describe('presentación del historial', () => {
  it.each([
    ['es', es.cuenta.pedidos, 'Procesando', 'Enviado', 'Devolución solicitada', 'Devuelto'],
    ['en', en.cuenta.pedidos, 'Processing', 'Shipped', 'Return requested', 'Returned'],
    ['cat', cat.cuenta.pedidos, 'Processant', 'Enviat', 'Devolució sol·licitada', 'Retornat'],
  ] as const)('traduce ambos valores de pedidos en %s', (_locale, labels, processing, shipped, requested, returned) => {
    expect(activityValue(statusEntry, 'processing', labels)).toBe(processing)
    expect(activityValue(statusEntry, 'shipped', labels)).toBe(shipped)
    expect(activityValue(statusEntry, 'return_requested', labels)).toBe(requested)
    expect(activityValue(statusEntry, 'returned', labels)).toBe(returned)
    expect(activityValue(statusEntry, 'unknown', labels)).toBe('unknown')
  })

  it('conserva nombre y SKU del producto eliminado sin depender de products', () => {
    const snapshot = JSON.stringify({ name: 'Juego eliminado', sku: 'J-42' })
    expect(deletedProductSnapshot(snapshot)).toEqual({ name: 'Juego eliminado', sku: 'J-42' })
    expect(activityValue(deleteEntry, snapshot, {})).toBe('Juego eliminado · SKU: J-42')
    expect(activityValue(deleteEntry, '', {})).toBe('—')
  })
  it('muestra los roles auditados de forma legible', () => {
    const entry = { entity_type: 'user', operation: 'update', field: 'role' }
    expect(activityValue(entry, 'user', {})).toBe('Usuario')
    expect(activityValue(entry, 'admin', {})).toBe('Administrador')
  })
})
