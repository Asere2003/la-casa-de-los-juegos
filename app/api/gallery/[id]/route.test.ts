import { beforeEach, describe, expect, it, vi } from 'vitest'
const { requireAdmin, createAdminClient, update, eq, select, single } = vi.hoisted(() => ({
  requireAdmin: vi.fn(), createAdminClient: vi.fn(), update: vi.fn(), eq: vi.fn(), select: vi.fn(), single: vi.fn(),
}))
vi.mock('@/lib/supabase/requireAdmin', () => ({ requireAdmin }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient }))
import { PATCH } from './route'
const params = { params: Promise.resolve({ id: 'photo1' }) }
function request(body: unknown) { return new Request('http://localhost/api/gallery/photo1', { method: 'PATCH', body: JSON.stringify(body) }) }
describe('gallery PATCH', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    createAdminClient.mockReturnValue({ from: () => ({ update }) })
    update.mockReturnValue({ eq }); eq.mockReturnValue({ select }); select.mockReturnValue({ single })
    single.mockResolvedValue({ data: { id: 'photo1' }, error: null })
  })
  it.each([['No autenticado', 401], ['No autorizado', 403]] as const)('rejects %s', async (error, status) => {
    requireAdmin.mockResolvedValue({ error })
    expect((await PATCH(request({ visible: true }), params)).status).toBe(status)
    expect(createAdminClient).not.toHaveBeenCalled()
  })
  it.each([{ role: 'admin' }, { visible: 'yes' }, { featured: 1 }, {}, []])('rejects invalid updates', async body => {
    requireAdmin.mockResolvedValue({ user: { id: 'admin' } })
    expect((await PATCH(request(body), params)).status).toBe(400)
    expect(update).not.toHaveBeenCalled()
  })
  it('updates only allowed booleans for admin', async () => {
    requireAdmin.mockResolvedValue({ user: { id: 'admin' } })
    expect((await PATCH(request({ visible: false, featured: true }), params)).status).toBe(200)
    expect(update).toHaveBeenCalledWith({ visible: false, featured: true })
  })
})
