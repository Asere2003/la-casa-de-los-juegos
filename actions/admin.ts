'use server'

import { requireAdmin } from '@/lib/supabase/requireAdmin'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient as createServiceClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { validateProduct } from '@/lib/admin/validateProduct'

async function validateProductForSave(supabase: ReturnType<typeof createAdminClient>, formData: FormData, id?: string) {
  let original
  if (id) {
    const { data, error } = await supabase.from('products')
      .select('name, slug, sku, price, compare_price, stock, min_players, max_players, min_age, duration_min, category_id, images')
      .eq('id', id).maybeSingle()
    if (error) return { error: 'No se pudo consultar el producto original.' }
    if (!data) return { error: 'El producto ya no existe.' }
    original = data
  }
  const { errors, values } = validateProduct(formData, original)
  if (Object.keys(errors).length) return { error: 'Revisa los campos indicados.', fieldErrors: errors }

  if (!original || values.categoryId !== String(original.category_id ?? '')) {
    const { data: category, error: categoryError } = await supabase.from('categories').select('id').eq('id', values.categoryId).maybeSingle()
    if (categoryError) return { error: 'No se pudo comprobar la categoría.' }
    if (!category) errors.category_id = 'La categoría seleccionada no existe.'
  }

  for (const field of ['slug', 'sku'] as const) {
    const value = values[field]
    if (!value || (original && value === String(original[field] ?? '').trim())) continue
    let query = supabase.from('products').select('id').eq(field, value)
    if (id) query = query.neq('id', id)
    const { data: existing, error } = await query.limit(1).maybeSingle()
    if (error) return { error: `No se pudo comprobar si el ${field} ya existe.` }
    if (existing) errors[field] = field === 'slug' ? 'Este slug ya está en uso.' : 'Este SKU ya está en uso.'
  }
  if (Object.keys(errors).length) return { error: 'Revisa los campos indicados.', fieldErrors: errors }
  return { values }
}

// ── Crear producto ──────────────────────────────────────────
export async function crearProducto(formData: FormData) {
  const access = await requireAdmin()
  if ('error' in access) return { error: access.error }
  const supabase = createAdminClient()

  const validation = await validateProductForSave(supabase, formData, undefined)
  if ('error' in validation) return validation
  const { values } = validation
  const data = {
    name: values.name,
    name_en: formData.get('name_en') as string || null,
    name_cat: formData.get('name_cat') as string || null,
    slug: values.slug,
    description: formData.get('description') as string || null,
    description_en: formData.get('description_en') as string || null,
    description_cat: formData.get('description_cat') as string || null,
    price: values.price,
    compare_price: values.comparePrice,
    stock: values.stock,
    sku: values.sku,
    category_id: values.categoryId,
    images: values.images,
    difficulty: formData.get('difficulty') as string || null,
    min_players: values.minPlayers,
    max_players: values.maxPlayers,
    min_age: values.minAge,
    duration_min: values.durationMin,
    material: formData.get('material') as string || null,
    origin: formData.get('origin') as string || null,
    badge: formData.get('badge') as string || null,
    featured: formData.get('featured') === 'true',
    active: formData.get('active') === 'true',
  }

  const { error } = await supabase.from('products').insert(data)
  if (error) return { error: 'No se pudo guardar el producto. Comprueba los datos e inténtalo de nuevo.' }

  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true }
}

// ── Editar producto ─────────────────────────────────────────
export async function editarProducto(id: string, formData: FormData) {
  const access = await requireAdmin()
  if ('error' in access) return { error: access.error }
  const supabase = createAdminClient()

  const validation = await validateProductForSave(supabase, formData, id)
  if ('error' in validation) return validation
  const { values } = validation
  const data = {
    name: values.name,
    name_en: formData.get('name_en') as string || null,
    name_cat: formData.get('name_cat') as string || null,
    slug: values.slug,
    description: formData.get('description') as string || null,
    description_en: formData.get('description_en') as string || null,
    description_cat: formData.get('description_cat') as string || null,
    price: values.price,
    compare_price: values.comparePrice,
    stock: values.stock,
    sku: values.sku,
    category_id: values.categoryId,
    images: values.images,
    difficulty: formData.get('difficulty') as string || null,
    min_players: values.minPlayers,
    max_players: values.maxPlayers,
    min_age: values.minAge,
    duration_min: values.durationMin,
    material: formData.get('material') as string || null,
    origin: formData.get('origin') as string || null,
    badge: formData.get('badge') as string || null,
    featured: formData.get('featured') === 'true',
    active: formData.get('active') === 'true',
    updated_at: new Date().toISOString(),
  }

  const { error } = await supabase.from('products').update(data).eq('id', id)
  if (error) return { error: 'No se pudo guardar el producto. Comprueba los datos e inténtalo de nuevo.' }

  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true }
}

