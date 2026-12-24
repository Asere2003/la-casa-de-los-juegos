import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Product } from '@/types'
import ProductosTable from '../ProductosTable'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }))
vi.mock('next/link', () => ({ default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => <a href={href} {...props}>{children}</a> }))
vi.mock('next/image', () => ({ default: () => null }))
vi.mock('@/actions/admin', () => ({ borrarProducto: vi.fn(), toggleActivo: vi.fn(), toggleDestacado: vi.fn() }))

const products = Array.from({ length: 10 }, (_, index) => ({
  id: `p${index}`, name: index === 0 ? 'Catan Ingles' : `Juego ${index}`, slug: `juego-${index}`,
  category: { name: index < 9 ? 'Juegos de Mesa' : 'Ajedrez', slug: index < 9 ? 'juegos-mesa' : 'ajedrez' },
  price: 20, stock: 2, active: true, featured: false, images: [],
})) as Product[]

describe('product list navigation', () => {
  beforeEach(() => { window.history.replaceState(null, '', '/es/admin/productos'); sessionStorage.clear() })
  it('keeps the result footer for an empty catalogue', () => {
    render(<ProductosTable products={[]} locale="es" />)
    expect(screen.getByText('Mostrando 0–0 de 0 productos')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Anterior|Siguiente/ })).toBeNull()
  })
  it('keeps the footer for no matches and for one result', () => {
    const view = render(<ProductosTable products={products} locale="es" />)
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre o slug...'), { target: { value: 'inexistente' } })
    view.rerender(<ProductosTable products={products} locale="es" />)
    expect(screen.getByText('Mostrando 0–0 de 0 productos')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Anterior|Siguiente/ })).toBeNull()
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre o slug...'), { target: { value: 'Catan' } })
    view.rerender(<ProductosTable products={products} locale="es" />)
    expect(screen.getByText('Mostrando 1–1 de 1 productos')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Anterior|Siguiente/ })).toBeNull()
  })
  it('shows page ranges and resets pagination when filtering', () => {
    const view = render(<ProductosTable products={products} locale="es" />)
    expect(screen.getByText('Mostrando 1–8 de 10 productos')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    view.rerender(<ProductosTable products={products} locale="es" />)
    expect(screen.getByText('Mostrando 9–10 de 10 productos')).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'juegos-mesa' } })
    view.rerender(<ProductosTable products={products} locale="es" />)
    expect(window.location.search).toBe('?category=juegos-mesa')
    expect(screen.getByText('Mostrando 1–8 de 9 productos')).toBeTruthy()
  })
  it('resets page when search changes', () => {
    window.history.replaceState(null, '', '/es/admin/productos?page=2')
    const view = render(<ProductosTable products={products} locale="es" />)
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre o slug...'), { target: { value: 'Catan' } })
    view.rerender(<ProductosTable products={products} locale="es" />)
    expect(window.location.search).toBe('?search=Catan')
    expect(screen.getByText('Mostrando 1–1 de 1 productos')).toBeTruthy()
  })
  it('restores a filtered list from URL after editing and going back', async () => {
    const view = render(<ProductosTable products={products} locale="es" />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'juegos-mesa' } })
    view.rerender(<ProductosTable products={products} locale="es" />)
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre o slug...'), { target: { value: 'Catan' } })
    expect(window.location.search).toContain('category=juegos-mesa')
    expect(window.location.search).toContain('search=Catan')
    window.history.pushState(null, '', '/es/admin/productos/p0')
    window.history.back()
    await waitFor(() => expect(window.location.pathname).toBe('/es/admin/productos'))
    view.rerender(<ProductosTable products={products} locale="es" />)
    expect(screen.getByRole('combobox')).toHaveProperty('value', 'juegos-mesa')
    expect(screen.getByPlaceholderText('Buscar por nombre o slug...')).toHaveProperty('value', 'Catan')
    expect(screen.getByText(/1 producto/) ).toBeTruthy()
  })
  it('moves between table pages with Back and Forward', async () => {
    const view = render(<ProductosTable products={products} locale="es" />)
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    expect(window.location.search).toBe('?page=2')
    window.history.back()
    await waitFor(() => expect(window.location.search).toBe(''))
    view.rerender(<ProductosTable products={products} locale="es" />)
    expect(screen.getAllByText('Catan Ingles').length).toBeGreaterThan(0)
    window.history.forward()
    await waitFor(() => expect(window.location.search).toBe('?page=2'))
    view.rerender(<ProductosTable products={products} locale="es" />)
    expect(screen.getAllByText('Juego 8').length).toBeGreaterThan(0)
  })
  it('restores page from URL on reload', () => {
    window.history.replaceState(null, '', '/es/admin/productos?page=2')
    render(<ProductosTable products={products} locale="es" />)
    expect(screen.getAllByText('Juego 8').length).toBeGreaterThan(0)
    expect(screen.queryByText('Catan Ingles')).toBeNull()
  })
})

