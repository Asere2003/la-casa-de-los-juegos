import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AdminLoading from '../AdminLoading'

describe('skeleton del administrador', () => {
  it.each(['cards', 'table', 'form', 'detail', 'gallery'] as const)('expone el estado de carga de %s', variant => {
    const { container } = render(<AdminLoading variant={variant} label="Cargando sección" />)
    expect(screen.getByRole('status', { name: 'Cargando sección' })).toHaveAttribute('aria-busy', 'true')
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument()
  })
})
