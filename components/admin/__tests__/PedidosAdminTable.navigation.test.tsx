import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Order } from '@/types/orders'
import PedidosAdminTable from '../PedidosAdminTable'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }))
vi.mock('next/link', () => ({ default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => <a href={href} {...props}>{children}</a> }))

const orders = Array.from({ length: 11 }, (_, i) => ({
  id: `order-${i}`, status: i < 10 ? 'paid' : 'shipped', total: 20,
  shipping_name: i === 0 ? 'Ana' : `Cliente ${i}`, shipping_email: `user${i}@example.com`,
  created_at: '2026-01-01T10:00:00Z', order_items: [],
})) as Order[]

describe('admin order list navigation', () => {
  beforeEach(() => window.history.replaceState(null, '', '/es/admin/pedidos'))
  it('restores filters after opening a detail and going back', async () => {
    const view = render(<PedidosAdminTable orders={orders} locale="es" />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'paid' } })
    view.rerender(<PedidosAdminTable orders={orders} locale="es" />)
    fireEvent.change(screen.getByPlaceholderText('Buscar por nombre, email o nº pedido...'), { target: { value: 'Ana' } })
    view.rerender(<PedidosAdminTable orders={orders} locale="es" />)
    expect(window.location.search).toContain('status=paid')
    expect(window.location.search).toContain('search=Ana')
    expect(screen.getAllByRole('link', { name: 'Ver detalle' })[0].getAttribute('href')).toContain('from=')
    window.history.pushState(null, '', '/es/admin/pedidos/order-0')
    window.history.back()
    await waitFor(() => expect(window.location.pathname).toBe('/es/admin/pedidos'))
    view.rerender(<PedidosAdminTable orders={orders} locale="es" />)
    expect(screen.getByRole('combobox')).toHaveProperty('value', 'paid')
    expect(screen.getByPlaceholderText('Buscar por nombre, email o nº pedido...')).toHaveProperty('value', 'Ana')
  })
  it('restores page from URL and resets it when filtering', () => {
    window.history.replaceState(null, '', '/es/admin/pedidos?page=2')
    const view = render(<PedidosAdminTable orders={orders} locale="es" />)
    expect(screen.getAllByText(/#ORDER-10/).length).toBeGreaterThan(0)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'shipped' } })
    view.rerender(<PedidosAdminTable orders={orders} locale="es" />)
    expect(window.location.search).toBe('?status=shipped')
  })
})
