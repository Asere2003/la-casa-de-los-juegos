import { beforeEach, describe, expect, it, vi } from 'vitest'
const { requireAdmin, createAdminClient, from, update, auditInsert, sendEstadoPedido } = vi.hoisted(() => ({
  requireAdmin: vi.fn(), createAdminClient: vi.fn(), from: vi.fn(), update: vi.fn(), auditInsert: vi.fn(), sendEstadoPedido: vi.fn(),
}))
vi.mock('@/lib/supabase/requireAdmin', () => ({ requireAdmin }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/email/estado-pedido', () => ({ sendEstadoPedido }))
import { actualizarEstadoPedido } from '../admin'

function setup(opts: { status?: string; saved?: string | null; email?: string | null; auditError?: boolean } = {}) {
  const status = opts.status ?? 'paid'
  const saved = opts.saved === undefined ? 'processing' : opts.saved
  const read = { eq: () => ({ maybeSingle: async () => ({ data: { id: 'order-1', status, shipping_email: opts.email ?? null }, error: null }) }) }
  const write = { eq: vi.fn().mockReturnThis(), select: () => ({ maybeSingle: async () => ({ data: saved ? { status: saved } : null, error: null }) }) }
  update.mockReturnValue(write)
  auditInsert.mockResolvedValue({ error: opts.auditError ? { message: 'audit missing' } : null })
  from.mockImplementation((table: string) => table === 'orders' ? { select: () => read, update } : { insert: auditInsert })
  createAdminClient.mockReturnValue({ from })
  return write
}

describe('admin order state action', () => {
  beforeEach(() => { vi.clearAllMocks(); requireAdmin.mockResolvedValue({ user: { id: 'admin-1' } }); setup() })
  it('rejects unauthenticated and non-admin callers before creating service client', async () => {
    for (const error of ['No autenticado', 'No autorizado']) {
      requireAdmin.mockResolvedValue({ error })
      expect(await actualizarEstadoPedido('order-1', 'processing')).toEqual({ error })
    }
    expect(createAdminClient).not.toHaveBeenCalled()
  })
  it('rejects an invalid transition without writing', async () => {
    expect(await actualizarEstadoPedido('order-1', 'delivered')).toHaveProperty('error')
    expect(update).not.toHaveBeenCalled()
  })
  it('persists an allowed transition and records actor and values', async () => {
    const write = setup()
    expect(await actualizarEstadoPedido('order-1', 'processing')).toMatchObject({ success: true, status: 'processing' })
    expect(write.eq).toHaveBeenCalledWith('status', 'paid')
    expect(auditInsert).toHaveBeenCalledWith(expect.objectContaining({ actor_id: 'admin-1', old_value: 'paid', new_value: 'processing' }))
  })
  it('rejects a stale concurrent update', async () => {
    setup({ saved: null })
    expect(await actualizarEstadoPedido('order-1', 'processing')).toMatchObject({ error: expect.stringContaining('Recarga') })
    expect(auditInsert).not.toHaveBeenCalled()
  })
  it('reports an audit failure without hiding the persisted status', async () => {
    setup({ auditError: true })
    expect(await actualizarEstadoPedido('order-1', 'processing')).toMatchObject({ success: true, warning: expect.stringContaining('auditoría') })
  })
})
