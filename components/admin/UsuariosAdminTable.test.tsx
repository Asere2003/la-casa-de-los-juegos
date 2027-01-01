import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/actions/admin', () => ({ cambiarRolUsuario: vi.fn() }))

import UsuariosAdminTable from './UsuariosAdminTable'

const usuarios = [
  { id: 'owner-1', nombre: 'Propietario', email: 'owner@example.test', telefono: null, ciudad: null,
    pais: null, role: 'owner', created_at: '2026-01-01', total_orders: 0, total_spent: 0 },
  { id: 'user-1', nombre: 'Cliente', email: 'user@example.test', telefono: null, ciudad: null,
    pais: null, role: 'user', created_at: '2026-01-01', total_orders: 0, total_spent: 0 },
]

describe('controles de roles en el listado', () => {
  it('un admin puede consultar usuarios sin controles de cambio', () => {
    render(<UsuariosAdminTable usuarios={usuarios} canManageRoles={false} />)
    expect(screen.getAllByText('Cliente').length).toBeGreaterThan(0)
    expect(screen.queryByLabelText(/Cambiar rol del usuario/)).toBeNull()
  })

  it('owner puede gestionar roles no propietarios, sin opción owner', () => {
    render(<UsuariosAdminTable usuarios={usuarios} canManageRoles />)
    const controls = screen.getAllByLabelText('Cambiar rol del usuario user-1')
    expect(controls).toHaveLength(2)
    expect(screen.queryByLabelText('Cambiar rol del usuario owner-1')).toBeNull()
    controls.forEach(control => expect(within(control).queryByRole('option', { name: 'Propietario' })).toBeNull())
  })
})
