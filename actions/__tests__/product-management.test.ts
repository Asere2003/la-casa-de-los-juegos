import { beforeEach, describe, expect, it, vi } from 'vitest'
const { requireAdmin, from, insert, update, remove, rpc } = vi.hoisted(() => ({
  requireAdmin: vi.fn(), from: vi.fn(), insert: vi.fn(), update: vi.fn(), remove: vi.fn(), rpc: vi.fn(),
}))
vi.mock('@/lib/supabase/requireAdmin', () => ({ requireAdmin }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from, rpc }) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
import { crearProducto, editarProducto, borrarProducto } from '../admin'

function form(overrides: Record<string, string> = {}) {
  const data = new FormData()
  for (const [key, value] of Object.entries({ name: 'Juego', slug: 'juego', sku: 'J-1', price: '12.50', stock: '3', category_id: 'c1', images: '[]', ...overrides })) data.set(key, value)
  return data
}
function setup(opts: { duplicate?: string; deleteResult?: string; deleteError?: boolean; original?: Record<string, unknown>; savedStock?: number } = {}) {
  const query = {
    eq: vi.fn().mockReturnThis(), neq: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockImplementation(function (this: unknown) {
      const field = query.eq.mock.calls.at(-1)?.[0]
      return { data: field === 'id' ? { id: 'c1' } : opts.duplicate === field ? { id: 'other' } : null, error: null }
    }),
  }
  from.mockImplementation((table: string) => ({
    select: (columns: string) => table === 'products' && columns.includes('name, slug') ? { eq: () => ({ maybeSingle: () => ({ data: opts.original ?? { name: 'Juego', slug: 'juego', sku: 'J-1', price: 12.5, compare_price: null, stock: 3, min_players: null, max_players: null, category_id: 'c1', images: [] }, error: null }) }) }
      : query,
    insert, update, delete: remove,
  }))
  insert.mockResolvedValue({ error: null })
  update.mockReturnValue({ eq: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { stock: opts.savedStock ?? 3 }, error: null }) }) }) })
  remove.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) })
  rpc.mockImplementation((name: string, args: Record<string, unknown>) => {
    if (name === 'delete_product_with_admin_log') return Promise.resolve({ data: opts.deleteResult ?? 'deleted', error: opts.deleteError ? { message: 'failed' } : null })
    if (name === 'toggle_product_with_admin_log') return Promise.resolve({ data: { value: args.p_value, changed: true }, error: null })
    return Promise.resolve({ data: { id: 'p1', stock: opts.savedStock ?? 3, changed: true }, error: null })
  })
}

