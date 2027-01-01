import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { hasCapability, type Capability } from '@/lib/admin/rbac'

export async function requireCapability(capability: Capability) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'No autenticado' } as const

  // La identidad procede de la sesión; el rol se consulta sin depender de RLS de profiles.
  const { data: profile, error: profileError } = await createAdminClient()
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profileError || !hasCapability(profile?.role, capability)) return { error: 'No autorizado' } as const
  return { supabase, user }
}

// Compatibilidad con las acciones existentes; todas requieren una capacidad administrativa.
export async function requireAdmin(capability: Capability = 'dashboard.view') {
  return requireCapability(capability)
}
