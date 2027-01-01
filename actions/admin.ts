'use server'

import { requireAdmin } from '@/lib/supabase/requireAdmin'
import { createAdminClient } from '@/lib/supabase/admin'
import { revalidatePath } from 'next/cache'
import { validateProduct } from '@/lib/admin/validateProduct'
import { canChangeOrderStatus } from '@/lib/admin/orderStatus'
import { recordAdminChange } from '@/lib/admin/recordChange'
import { isManagedRole, type ManagedRole } from '@/lib/admin/rbac'

function productWriteError(code?: string) {
  if (code === '42501') return 'No tienes permiso para modificar productos.'
  if (code === '55P03' || code === '40P01' || code === '40001') return 'El producto está siendo modificado. Inténtalo de nuevo.'
  if (code === 'PGRST202') return 'La escritura auditada aún no está disponible en la base de datos.'
  return 'No se pudo guardar el producto ni registrar la operación. Comprueba los datos e inténtalo de nuevo.'
}

async function validateProductForSave(supabase: ReturnType<typeof createAdminClient>, formData: FormData, id?: string) {
  let original
  if (id) {
    const { data, error } = await supabase.from('products')
      .select('name, slug, sku, price, compare_price, stock, min_players, max_players, min_age, duration_min, category_id, images, updated_at')
      .eq('id', id).maybeSingle()
    if (error) return { error: 'No se pudo consultar el producto original.' }
    if (!data) return { error: 'El producto ya no existe.' }
    const expected = formData.get('expected_updated_at')
    if (expected && String(expected) !== String(data.updated_at)) {
      return { error: 'El producto cambió mientras lo editabas. Recarga la página.' }
    }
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
  return { values, original }
}

// ── Crear producto ──────────────────────────────────────────
export async function crearProducto(formData: FormData) {
  const access = await requireAdmin('products.manage')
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

  const { data: saved, error } = await access.supabase.rpc('write_product_with_admin_log', {
    p_product_id: null, p_data: data, p_expected_updated_at: null,
  })
  if (error || !saved?.id) return { error: productWriteError(error?.code) }

  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true }
}

// ── Editar producto ─────────────────────────────────────────
export async function editarProducto(id: string, formData: FormData) {
  const access = await requireAdmin('products.manage')
  if ('error' in access) return { error: access.error }
  const supabase = createAdminClient()

  const validation = await validateProductForSave(supabase, formData, id)
  if ('error' in validation) return validation
  const { values, original } = validation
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

  const { data: saved, error } = await access.supabase.rpc('write_product_with_admin_log', {
    p_product_id: id, p_data: data, p_expected_updated_at: original?.updated_at ?? null,
  })
  if (error) return { error: productWriteError(error.code) }
  if (saved?.status === 'conflict') return { error: 'El producto cambió mientras lo editabas. Recarga la página.' }
  if (saved?.status === 'not_found') return { error: 'El producto ya no existe.' }
  if (!saved?.id) return { error: 'No se pudo confirmar el guardado del producto.' }
  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true, stock: saved.stock as number }
}

// ── Toggle activo/inactivo ──────────────────────────────────
export async function toggleActivo(id: string, active: boolean) {
  const access = await requireAdmin('products.manage')
  if ('error' in access) return { error: access.error }
  const { data: saved, error } = await access.supabase.rpc('toggle_product_with_admin_log', {
    p_product_id: id, p_field: 'active', p_value: active,
  })
  if (error) return { error: productWriteError(error.code) }
  if (saved?.status === 'not_found') return { error: 'El producto ya no existe.' }
  if (saved?.value !== active) return { error: 'No se pudo confirmar la visibilidad del producto.' }
  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true, active: saved.value as boolean }
}

// ── Toggle destacado ────────────────────────────────────────
export async function toggleDestacado(id: string, featured: boolean) {
  const access = await requireAdmin('products.manage')
  if ('error' in access) return { error: access.error }
  const { data: saved, error } = await access.supabase.rpc('toggle_product_with_admin_log', {
    p_product_id: id, p_field: 'featured', p_value: featured,
  })
  if (error) return { error: productWriteError(error.code) }
  if (saved?.status === 'not_found') return { error: 'El producto ya no existe.' }
  if (saved?.value !== featured) return { error: 'No se pudo confirmar el destacado del producto.' }
  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true, featured: saved.value as boolean }
}

