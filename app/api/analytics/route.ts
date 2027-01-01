import { NextResponse } from 'next/server'
import { getAnalyticsData } from '@/lib/analytics'
import { requireAdmin } from '@/lib/supabase/requireAdmin'

export const dynamic = 'force-dynamic'

export async function GET() {
  const access = await requireAdmin('analytics.view')
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.error === 'No autenticado' ? 401 : 403 })

  try {
    const data = await getAnalyticsData()

    return NextResponse.json(data)
  } catch (error) {
    console.error('Analytics API error:', error)

    return NextResponse.json(
      { error: 'Error fetching analytics data' },
      { status: 500 }
    )
  }
}
