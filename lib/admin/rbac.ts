export const ROLES = ['owner', 'admin', 'staff', 'user'] as const
export type Role = (typeof ROLES)[number]
export type ManagedRole = Exclude<Role, 'owner'>

export const CAPABILITIES = [
  'dashboard.view',
  'products.manage',
  'orders.manage',
  'users.view',
  'users.manageRoles',
  'analytics.view',
  'gallery.manage',
  'activity.view',
] as const
export type Capability = (typeof CAPABILITIES)[number]

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}

export function isManagedRole(value: unknown): value is ManagedRole {
  return value === 'admin' || value === 'staff' || value === 'user'
}

export function hasCapability(role: unknown, capability: Capability): boolean {
  if (!isRole(role)) return false
  // La gestión de roles es exclusiva del propietario; el resto de permisos
  // operativos actuales siguen disponibles para owner y admin.
  if (capability === 'users.manageRoles') return role === 'owner'
  return (role === 'owner' || role === 'admin') &&
    (CAPABILITIES as readonly string[]).includes(capability)
}
