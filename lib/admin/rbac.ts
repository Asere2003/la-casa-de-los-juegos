export const ROLES = ['owner', 'admin', 'staff', 'user'] as const
export type Role = (typeof ROLES)[number]

export const CAPABILITIES = [
  'dashboard.view',
  'products.manage',
  'orders.manage',
  'users.manageRoles',
  'analytics.view',
  'gallery.manage',
  'activity.view',
] as const
export type Capability = (typeof CAPABILITIES)[number]

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}

export function hasCapability(role: unknown, capability: Capability): boolean {
  if (!isRole(role)) return false
  // La fase compatible mantiene exactamente los permisos actuales de admin.
  // Staff no recibe capacidades administrativas hasta una fase posterior.
  return (role === 'owner' || role === 'admin') &&
    (CAPABILITIES as readonly string[]).includes(capability)
}
