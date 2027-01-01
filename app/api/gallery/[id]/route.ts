// app/api/gallery/[id]/route.ts
// PATCH — editar foto | DELETE — eliminar foto (solo admin)

import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/supabase/requireAdmin'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdmin('gallery.manage')
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.error === 'No autenticado' ? 401 : 403 })

  const { id } = await params
  let body: unknown
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  }
  const entries = Object.entries(body)
  if (entries.length === 0 || entries.some(([key, value]) =>
    !['visible', 'featured'].includes(key) || typeof value !== 'boolean'
  )) {
    return NextResponse.json({ error: 'Campos inválidos' }, { status: 400 })
  }

  const adminSupabase = createAdminClient()
  const { data, error } = await adminSupabase
    .from('gallery_photos')
    .update(body)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ photo: data })
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const access = await requireAdmin('gallery.manage')
  if ('error' in access) return NextResponse.json({ error: access.error }, { status: access.error === 'No autenticado' ? 401 : 403 })

  const { id } = await params
  const adminSupabase = createAdminClient()

  // Opcional: borrar de Cloudinary también
  // (requeriría guardar el public_id — añadir campo en el futuro si se necesita)

  const { error } = await adminSupabase
    .from('gallery_photos')
    .delete()
    .eq('id', id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
