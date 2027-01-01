import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

const { cambiarRolUsuario, refresh } = vi.hoisted(() => ({
  cambiarRolUsuario: vi.fn(), refresh: vi.fn(),
}))
vi.mock('@/actions/admin', () => ({ cambiarRolUsuario }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import UsuariosAdminTable from '../UsuariosAdminTable'

const usuarios = [{
  id: 'user-1', nombre: 'Cliente', email: 'cliente@example.test', telefono: null,
  ciudad: null, pais: null, role: 'user', created_at: '2026-01-01T00:00:00Z',
  total_orders: 0, total_spent: 0,
}]

describe('roles en la tabla de usuarios', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('confirm', vi.fn(() => true))
  })

  it('muestra el fallo sin cambiar el rol visible', async () => {
    cambiarRolUsuario.mockResolvedValue({ error: 'El rol cambió. Actualiza el listado.' })
    render(<UsuariosAdminTable usuarios={usuarios} canManageRoles />)
    fireEvent.change(screen.getAllByLabelText('Cambiar rol del usuario user-1')[0], { target: { value: 'admin' } })
    expect(await screen.findAllByRole('alert')).toHaveLength(1)
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('El rol cambió')
    expect(refresh).not.toHaveBeenCalled()
  })

  it('ignora clics repetidos mientras espera la operación', async () => {
    let finish!: (value: { success: boolean; role: string }) => void
    cambiarRolUsuario.mockReturnValue(new Promise(resolve => { finish = resolve }))
    render(<UsuariosAdminTable usuarios={usuarios} canManageRoles />)
    const control = screen.getAllByLabelText('Cambiar rol del usuario user-1')[0]
    fireEvent.change(control, { target: { value: 'admin' } })
    fireEvent.change(control, { target: { value: 'admin' } })
    expect(cambiarRolUsuario).toHaveBeenCalledTimes(1)
    await act(async () => finish({ success: true, role: 'admin' }))
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})
