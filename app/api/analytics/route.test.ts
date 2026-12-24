import { beforeEach, describe, expect, it, vi } from 'vitest'
const { requireAdmin, getAnalyticsData } = vi.hoisted(() => ({ requireAdmin: vi.fn(), getAnalyticsData: vi.fn() }))
vi.mock('@/lib/supabase/requireAdmin', () => ({ requireAdmin }))
vi.mock('@/lib/analytics', () => ({ getAnalyticsData }))
import { GET } from './route'
describe('analytics API authorization', () => {
  beforeEach(() => vi.clearAllMocks())
  it.each([['No autenticado', 401], ['No autorizado', 403]] as const)('rejects %s', async (error, status) => {
    requireAdmin.mockResolvedValue({ error })
    expect((await GET()).status).toBe(status)
    expect(getAnalyticsData).not.toHaveBeenCalled()
  })
  it('returns data for an admin', async () => {
    requireAdmin.mockResolvedValue({ user: { id: 'admin' }, supabase: {} })
    getAnalyticsData.mockResolvedValue({ sessions: '3' })
    expect(await (await GET()).json()).toEqual({ sessions: '3' })
  })
})