describe('product management actions', () => {
  beforeEach(() => { vi.clearAllMocks(); requireAdmin.mockResolvedValue({ user: { id: 'admin' }, supabase: { rpc } }); setup() })
  it('creates a validated product', async () => {
    expect(await crearProducto(form())).toEqual({ success: true })
    expect(rpc).toHaveBeenCalledWith('write_product_with_admin_log', expect.objectContaining({
      p_product_id: null, p_data: expect.objectContaining({ price: 12.5, stock: 3, slug: 'juego' }),
    }))
  })
  it('edits a validated product', async () => {
    expect(await editarProducto('p1', form())).toMatchObject({ success: true, stock: 3 })
    expect(rpc).toHaveBeenCalledWith('write_product_with_admin_log', expect.objectContaining({
      p_product_id: 'p1', p_data: expect.objectContaining({ name: 'Juego' }),
    }))
  })
  it('allows editing a historical price pair without touching it', async () => {
    setup({ original: { name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: 50, compare_price: 39.99, stock: 3, min_players: null, max_players: null, category_id: 'c1', images: [] } })
    expect(await editarProducto('p1', form({ name: 'Catan Ingles revisado', slug: 'catan-ingles', sku: 'CAT-1', price: '50', compare_price: '39.99' }))).toMatchObject({ success: true })
    expect(rpc).toHaveBeenCalledWith('write_product_with_admin_log', expect.objectContaining({
      p_data: expect.objectContaining({ price: 50, compare_price: 39.99 }),
    }))
  })
  it('blocks changed inconsistent prices on edit', async () => {
    setup({ original: { name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: 50, compare_price: 39.99, stock: 3, min_players: null, max_players: null, category_id: 'c1', images: [] } })
    expect(await editarProducto('p1', form({ name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: '51', compare_price: '39.99' }))).toMatchObject({ fieldErrors: { compare_price: expect.any(String) } })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('allows clearing the old price on edit', async () => {
    setup({ original: { name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: 50, compare_price: 39.99, stock: 3, min_players: null, max_players: null, category_id: 'c1', images: [] } })
    expect(await editarProducto('p1', form({ name: 'Catan Ingles', slug: 'catan-ingles', sku: 'CAT-1', price: '50', compare_price: '' }))).toMatchObject({ success: true })
    expect(rpc).toHaveBeenCalledWith('write_product_with_admin_log', expect.objectContaining({
      p_data: expect.objectContaining({ compare_price: null }),
    }))
  })
  it('rejects negative stock on the server', async () => {
    expect(await crearProducto(form({ stock: '-1' }))).toMatchObject({ fieldErrors: { stock: expect.any(String) } })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('persists and records an authorized stock change', async () => {
    setup({ savedStock: 5 })
    expect(await editarProducto('p1', form({ stock: '5' }))).toMatchObject({ success: true, stock: 5 })
    expect(rpc).toHaveBeenCalledWith('write_product_with_admin_log', expect.objectContaining({
      p_data: expect.objectContaining({ stock: 5 }),
    }))
    expect(insert).not.toHaveBeenCalled()
  })
  it('rejects duplicate slug before writing', async () => {
    setup({ duplicate: 'slug' })
    expect(await crearProducto(form())).toMatchObject({ fieldErrors: { slug: expect.any(String) } })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('blocks deletion when order lines exist', async () => {
    setup({ deleteResult: 'has_orders' })
    expect(await borrarProducto('p1')).toMatchObject({ error: expect.stringContaining('Desactívalo') })
    expect(rpc).toHaveBeenCalledWith('delete_product_with_admin_log', { p_product_id: 'p1' })
    expect(remove).not.toHaveBeenCalled()
  })
  it('fails closed when the atomic deletion or audit fails', async () => {
    setup({ deleteError: true })
    expect(await borrarProducto('p1')).toHaveProperty('error')
    expect(remove).not.toHaveBeenCalled()
  })
  it('deletes and audits only when no order lines exist', async () => {
    expect(await borrarProducto('p1')).toEqual({ success: true })
    expect(rpc).toHaveBeenCalledWith('delete_product_with_admin_log', { p_product_id: 'p1' })
    expect(remove).not.toHaveBeenCalled()
  })
  it('rejects products referenced outside order items', async () => {
    setup({ deleteResult: 'referenced' })
    expect(await borrarProducto('p1')).toMatchObject({ error: expect.stringContaining('referencias') })
  })
  it('does not report success when the product has already gone', async () => {
    setup({ deleteResult: 'not_found' })
    expect(await borrarProducto('p1')).toMatchObject({ error: expect.stringContaining('ya no existe') })
  })
  it('uses the verified session client and never sends an actor id', async () => {
    expect(await borrarProducto('p1')).toEqual({ success: true })
    expect(rpc).toHaveBeenCalledWith('delete_product_with_admin_log', { p_product_id: 'p1' })
    expect(from).not.toHaveBeenCalled()
  })
  it('does not use a service-role write for create, edit or toggles', async () => {
    expect(await crearProducto(form())).toEqual({ success: true })
    expect(await editarProducto('p1', form())).toMatchObject({ success: true })
    const { toggleActivo, toggleDestacado } = await import('../admin')
    expect(await toggleActivo('p1', false)).toEqual({ success: true, active: false })
    expect(await toggleDestacado('p1', true)).toEqual({ success: true, featured: true })
    expect(insert).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
    expect(rpc).toHaveBeenCalledTimes(4)
  })
  it('rejects a stale edit before writing', async () => {
    setup({ original: { name: 'Juego', slug: 'juego', sku: 'J-1', price: 12.5, compare_price: null, stock: 3, min_players: null, max_players: null, category_id: 'c1', images: [], updated_at: 'newer' } })
    const data = form(); data.set('expected_updated_at', 'older')
    expect(await editarProducto('p1', data)).toMatchObject({ error: expect.stringContaining('cambió') })
    expect(rpc).not.toHaveBeenCalled()
  })
  it('reports a concurrent database edit without claiming success', async () => {
    rpc.mockResolvedValue({ data: { status: 'conflict' }, error: null })
    expect(await editarProducto('p1', form())).toMatchObject({ error: expect.stringContaining('cambió') })
  })
  it('reports an audit failure without claiming that create succeeded', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23514' } })
    expect(await crearProducto(form())).toHaveProperty('error')
    expect(insert).not.toHaveBeenCalled()
  })
  it('accepts a no-op result without writing a separate audit row', async () => {
    rpc.mockResolvedValue({ data: { id: 'p1', stock: 3, changed: false }, error: null })
    expect(await editarProducto('p1', form())).toMatchObject({ success: true, stock: 3 })
    expect(insert).not.toHaveBeenCalled()
  })
  it.each([
    ['42501', 'permiso'], ['55P03', 'modificado'], ['23503', 'referencias'],
    ['PGRST202', 'no está disponible'],
  ])('returns a controlled error for SQLSTATE %s', async (code, message) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    rpc.mockResolvedValue({ data: null, error: { code, message: 'database detail', details: null } })
    expect(await borrarProducto('p1')).toMatchObject({ error: expect.stringContaining(message) })
    expect(log).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ code, message: 'database detail' }))
    log.mockRestore()
  })
  it('does not report success if audit insert raises an unexpected database error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    rpc.mockResolvedValue({ data: null, error: { code: '23514', message: 'audit constraint failed' } })
    expect(await borrarProducto('p1')).toMatchObject({ error: expect.stringContaining('23514') })
    log.mockRestore()
  })
})
