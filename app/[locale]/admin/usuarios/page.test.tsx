import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

const mocks = vi.hoisted(() => ({ role: 'admin', tableProps: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'actor-1' } } }) },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { role: mocks.role } }) }) }) }),
  }),
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: { admin: { listUsers: async () => ({ data: { users: [] } }) } },
    from: (table: string) => table === 'profiles'
      ? { select: () => ({ order: async () => ({ data: [] }) }) }
      : { select: async () => ({ data: [] }) },
  }),
}))
vi.mock('@/lib/supabase/requireAdmin', () => ({ isActiveAuthUser: () => true }))
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`) } }))
vi.mock('@/components/admin/UsuariosAdminTable', () => ({
  default: (props: unknown) => { mocks.tableProps(props); return null },
}))

import AdminUsuariosPage from './page'

describe('acceso al listado de usuarios', () => {
  beforeEach(() => { mocks.tableProps.mockClear() })

  it.each([
    ['owner', true],
    ['admin', false],
  ])('%s consulta el listado con gestión de roles %s', async (role, canManageRoles) => {
    mocks.role = role
    render(await AdminUsuariosPage({ params: Promise.resolve({ locale: 'es' }) }))
    expect(mocks.tableProps).toHaveBeenCalledWith(expect.objectContaining({ canManageRoles }))
  })

  it.each(['staff', 'user'])('bloquea a %s antes de consultar usuarios', async role => {
    mocks.role = role
    await expect(AdminUsuariosPage({ params: Promise.resolve({ locale: 'es' }) })).rejects.toThrow('redirect:/es')
    expect(mocks.tableProps).not.toHaveBeenCalled()
  })
})
