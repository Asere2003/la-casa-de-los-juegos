import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getUser, from, select, eq, single } = vi.hoisted(() => ({
  getUser: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(), single: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(async () => ({ auth: { getUser } })) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn(() => ({ from })) }))

import { requireAdmin } from './requireAdmin'

describe('autorización administrativa en servidor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getUser.mockResolvedValue({ data: { user: { id: 'actor-id' } }, error: null })
    from.mockReturnValue({ select })
    select.mockReturnValue({ eq })
    eq.mockReturnValue({ single })
  })

  it('rechaza una sesión ausente sin consultar perfiles', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null })
    expect(await requireAdmin('products.manage')).toEqual({ error: 'No autenticado' })
    expect(from).not.toHaveBeenCalled()
  })

  it.each(['owner', 'admin'])('autoriza a %s para las capacidades actuales', async role => {
    single.mockResolvedValue({ data: { role }, error: null })
    expect(await requireAdmin('products.manage')).toHaveProperty('user.id', 'actor-id')
    expect(eq).toHaveBeenCalledWith('id', 'actor-id')
  })

  it.each(['staff', 'user', 'other', null])('deniega a %s', async role => {
    single.mockResolvedValue({ data: { role }, error: null })
    expect(await requireAdmin('products.manage')).toEqual({ error: 'No autorizado' })
  })

  it('deniega cuando falla la lectura del rol', async () => {
    single.mockResolvedValue({ data: null, error: { message: 'error' } })
    expect(await requireAdmin('users.manageRoles')).toEqual({ error: 'No autorizado' })
  })
})