// ── Toggle activo/inactivo ──────────────────────────────────
export async function toggleActivo(id: string, active: boolean) {
  const access = await requireAdmin()
  if ('error' in access) return { error: access.error }
  const supabase = createAdminClient()
  const { data: saved, error } = await supabase
    .from('products')
    .update({ active, updated_at: new Date().toISOString() })
    .eq('id', id).select('active').single()

  if (error || !saved) return { error: 'No se pudo actualizar la visibilidad del producto.' }
  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true, active: saved.active as boolean }
}

// ── Toggle destacado ────────────────────────────────────────
export async function toggleDestacado(id: string, featured: boolean) {
  const access = await requireAdmin()
  if ('error' in access) return { error: access.error }
  const supabase = createAdminClient()
  const { data: saved, error } = await supabase
    .from('products')
    .update({ featured, updated_at: new Date().toISOString() })
    .eq('id', id).select('featured').single()

  if (error || !saved) return { error: 'No se pudo actualizar el destacado del producto.' }
  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true, featured: saved.featured as boolean }
}

// ── Borrar producto (solo si no tiene pedidos) ──────────────
export async function borrarProducto(id: string) {
  const access = await requireAdmin()
  if ('error' in access) return { error: access.error }
  const supabase = createAdminClient()

  const { count, error: historyError } = await supabase.from('order_items')
    .select('id', { count: 'exact', head: true }).eq('product_id', id)
  if (historyError) return { error: 'No se pudo comprobar el historial de pedidos. El producto no se ha borrado.' }
  if (count && count > 0) return { error: 'Este producto tiene pedidos históricos. Desactívalo en lugar de borrarlo.' }

  const { error } = await supabase.from('products').delete().eq('id', id)
  if (error) return { error: error.message }

  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true }
}

// ── Actualizar estado de pedido ─────────────────────────────
export async function actualizarEstadoPedido(id: string, status: string) {
  const access = await requireAdmin()
  if ('error' in access) return { error: access.error }
  const { supabase } = access

  const { data: order } = await supabase
    .from('orders')
    .select('shipping_email, id')
    .eq('id', id)
    .single()

  const updateData: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString()
  }

  if (status === 'delivered') {
    updateData.delivered_at = new Date().toISOString()
  }

  const { error } = await supabase
    .from('orders')
    .update(updateData)
    .eq('id', id)

  if (error) return { error: error.message }

  if (order?.shipping_email) {
    const { sendEstadoPedido } = await import('@/lib/email/estado-pedido')
    await sendEstadoPedido({
      to: order.shipping_email,
      orderNumber: order.id.slice(0, 8).toUpperCase(),
      status,
    })
  }

  revalidatePath('/[locale]/admin/pedidos', 'page')
  return { success: true }
}

export async function cambiarRolUsuario(userId: string, nuevoRol: 'admin' | 'user') {
  const access = await requireAdmin()
  if ('error' in access) return { error: access.error }
  const { user } = access

  // No permitir que el admin se quite su propio rol
  if (userId === user.id) return { error: 'No puedes cambiar tu propio rol' }

  // Actualizar con service role
  const supabaseAdmin = createServiceClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { error } = await supabaseAdmin
    .from('profiles')
    .update({ role: nuevoRol })
    .eq('id', userId)

  if (error) return { error: error.message }

  revalidatePath('/admin/usuarios')
  return { success: true }
}