import { describe, expect, it } from 'vitest'
import { activityHref, dayAfter, parseActivityFilters } from './activityFilters'

describe('filtros del historial', () => {
  it('acepta filtros válidos y los conserva al paginar', () => {
    const filters = parseActivityFilters({ entity: 'product', from: '2026-12-01', to: '2026-12-15', page: '3' })
    expect(filters).toEqual({ entity: 'product', from: '2026-12-01', to: '2026-12-15', page: 3 })
    expect(activityHref('es', filters, 2)).toBe('/es/admin/historial?entity=product&from=2026-12-01&to=2026-12-15&page=2')
  })

  it('descarta fechas y parámetros inválidos', () => {
    expect(parseActivityFilters({ entity: 'other', from: '2026-02-30', to: 'ayer', page: '-2' }))
      .toEqual({ entity: '', from: '', to: '', page: 1 })
  })

  it('incluye el último día completo del filtro', () => {
    expect(dayAfter('2026-12-31')).toBe('2027-01-01T00:00:00.000Z')
  })
  it('admite cambios de rol en el filtro de usuarios', () => {
    expect(activityHref('es', parseActivityFilters({ entity: 'user' }), 1)).toBe('/es/admin/historial?entity=user')
  })
})
