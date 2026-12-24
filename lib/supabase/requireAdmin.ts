import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'No autenticado' } as const

  // La identidad procede de la sesión; el rol se consulta sin depender de RLS de profiles.
  const { data: profile, error: profileError } = await createAdminClient()
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (profileError || profile?.role !== 'admin') return { error: 'No autorizado' } as const
  return { supabase, user }
}