// ── Borrar producto (solo si no tiene pedidos) ──────────────
export async function borrarProducto(id: string) {
  const access = await requireAdmin('products.manage')
  if ('error' in access) return { error: access.error }

  // La RPC usa el JWT de la sesión, no la clave de servicio ni un actor enviado
  // por el navegador. La función vuelve a verificar el rol en la base de datos.
  const { data: result, error } = await access.supabase.rpc('delete_product_with_admin_log', {
    p_product_id: id,
  })
  if (error) {
    console.error('Error en borrado auditado de producto:', { code: error.code, message: error.message, details: error.details })
    if (error.code === '42501') return { error: 'No tienes permiso para borrar este producto.' }
    if (error.code === '55P03' || error.code === '40P01' || error.code === '40001') {
      return { error: 'El producto está siendo modificado. Inténtalo de nuevo.' }
    }
    if (error.code === '23503') return { error: 'Este producto tiene referencias existentes. Desactívalo en lugar de borrarlo.' }
    if (error.code === 'PGRST202') return { error: 'El borrado auditado aún no está disponible en la base de datos.' }
    return { error: `No se pudo borrar el producto ni registrar la eliminación (código ${error.code || 'desconocido'}).` }
  }
  if (result === 'has_orders') return { error: 'Este producto tiene pedidos históricos. Desactívalo en lugar de borrarlo.' }
  if (result === 'referenced') return { error: 'Este producto tiene referencias existentes. Desactívalo en lugar de borrarlo.' }
  if (result === 'not_found') return { error: 'El producto ya no existe.' }
  if (result !== 'deleted') return { error: 'No se pudo confirmar la eliminación del producto.' }

  revalidatePath('/[locale]/admin/productos', 'page')
  return { success: true }
}

// ── Actualizar estado de pedido ─────────────────────────────
export async function actualizarEstadoPedido(id: string, status: string) {
  const access = await requireAdmin('orders.manage')
  if ('error' in access) return { error: access.error }
  const supabase = createAdminClient()

  const { data: order, error: readError } = await supabase.from('orders')
    .select('id, status, shipping_email').eq('id', id).maybeSingle()
  if (readError) return { error: 'No se pudo consultar el pedido.' }
  if (!order) return { error: 'El pedido ya no existe.' }
  if (!canChangeOrderStatus(order.status, status)) {
    return { error: 'El cambio de estado no está permitido desde el estado actual.' }
  }

  const now = new Date().toISOString()
  const updateData: Record<string, unknown> = { status, updated_at: now }
  if (status === 'delivered') updateData.delivered_at = now

  const { data: saved, error } = await supabase.from('orders')
    .update(updateData).eq('id', id).eq('status', order.status)
    .select('status').maybeSingle()
  if (error) return { error: 'No se pudo actualizar el estado del pedido.' }
  if (!saved) return { error: 'El pedido cambió mientras lo editabas. Recarga la página.' }

  revalidatePath('/[locale]/admin/pedidos', 'page')
  revalidatePath('/[locale]/admin/pedidos/[id]', 'page')

  let warning: string | undefined
  const recorded = await recordAdminChange(supabase, {
    actorId: access.user.id, entityType: 'order', entityId: id, field: 'status',
    oldValue: order.status, newValue: saved.status,
  })
  if (!recorded) warning = 'Estado actualizado, pero el cambio no quedó registrado en auditoría.'
  if (order.shipping_email) {
    try {
      const { sendEstadoPedido } = await import('@/lib/email/estado-pedido')
      await sendEstadoPedido({
        to: order.shipping_email,
        orderNumber: order.id.slice(0, 8).toUpperCase(),
        status,
      })
    } catch {
      warning = [warning, 'No se pudo enviar el correo; revisa el envío.'].filter(Boolean).join(' ')
    }
  }
  return { success: true, status: saved.status as string, warning }
}

export async function cambiarRolUsuario(userId: string, nuevoRol: ManagedRole, rolActual: ManagedRole) {
  const access = await requireAdmin('users.manageRoles')
  if ('error' in access) return { error: access.error }
  if (!isManagedRole(nuevoRol) || !isManagedRole(rolActual)) {
    return { error: 'El rol solicitado no es válido.' }
  }
  const { data: result, error } = await access.supabase.rpc('change_user_role_with_admin_log', {
    p_user_id: userId, p_expected_role: rolActual, p_new_role: nuevoRol,
  })
  if (error) {
    if (error.code === '42501') return { error: 'No tienes permiso para cambiar este rol.' }
    if (error.code === '55P03' || error.code === '40P01' || error.code === '40001') {
      return { error: 'Otro cambio de rol está en curso. Inténtalo de nuevo.' }
    }
    if (error.code === 'PGRST202') return { error: 'El cambio auditado de roles aún no está disponible en la base de datos.' }
    console.error('Error en cambio auditado de rol:', { code: error.code, message: error.message })
    return { error: 'No se pudo cambiar el rol ni registrar la operación.' }
  }
  if (result === 'self_demote') return { error: 'No puedes quitarte tu propio rol de administrador.' }
  if (result === 'last_admin') return { error: 'No se puede quitar el rol al último administrador activo.' }
  if (result === 'conflict') return { error: 'El rol de este usuario cambió. Actualiza el listado e inténtalo de nuevo.' }
  if (result === 'not_found') return { error: 'El usuario ya no existe.' }
  if (result === 'protected_owner') return { error: 'El rol de propietario solo puede modificarse mediante el procedimiento excepcional en Supabase.' }
  if (result === 'unchanged') return { success: true, role: nuevoRol }
  if (result !== 'updated') return { error: 'No se pudo confirmar el cambio de rol.' }

  revalidatePath('/[locale]/admin/usuarios', 'page')
  return { success: true, role: nuevoRol }
}
