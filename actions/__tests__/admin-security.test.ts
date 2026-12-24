import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getUser, single, from, serviceFrom, insert, update, remove, eq } = vi.hoisted(() => ({
  getUser: vi.fn(), single: vi.fn(), from: vi.fn(), serviceFrom: vi.fn(), insert: vi.fn(),
  update: vi.fn(), remove: vi.fn(), eq: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({
  auth: { getUser }, from,
}) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: serviceFrom }) }))

import { crearProducto, editarProducto, toggleActivo, toggleDestacado, borrarProducto, actualizarEstadoPedido, cambiarRolUsuario } from '../admin'

const form = new FormData()
const operations = [
  () => crearProducto(form), () => editarProducto('p1', form),
  () => toggleActivo('p1', true), () => toggleDestacado('p1', true),
  () => borrarProducto('p1'), () => actualizarEstadoPedido('o1', 'paid'),
  () => cambiarRolUsuario('u2', 'admin'),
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
  })

  it.each([true, false])('allows an admin to set featured=%s', async featured => {
    getUser.mockResolvedValue({ data: { user: { id: 'admin' } }, error: null })
    single.mockResolvedValue({ data: { role: 'admin' }, error: null })
    update.mockReturnValue({ eq: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { featured }, error: null }) }) }) })
    expect(await toggleDestacado('p1', featured)).toEqual({ success: true, featured })
  })

  it.each([true, false])('allows an admin to set active=%s', async active => {
    getUser.mockResolvedValue({ data: { user: { id: 'admin' } }, error: null })
    single.mockResolvedValue({ data: { role: 'admin' }, error: null })
    update.mockReturnValue({ eq: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { active }, error: null }) }) }) })
    expect(await toggleActivo('p1', active)).toEqual({ success: true, active })
    expect(serviceFrom).toHaveBeenCalledWith('profiles')
    expect(serviceFrom).toHaveBeenCalledWith('products')
    expect(from).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ active }))
  })
})
