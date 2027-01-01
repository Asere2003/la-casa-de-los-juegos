import { describe, expect, it } from 'vitest'
import { CAPABILITIES, hasCapability, isRole } from './rbac'

describe('capacidades RBAC compatibles', () => {
  it('reconoce los cuatro roles', () => {
    expect(['owner', 'admin', 'staff', 'user'].every(isRole)).toBe(true)
    expect(isRole('administrator')).toBe(false)
  })

  it.each(CAPABILITIES)('%s sigue disponible para owner y admin únicamente', capability => {
    expect(hasCapability('owner', capability)).toBe(true)
    expect(hasCapability('admin', capability)).toBe(true)
    expect(hasCapability('staff', capability)).toBe(false)
    expect(hasCapability('user', capability)).toBe(false)
    expect(hasCapability(null, capability)).toBe(false)
  })
})
