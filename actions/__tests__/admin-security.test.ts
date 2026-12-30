import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getUser, single, from, serviceFrom, insert, update, remove, eq, rpc } = vi.hoisted(() => ({
  getUser: vi.fn(), single: vi.fn(), from: vi.fn(), serviceFrom: vi.fn(), insert: vi.fn(),
  update: vi.fn(), remove: vi.fn(), eq: vi.fn(), rpc: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({
  auth: { getUser }, from, rpc,
}) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: serviceFrom }) }))

import { crearProducto, editarProducto, toggleActivo, toggleDestacado, borrarProducto, actualizarEstadoPedido, cambiarRolUsuario } from '../admin'

const form = new FormData()
const operations = [
  () => crearProducto(form), () => editarProducto('p1', form),
  () => toggleActivo('p1', true), () => toggleDestacado('p1', true),
  () => borrarProducto('p1'), () => actualizarEstadoPedido('o1', 'paid'),
  () => cambiarRolUsuario('u2', 'admin', 'user'),
]

describe('administrative actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    eq.mockReturnValue({ single })
    serviceFrom.mockReturnValue({ select: () => ({ eq }), insert, update, delete: remove })
    from.mockReturnValue({ insert, update, delete: remove })
  })

  it('rejects anonymous calls before any database mutation', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null })
    for (const operation of operations) expect(await operation()).toEqual({ error: 'No autenticado' })
    expect(from).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects signed-in non-admin calls before any mutation', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null })
    single.mockResolvedValue({ data: { role: 'user' }, error: null })
    for (const operation of operations) expect(await operation()).toEqual({ error: 'No autorizado' })
    expect(serviceFrom).toHaveBeenCalledTimes(operations.length)
    expect(from).not.toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([true, false])('allows an admin to set featured=%s', async featured => {
    getUser.mockResolvedValue({ data: { user: { id: 'admin' } }, error: null })
    single.mockResolvedValue({ data: { role: 'admin' }, error: null })
    rpc.mockResolvedValue({ data: { value: featured }, error: null })
    expect(await toggleDestacado('p1', featured)).toEqual({ success: true, featured })
    expect(rpc).toHaveBeenCalledWith('toggle_product_with_admin_log', { p_product_id: 'p1', p_field: 'featured', p_value: featured })
  })

  it.each([true, false])('allows an admin to set active=%s', async active => {
    getUser.mockResolvedValue({ data: { user: { id: 'admin' } }, error: null })
    single.mockResolvedValue({ data: { role: 'admin' }, error: null })
    rpc.mockResolvedValue({ data: { value: active }, error: null })
    expect(await toggleActivo('p1', active)).toEqual({ success: true, active })
    expect(serviceFrom).toHaveBeenCalledWith('profiles')
    expect(serviceFrom).not.toHaveBeenCalledWith('products')
    expect(from).not.toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledWith('toggle_product_with_admin_log', { p_product_id: 'p1', p_field: 'active', p_value: active })
  })
})
