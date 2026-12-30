import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

const { requireAdminMock, createAdminClientMock, redirectMock, pushMock, fromMock, resultMock, query } = vi.hoisted(() => {
  const query = {
    order: vi.fn(), range: vi.fn(), eq: vi.fn(), gte: vi.fn(), lt: vi.fn(), in: vi.fn(),
    then: (resolve: (value: unknown) => void) => resolve(resultMock()),
  }
  const resultMock = vi.fn()
  return { requireAdminMock: vi.fn(), createAdminClientMock: vi.fn(), redirectMock: vi.fn(), pushMock: vi.fn(), fromMock: vi.fn(), resultMock, query }
})
vi.mock('@/lib/supabase/requireAdmin', () => ({ requireAdmin: requireAdminMock }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: createAdminClientMock }))
vi.mock('next/navigation', () => ({ redirect: redirectMock, useRouter: () => ({ push: pushMock }) }))
vi.mock('next-intl/server', () => ({ getMessages: async () => ({ cuenta: { pedidos: { status_processing: 'Processing', status_shipped: 'Shipped' } } }) }))

import AdminActivityPage from './page'

describe('historial administrativo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    redirectMock.mockImplementation(() => { throw new Error('redirect') })
    for (const method of ['order', 'range', 'eq', 'gte', 'lt', 'in'] as const) query[method].mockReturnValue(query)
    resultMock.mockReturnValue({ data: [], count: 0, error: null })
    fromMock.mockImplementation((table: string) => table === 'admin_change_log'
      ? { select: () => query }
      : { select: () => ({ in: async () => ({ data: [], error: null }) }) })
    createAdminClientMock.mockReturnValue({ from: fromMock })
  })

  it.each([['No autenticado', '/es/login'], ['No autorizado', '/es/']])('bloquea %s antes de consultar', async (error, destination) => {
    requireAdminMock.mockResolvedValue({ error })
    await expect(AdminActivityPage({ params: Promise.resolve({ locale: 'es' }), searchParams: Promise.resolve({}) })).rejects.toThrow('redirect')
    expect(redirectMock).toHaveBeenCalledWith(destination)
    expect(createAdminClientMock).not.toHaveBeenCalled()
  })

  it('consulta solo una página para un administrador autorizado', async () => {
    requireAdminMock.mockResolvedValue({ user: { id: 'admin' } })
    render(await AdminActivityPage({ params: Promise.resolve({ locale: 'es' }), searchParams: Promise.resolve({ entity: 'product', page: '2' }) }))
    expect(fromMock).toHaveBeenCalledWith('admin_change_log')
    expect(query.eq).toHaveBeenCalledWith('entity_type', 'product')
    expect(query.range).toHaveBeenCalledWith(20, 39)
    expect(screen.getByText('No hay registros para estos filtros.')).toBeInTheDocument()
  })

  it('aplica filtros mediante navegación localizada y vuelve a la primera página', async () => {
    requireAdminMock.mockResolvedValue({ user: { id: 'admin' } })
    render(await AdminActivityPage({ params: Promise.resolve({ locale: 'cat' }), searchParams: Promise.resolve({ page: '3' }) }))
    fireEvent.change(screen.getByLabelText('Entidad'), { target: { value: 'order' } })
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }))
    expect(pushMock).toHaveBeenCalledWith('/cat/admin/historial?entity=order')
  })

  it('muestra el nombre guardado de un producto eliminado y las etiquetas de estados', async () => {
    requireAdminMock.mockResolvedValue({ user: { id: 'admin' } })
    resultMock.mockReturnValue({ count: 2, error: null, data: [
      { id: '1', actor_id: 'a', entity_type: 'product', entity_id: 'deleted', operation: 'delete', field: 'identity', old_value: '{"name":"Juego anterior","sku":"J-42"}', new_value: '', created_at: '2026-12-01T10:00:00Z' },
      { id: '2', actor_id: 'a', entity_type: 'order', entity_id: 'o', operation: 'update', field: 'status', old_value: 'processing', new_value: 'shipped', created_at: '2026-12-01T09:00:00Z' },
    ] })
    render(await AdminActivityPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({}) }))
    expect(screen.getByText('Producto: Juego anterior')).toBeInTheDocument()
    expect(screen.getByText('Juego anterior · SKU: J-42')).toBeInTheDocument()
    expect(screen.getByText('Eliminación')).toBeInTheDocument()
    expect(screen.getByText('Processing')).toBeInTheDocument()
    expect(screen.getByText('Shipped')).toBeInTheDocument()
  })
  it('identifica una creación y una edición tras borrar el producto', async () => {
    requireAdminMock.mockResolvedValue({ user: { id: 'admin' } })
    resultMock.mockReturnValue({ count: 2, error: null, data: [
      { id: '1', actor_id: 'a', entity_type: 'product', entity_id: 'deleted', operation: 'create', field: 'identity', old_value: '', new_value: '{"name":"Juego inicial","sku":"J-1"}', product_name: 'Juego inicial', product_sku: 'J-1', created_at: '2026-12-01T10:00:00Z' },
      { id: '2', actor_id: 'a', entity_type: 'product', entity_id: 'deleted', operation: 'update', field: 'name', old_value: 'Juego inicial', new_value: 'Juego nuevo', product_name: 'Juego nuevo', product_sku: 'J-1', created_at: '2026-12-01T11:00:00Z' },
    ] })
    render(await AdminActivityPage({ params: Promise.resolve({ locale: 'es' }), searchParams: Promise.resolve({}) }))
    expect(screen.getByText('Creación')).toBeInTheDocument()
    expect(screen.getByText('Producto: Juego inicial')).toBeInTheDocument()
    expect(screen.getByText('Producto: Juego nuevo')).toBeInTheDocument()
    expect(screen.getByText('Juego inicial · SKU: J-1')).toBeInTheDocument()
  })
  it('muestra la promoción de un usuario en el historial', async () => {
    requireAdminMock.mockResolvedValue({ user: { id: 'admin' } })
    resultMock.mockReturnValue({ count: 1, error: null, data: [
      { id: 'r1', actor_id: 'admin', entity_type: 'user', entity_id: 'target-user', operation: 'update', field: 'role', old_value: 'user', new_value: 'admin', created_at: '2026-12-01T10:00:00Z' },
    ] })
    render(await AdminActivityPage({ params: Promise.resolve({ locale: 'es' }), searchParams: Promise.resolve({ entity: 'user' }) }))
    expect(screen.getByText('Usuario: target-u')).toBeInTheDocument()
    expect(screen.getByText('Rol')).toBeInTheDocument()
    expect(screen.getAllByText('Administrador')).toHaveLength(2)
  })
})
