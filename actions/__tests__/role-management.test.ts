import { beforeEach, describe, expect, it, vi } from 'vitest'

const { requireAdmin, rpc, revalidatePath } = vi.hoisted(() => ({
  requireAdmin: vi.fn(), rpc: vi.fn(), revalidatePath: vi.fn(),
}))
vi.mock('@/lib/supabase/requireAdmin', () => ({ requireAdmin }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath }))

import { cambiarRolUsuario } from '../admin'

describe('cambio de rol administrativo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    requireAdmin.mockResolvedValue({ user: { id: 'admin-1' }, supabase: { rpc } })
    rpc.mockResolvedValue({ data: 'updated', error: null })
  })

  it.each([['No autenticado'], ['No autorizado']])('bloquea %s antes de llamar a la RPC', async error => {
    requireAdmin.mockResolvedValue({ error })
    expect(await cambiarRolUsuario('user-1', 'admin', 'user')).toEqual({ error })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('envía solo ID y roles a la RPC bajo la sesión verificada', async () => {
    expect(await cambiarRolUsuario('user-1', 'admin', 'user')).toEqual({ success: true, role: 'admin' })
    expect(rpc).toHaveBeenCalledExactlyOnceWith('change_user_role_with_admin_log', {
      p_user_id: 'user-1', p_expected_role: 'user', p_new_role: 'admin',
    })
    expect(revalidatePath).toHaveBeenCalledWith('/[locale]/admin/usuarios', 'page')
    expect(requireAdmin).toHaveBeenCalledWith('users.manageRoles')
  })

  it('permite a owner gestionar staff a través de la RPC auditada', async () => {
    expect(await cambiarRolUsuario('user-1', 'staff', 'user')).toEqual({ success: true, role: 'staff' })
    expect(rpc).toHaveBeenCalledWith('change_user_role_with_admin_log', {
      p_user_id: 'user-1', p_expected_role: 'user', p_new_role: 'staff',
    })
  })

  it('rechaza roles inesperados sin llamar a la base de datos', async () => {
    expect(await cambiarRolUsuario('user-1', 'owner' as 'admin', 'user')).toHaveProperty('error')
    expect(await cambiarRolUsuario('user-1', 'user', 'owner' as 'admin')).toHaveProperty('error')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('explica el bloqueo de owner devuelto por la RPC sin afirmar éxito', async () => {
    rpc.mockResolvedValue({ data: 'protected_owner', error: null })
    expect(await cambiarRolUsuario('user-1', 'admin', 'user')).toMatchObject({ error: expect.stringContaining('propietario') })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each([
    ['last_admin', 'último administrador'],
    ['self_demote', 'propio rol'],
    ['conflict', 'cambió'],
    ['not_found', 'no existe'],
  ])('explica el resultado %s sin afirmar éxito', async (status, message) => {
    rpc.mockResolvedValue({ data: status, error: null })
    expect(await cambiarRolUsuario('user-1', 'user', 'admin')).toMatchObject({ error: expect.stringContaining(message) })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('acepta un clic repetido sin registrar otro cambio', async () => {
    rpc.mockResolvedValue({ data: 'unchanged', error: null })
    expect(await cambiarRolUsuario('user-1', 'admin', 'admin')).toEqual({ success: true, role: 'admin' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each(['42501', '55P03', '23514'])('no afirma éxito cuando falla SQL %s', async code => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    rpc.mockResolvedValue({ data: null, error: { code, message: 'database failure' } })
    expect(await cambiarRolUsuario('user-1', 'admin', 'user')).toHaveProperty('error')
    expect(revalidatePath).not.toHaveBeenCalled()
    log.mockRestore()
  })
})
