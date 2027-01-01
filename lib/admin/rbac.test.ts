import { describe, expect, it } from 'vitest'
import { CAPABILITIES, hasCapability, isManagedRole, isRole } from './rbac'

describe('capacidades RBAC compatibles', () => {
  it('reconoce los cuatro roles', () => {
    expect(['owner', 'admin', 'staff', 'user'].every(isRole)).toBe(true)
    expect(isRole('administrator')).toBe(false)
  })

  it('solo owner gestiona roles; owner y admin consultan usuarios', () => {
    expect(hasCapability('owner', 'users.manageRoles')).toBe(true)
    expect(hasCapability('admin', 'users.manageRoles')).toBe(false)
    expect(hasCapability('owner', 'users.view')).toBe(true)
    expect(hasCapability('admin', 'users.view')).toBe(true)
    expect(isManagedRole('owner')).toBe(false)
    expect(['admin', 'staff', 'user'].every(isManagedRole)).toBe(true)
  })

  it.each(CAPABILITIES.filter(capability => capability !== 'users.manageRoles'))('%s sigue disponible para owner y admin únicamente', capability => {
    expect(hasCapability('owner', capability)).toBe(true)
    expect(hasCapability('admin', capability)).toBe(true)
    expect(hasCapability('staff', capability)).toBe(false)
    expect(hasCapability('user', capability)).toBe(false)
    expect(hasCapability(null, capability)).toBe(false)
  })

  it.each(['staff', 'user', null])('no concede capacidades administrativas a %s', role => {
    expect(CAPABILITIES.some(capability => hasCapability(role, capability))).toBe(false)
  })
})
