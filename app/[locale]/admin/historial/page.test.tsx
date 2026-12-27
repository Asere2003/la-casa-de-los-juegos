import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'

const { requireAdminMock, createAdminClientMock, redirectMock, pushMock, fromMock, query } = vi.hoisted(() => {
  const query = {
    order: vi.fn(), range: vi.fn(), eq: vi.fn(), gte: vi.fn(), lt: vi.fn(),
    then: (resolve: (value: unknown) => void) => resolve({ data: [], count: 0, error: null }),
  }
  return { requireAdminMock: vi.fn(), createAdminClientMock: vi.fn(), redirectMock: vi.fn(), pushMock: vi.fn(), fromMock: vi.fn(), query }
})
vi.mock('@/lib/supabase/requireAdmin', () => ({ requireAdmin: requireAdminMock }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: createAdminClientMock }))
vi.mock('next/navigation', () => ({ redirect: redirectMock, useRouter: () => ({ push: pushMock }) }))

import AdminActivityPage from './page'

describe('historial administrativo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    redirectMock.mockImplementation(() => { throw new Error('redirect') })
    for (const method of ['order', 'range', 'eq', 'gte', 'lt'] as const) query[method].mockReturnValue(query)
    fromMock.mockReturnValue({ select: () => query })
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
})
