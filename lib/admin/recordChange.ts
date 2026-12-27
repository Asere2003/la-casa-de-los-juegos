import type { SupabaseClient } from '@supabase/supabase-js'

type AdminChange = {
  actorId: string
  entityType: 'order' | 'product'
  entityId: string
  field: 'status' | 'stock'
  oldValue: string | null
  newValue: string
}

export async function recordAdminChange(db: SupabaseClient, change: AdminChange): Promise<boolean> {
  const { error } = await db.from('admin_change_log').insert({
    actor_id: change.actorId,
    entity_type: change.entityType,
    entity_id: change.entityId,
    field: change.field,
    old_value: change.oldValue,
    new_value: change.newValue,
  })
  if (error) {
    console.warn('Admin change was saved but audit entry failed:', error.message)
    return false
  }
  return true
}
