import { describe, expect, it } from 'vitest'
import { memberRow, roleRow } from '@/test/settings-fixtures'
import {
  assignableRoles,
  canManage,
  emptyRole,
  inviteSchema,
  newRoleSchema,
  normalisePermissions,
  permissionRows,
  roleKeyFrom,
  roleSchema,
  toCreateRoleBody,
  toInviteBody,
  toPatchRoleBody,
  togglePermission,
} from './settings-team'
import { PERMISSIONS } from './types'

describe('permissions', () => {
  it('has every API permission once, in pairs per area', () => {
    expect(new Set(PERMISSIONS).size).toBe(PERMISSIONS.length)
    expect(PERMISSIONS).toHaveLength(32)
    const rows = permissionRows()
    expect(rows).toHaveLength(16)
    expect(rows.every((r) => r.read && r.write)).toBe(true)
    expect(rows[0]).toMatchObject({ area: 'store', read: 'store:read', write: 'store:write' })
  })

  it('toggles on and off, keeping the API order and dropping unknown words', () => {
    expect(togglePermission(['orders:read'], 'products:read', true)).toEqual([
      'products:read',
      'orders:read',
    ])
    expect(togglePermission(['orders:read', 'products:read'], 'orders:read', false)).toEqual([
      'products:read',
    ])
    expect(togglePermission(['orders:read'], 'orders:read', true)).toEqual(['orders:read'])
    expect(normalisePermissions(['orders:read', 'nope:read', 'orders:read'])).toEqual([
      'orders:read',
    ])
  })
})

describe('role form', () => {
  const ok = { name: 'Shop helper', key: 'shop-helper', permissions: ['orders:read'] }

  it('needs a name and at least one permission, and a clean key only when creating', () => {
    expect(newRoleSchema.safeParse(ok).success).toBe(true)
    expect(newRoleSchema.safeParse(emptyRole).success).toBe(false)
    expect(newRoleSchema.safeParse({ ...ok, permissions: [] }).error?.issues[0]?.path).toEqual([
      'permissions',
    ])
    for (const bad of ['', 'A', 'Shop', '1abc', 'a b', 'x'.repeat(41)])
      expect(newRoleSchema.safeParse({ ...ok, key: bad }).success, bad).toBe(false)
    // An existing role's key is not checked: it cannot change.
    expect(roleSchema.safeParse({ ...ok, key: 'Owner!' }).success).toBe(true)
  })

  it('suggests a key from the name', () => {
    expect(roleKeyFrom('Shop Helper')).toBe('shop-helper')
    expect(roleKeyFrom('  2nd shift! ')).toBe('nd-shift')
    expect(roleKeyFrom('x'.repeat(60))).toHaveLength(40)
  })

  it('builds the create body with a key and the patch body without one', () => {
    expect(
      toCreateRoleBody({
        ...ok,
        name: ' Shop helper ',
        permissions: ['orders:read', 'orders:read'],
      }),
    ).toEqual({ key: 'shop-helper', name: 'Shop helper', permissions: ['orders:read'] })
    expect(toPatchRoleBody(ok)).toEqual({ name: 'Shop helper', permissions: ['orders:read'] })
  })
})

describe('staff', () => {
  it('needs an email and a role to invite, and leaves an empty name out', () => {
    expect(
      inviteSchema.safeParse({ email: 'a@b.example', name: '', roleKey: 'staff' }).success,
    ).toBe(true)
    expect(inviteSchema.safeParse({ email: '', name: '', roleKey: 'staff' }).success).toBe(false)
    expect(inviteSchema.safeParse({ email: 'nope', name: '', roleKey: 'staff' }).success).toBe(
      false,
    )
    expect(inviteSchema.safeParse({ email: 'a@b.example', name: '', roleKey: '' }).success).toBe(
      false,
    )
    expect(toInviteBody({ email: ' a@b.example ', name: ' ', roleKey: 'staff' })).toEqual({
      email: 'a@b.example',
      roleKey: 'staff',
    })
    expect(toInviteBody({ email: 'a@b.example', name: 'Ann', roleKey: 'staff' })).toEqual({
      email: 'a@b.example',
      name: 'Ann',
      roleKey: 'staff',
    })
  })

  it('never offers the owner role, nor changes to the owner or yourself', () => {
    expect(assignableRoles([roleRow({ key: 'owner' }), roleRow()]).map((r) => r.key)).toEqual([
      'shop-helper',
    ])
    expect(canManage(memberRow(), 'me')).toBe(true)
    expect(canManage(memberRow({ role: { key: 'owner', name: 'Owner' } }), 'me')).toBe(false)
    expect(canManage(memberRow({ staffUserId: 'me' }), 'me')).toBe(false)
  })
})
