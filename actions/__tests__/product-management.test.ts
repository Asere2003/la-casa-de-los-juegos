import { beforeEach, describe, expect, it, vi } from 'vitest'
const { requireAdmin, from, insert, update, remove } = vi.hoisted(() => ({
  requireAdmin: vi.fn(), from: vi.fn(), insert: vi.fn(), update: vi.fn(), remove: vi.fn(),
}))
vi.mock('@/lib/supabase/requireAdmin', () => ({ requireAdmin }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from }) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
import { crearProducto, editarProducto, borrarProducto, toggleActivo, toggleDestacado } from '../admin'

function form(overrides: Record<string, string> = {}) {
  const data = new FormData()
  for (const [key, value] of Object.entries({ name: 'Juego', slug: 'juego', sku: 'J-1', price: '12.50', stock: '3', category_id: 'c1', images: '[]', ...overrides })) data.set(key, value)
  return data
}
function setup(opts: { duplicate?: string; history?: number; queryError?: boolean; original?: Record<string, unknown>; savedStock?: number } = {}) {
  const query = {
    eq: vi.fn().mockReturnThis(), neq: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockImplementation(function (this: unknown) {
      const field = query.eq.mock.calls.at(-1)?.[0]
      return { data: field === 'id' ? { id: 'c1' } : opts.duplicate === field ? { id: 'other' } : null, error: null }
    }),
  }
  from.mockImplementation((table: string) => ({
    select: (columns: string) => table === 'order_items' ? { eq: async () => ({ count: opts.history ?? 0, error: opts.queryError ? { message: 'query failed' } : null }) }
      : table === 'products' && columns.includes('name, slug') ? { eq: () => ({ maybeSingle: () => ({ data: opts.original ?? { name: 'Juego', slug: 'juego', sku: 'J-1', price: 12.5, compare_price: null, stock: 3, min_players: null, max_players: null, category_id: 'c1', images: [] }, error: null }) }) }
      : query,
    insert, update, delete: remove,
  }))
  insert.mockResolvedValue({ error: null })
  update.mockReturnValue({ eq: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { stock: opts.savedStock ?? 3 }, error: null }) }) }) })
  remove.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) })
}

describe('product management actions', () => {
  beforeEach(() => { vi.clearAllMocks(); requireAdmin.mockResolvedValue({ user: { id: 'admin' } }); setup() })
  it('creates a validated product', async () => {
    expect(await crearProducto(form())).toEqual({ success: true })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ price: 12.5, stock: 3, slug: 'juego' }))
  })
  it('edits a validated product', async () => {
    expect(await editarProducto('p1', form())).toMatchObject({ success: true, stock: 3 })
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ name: 'Juego' }))
  })
  it('allows editing a historical price pair without touching it', async () => {
    setup({ original: { name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: 50, compare_price: 39.99, stock: 3, min_players: null, max_players: null, category_id: 'c1', images: [] } })
    expect(await editarProducto('p1', form({ name: 'Catan Ingles revisado', slug: 'catan-ingles', sku: 'CAT-1', price: '50', compare_price: '39.99' }))).toMatchObject({ success: true })
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ price: 50, compare_price: 39.99 }))
  })
  it('blocks changed inconsistent prices on edit', async () => {
    setup({ original: { name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: 50, compare_price: 39.99, stock: 3, min_players: null, max_players: null, category_id: 'c1', images: [] } })
    expect(await editarProducto('p1', form({ name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: '51', compare_price: '39.99' }))).toMatchObject({ fieldErrors: { compare_price: expect.any(String) } })
    expect(update).not.toHaveBeenCalled()
  })
  it('allows clearing the old price on edit', async () => {
    setup({ original: { name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: 50, compare_price: 39.99, stock: 3, min_players: null, max_players: null, category_id: 'c1', images: [] } })
    expect(await editarProducto('p1', form({ name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: '50', compare_price: '' }))).toMatchObject({ success: true })
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ compare_price: null }))
  })
  it('rejects negative stock on the server', async () => {
    expect(await crearProducto(form({ stock: '-1' }))).toMatchObject({ fieldErrors: { stock: expect.any(String) } })
    expect(insert).not.toHaveBeenCalled()
  })
  it('persists and records an authorized stock change', async () => {
    setup({ savedStock: 5 })
    expect(await editarProducto('p1', form({ stock: '5' }))).toMatchObject({ success: true, stock: 5 })
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ actor_id: 'admin', field: 'stock', old_value: '3', new_value: '5' }))
  })
  it('rejects duplicate slug before writing', async () => {
    setup({ duplicate: 'slug' })
    expect(await crearProducto(form())).toMatchObject({ fieldErrors: { slug: expect.any(String) } })
    expect(insert).not.toHaveBeenCalled()
  })
  it('blocks deletion when order lines exist', async () => {
    setup({ history: 1 })
    expect(await borrarProducto('p1')).toMatchObject({ error: expect.stringContaining('Desactívalo') })
    expect(remove).not.toHaveBeenCalled()
  })
  it('fails closed when order history cannot be checked', async () => {
    setup({ queryError: true })
    expect(await borrarProducto('p1')).toHaveProperty('error')
    expect(remove).not.toHaveBeenCalled()
  })
  it('deletes only when no order lines exist', async () => {
    expect(await borrarProducto('p1')).toEqual({ success: true })
    expect(remove).toHaveBeenCalled()
  })
})
