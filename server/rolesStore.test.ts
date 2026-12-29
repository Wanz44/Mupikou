import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearMemoryAuthForTests,
  listMemoryUsersByCompany,
  loginCompanyAccount,
  registerCompanyAccount,
  resolveActiveSession,
  verifySessionToken,
} from './auth.ts';
import {
  checkUserHasPermission,
  clearMemoryRolesForTests,
  createCompanyRole,
  deleteCompanyRole,
  listCompanyRoles,
  resolvePermissionsForUser,
  updateCompanyRole,
} from './rolesStore.ts';
import {
  createCompanyMember,
  updateCompanyMember,
} from './usersStore.ts';
import { checkStockPermission } from './stockStore.ts';
import {
  checkMemberSnapshotWritePermissions,
  clearMemoryWorkspacesForTests,
  pushWorkspaceSnapshot,
} from './neonStore.ts';
import { ALL_PERMISSION_IDS } from '../src/utils/rbac.ts';

test('rolesStore restricts management to owner/role_admin and protects role_admin and system presets', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();
  clearMemoryRolesForTests();

  try {
    const reg = await registerCompanyAccount({
      email: 'owner@roles.cd',
      password: 'OwnerPassword1!',
      name: 'Owner Roles',
      companyName: 'Roles Corp',
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;
    const ownerClaims = verifySessionToken(reg.token)!;

    // Member cannot list, create, update, or delete roles
    const createdMember = await createCompanyMember(ownerClaims, {
      name: 'Magasinier',
      email: 'mag@roles.cd',
      rbacRoleId: 'role_warehouse',
      password: 'TempPassword1!',
    });
    assert.equal(createdMember.ok, true);
    if (!createdMember.ok) return;

    const memberLogin = await loginCompanyAccount({
      email: 'mag@roles.cd',
      password: 'TempPassword1!',
    });
    assert.equal(memberLogin.ok, true);
    if (!memberLogin.ok) return;
    const memberClaims = verifySessionToken(memberLogin.token)!;

    assert.equal((await listCompanyRoles(memberClaims)).status, 403);
    assert.equal(
      (await createCompanyRole(memberClaims, { name: 'Hacker', permissionIds: [] })).status,
      403
    );
    assert.equal(
      (await updateCompanyRole(memberClaims, 'role_warehouse', { permissionIds: [] })).status,
      403
    );
    assert.equal((await deleteCompanyRole(memberClaims, 'role_warehouse')).status, 403);

    // role_admin cannot be modified or deleted
    const editAdmin = await updateCompanyRole(ownerClaims, 'role_admin', {
      permissionIds: ['dashboard:read'],
    });
    assert.equal(editAdmin.ok, false);
    assert.equal(editAdmin.status, 403);

    const deleteAdmin = await deleteCompanyRole(ownerClaims, 'role_admin');
    assert.equal(deleteAdmin.ok, false);
    assert.equal(deleteAdmin.status, 403);

    // System presets cannot be deleted
    const deletePreset = await deleteCompanyRole(ownerClaims, 'role_warehouse');
    assert.equal(deletePreset.ok, false);
    assert.equal(deletePreset.status, 403);

    // Invalid permission IDs outside ALL_PERMISSION_IDS are rejected
    const badPermCreate = await createCompanyRole(ownerClaims, {
      name: 'Bad Role',
      permissionIds: ['products:read', 'admin:god_mode'],
    });
    assert.equal(badPermCreate.ok, false);
    assert.equal(badPermCreate.status, 400);

    const badPermUpdate = await updateCompanyRole(ownerClaims, 'role_warehouse', {
      permissionIds: ['not:valid'],
    });
    assert.equal(badPermUpdate.ok, false);
    assert.equal(badPermUpdate.status, 400);

    // Owner holds all 45 permissions
    const ownerPerms = await resolvePermissionsForUser(ownerClaims);
    assert.equal(ownerPerms.length, ALL_PERMISSION_IDS.length);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('rolesStore blocks privilege escalation when caller lacks a permission', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();
  clearMemoryRolesForTests();

  try {
    // Simulated caller with role_admin label but restricted permissions list
    const limitedCaller = {
      sub: 'usr_limited',
      email: 'limited@roles.cd',
      name: 'Limited Admin',
      companyId: 'comp_esc',
      companyName: 'Esc Corp',
      workspaceId: 'ws_esc',
      role: 'member' as const,
      rbacRoleId: 'role_admin',
      permissions: ['dashboard:read', 'products:read'],
      exp: Date.now() + 60_000,
    };

    const escalatedCreate = await createCompanyRole(limitedCaller, {
      name: 'Escalated',
      permissionIds: ['dashboard:read', 'accounting:update'],
    });
    assert.equal(escalatedCreate.ok, false);
    assert.equal(escalatedCreate.status, 403);

    const escalatedUpdate = await updateCompanyRole(limitedCaller, 'role_sales', {
      permissionIds: ['products:read', 'hr:update'],
    });
    assert.equal(escalatedUpdate.ok, false);
    assert.equal(escalatedUpdate.status, 403);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('custom roles work with api/users, enforce revocation immediately, and isolate companies', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();
  clearMemoryRolesForTests();
  clearMemoryWorkspacesForTests();

  try {
    const regA = await registerCompanyAccount({
      email: 'owner@compa.cd',
      password: 'OwnerPassword1!',
      name: 'Owner A',
      companyName: 'Comp A',
    });
    const regB = await registerCompanyAccount({
      email: 'owner@compb.cd',
      password: 'OwnerPassword1!',
      name: 'Owner B',
      companyName: 'Comp B',
    });
    assert.equal(regA.ok && regB.ok, true);
    if (!regA.ok || !regB.ok) return;

    const ownerA = verifySessionToken(regA.token)!;
    const ownerB = verifySessionToken(regB.token)!;

    // Company A creates a custom role with products:read + products:update + products:adjust_stock
    const customRes = await createCompanyRole(ownerA, {
      name: 'Auditeur Stock',
      description: 'Peut lire et ajuster le stock',
      permissionIds: ['dashboard:read', 'products:read', 'products:update', 'products:adjust_stock'],
    });
    assert.equal(customRes.ok, true);
    if (!customRes.ok) return;
    const customRoleId = customRes.data.item.id;

    // Company B CANNOT see, update, delete, or assign Company A's custom role
    const listB = await listCompanyRoles(ownerB);
    assert.equal(listB.ok, true);
    if (listB.ok) {
      assert.equal(listB.data.items.some((r) => r.id === customRoleId), false);
    }
    assert.equal(
      (await updateCompanyRole(ownerB, customRoleId, { permissionIds: [] })).status,
      404
    );
    assert.equal((await deleteCompanyRole(ownerB, customRoleId)).status, 404);
    const crossAssign = await createCompanyMember(ownerB, {
      name: 'Cross User',
      email: 'cross@compb.cd',
      rbacRoleId: customRoleId,
      password: 'TempPassword1!',
    });
    assert.equal(crossAssign.ok, false);
    assert.equal(crossAssign.status, 400);

    // Company A assigns custom role to a new member via usersStore
    const memberRes = await createCompanyMember(ownerA, {
      name: 'Claire Auditeur',
      email: 'claire@compa.cd',
      rbacRoleId: customRoleId,
      password: 'ClairePassword1!',
    });
    assert.equal(memberRes.ok, true);
    if (!memberRes.ok) return;
    assert.equal(memberRes.data.item.rbacRoleId, customRoleId);

    const claireLogin = await loginCompanyAccount({
      email: 'claire@compa.cd',
      password: 'ClairePassword1!',
    });
    assert.equal(claireLogin.ok, true);
    if (!claireLogin.ok) return;
    assert.equal(claireLogin.user.rbacRoleId, customRoleId);
    assert.deepEqual(
      [...(claireLogin.user.permissions || [])].sort(),
      ['dashboard:read', 'products:adjust_stock', 'products:read', 'products:update']
    );

    // Initially allowed to update & adjust stock
    const liveBefore = await resolveActiveSession(`Bearer ${claireLogin.token}`);
    assert.ok(liveBefore);
    assert.equal(await checkStockPermission(null, liveBefore!.claims, 'update'), true);
    assert.equal(await checkStockPermission(null, liveBefore!.claims, 'adjust_stock'), true);
    assert.equal(await checkUserHasPermission(liveBefore!.claims, 'sales:read'), false);

    // Owner A initializes workspace snapshot
    const seed = await pushWorkspaceSnapshot(ownerA, {
      baseVersion: 0,
      snapshot: { products: [{ id: 'p1', name: 'Tissu' }], orders: [{ id: 'o1' }] },
    });
    assert.equal(seed.ok, true);

    // Claire can update products in snapshot before revocation
    assert.equal(
      (
        await checkMemberSnapshotWritePermissions(
          liveBefore!.claims,
          { products: [{ id: 'p1', name: 'Tissu' }], orders: [{ id: 'o1' }] },
          { products: [{ id: 'p1', name: 'Tissu v2' }], orders: [{ id: 'o1' }] }
        )
      ).ok,
      true
    );

    // REVOKE products:update & products:adjust_stock (keep only products:read)
    const revoked = await updateCompanyRole(ownerA, customRoleId, {
      permissionIds: ['dashboard:read', 'products:read'],
    });
    assert.equal(revoked.ok, true);

    // Even with Claire's EXISTING token, live session immediately denies revoked permissions!
    const liveAfterRevoke = await resolveActiveSession(`Bearer ${claireLogin.token}`);
    assert.ok(liveAfterRevoke);
    assert.deepEqual([...(liveAfterRevoke!.claims.permissions || [])].sort(), [
      'dashboard:read',
      'products:read',
    ]);
    assert.equal(await checkStockPermission(null, liveAfterRevoke!.claims, 'read'), true);
    assert.equal(await checkStockPermission(null, liveAfterRevoke!.claims, 'update'), false);
    assert.equal(await checkStockPermission(null, liveAfterRevoke!.claims, 'adjust_stock'), false);
    assert.equal(await checkUserHasPermission(liveAfterRevoke!.claims, 'products:update'), false);

    const syncAfterRevoke = await checkMemberSnapshotWritePermissions(
      liveAfterRevoke!.claims,
      { products: [{ id: 'p1', name: 'Tissu' }], orders: [{ id: 'o1' }] },
      { products: [{ id: 'p1', name: 'Tissu HACK' }], orders: [{ id: 'o1' }] }
    );
    assert.equal(syncAfterRevoke.ok, false);
    assert.equal(syncAfterRevoke.status, 403);

    // Deleting custom role while assigned to Claire is blocked with 409
    const countUsers = async (cid: string, rid: string) =>
      listMemoryUsersByCompany(cid).filter((u) => u.rbacRoleId === rid).length;
    const blockedDelete = await deleteCompanyRole(ownerA, customRoleId, countUsers);
    assert.equal(blockedDelete.ok, false);
    assert.equal(blockedDelete.status, 409);

    // Reassign Claire to role_sales, then delete succeeds
    const reassigned = await updateCompanyMember(ownerA, memberRes.data.item.id, {
      rbacRoleId: 'role_sales',
    });
    assert.equal(reassigned.ok, true);

    const deleted = await deleteCompanyRole(ownerA, customRoleId, countUsers);
    assert.equal(deleted.ok, true);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('a role saved with zero permissions grants ZERO access (no fallback to default permissions)', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();
  clearMemoryRolesForTests();
  clearMemoryWorkspacesForTests();

  try {
    const reg = await registerCompanyAccount({
      email: 'owner@zero.cd',
      password: 'OwnerPassword1!',
      name: 'Owner Zero',
      companyName: 'Zero Corp',
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;
    const owner = verifySessionToken(reg.token)!;

    // Assign system preset role_warehouse (normally has products:read, adjust_stock, etc.)
    const member = await createCompanyMember(owner, {
      name: 'No Access User',
      email: 'noaccess@zero.cd',
      rbacRoleId: 'role_warehouse',
      password: 'TempPassword1!',
    });
    assert.equal(member.ok, true);
    if (!member.ok) return;

    const loginRes = await loginCompanyAccount({
      email: 'noaccess@zero.cd',
      password: 'TempPassword1!',
    });
    assert.equal(loginRes.ok, true);
    if (!loginRes.ok) return;
    assert.equal((loginRes.user.permissions || []).length > 0, true);

    // Save role_warehouse with ZERO permissions
    const cleared = await updateCompanyRole(owner, 'role_warehouse', { permissionIds: [] });
    assert.equal(cleared.ok, true);
    if (cleared.ok) {
      assert.deepEqual(cleared.data.item.permissionIds, []);
      assert.equal(cleared.data.item.savedInDb, true);
    }

    // Live session & helper MUST return [] (NO fallback to INITIAL_ERP_ROLES!)
    const liveZero = await resolveActiveSession(`Bearer ${loginRes.token}`);
    assert.ok(liveZero);
    assert.deepEqual(liveZero!.user.permissions, []);
    assert.deepEqual(liveZero!.claims.permissions, []);

    const directPerms = await resolvePermissionsForUser({
      companyId: owner.companyId,
      role: 'member',
      rbacRoleId: 'role_warehouse',
    });
    assert.deepEqual(directPerms, []);

    // Every permission check returns false
    assert.equal(await checkStockPermission(null, liveZero!.claims, 'read'), false);
    assert.equal(await checkStockPermission(null, liveZero!.claims, 'create'), false);
    assert.equal(await checkStockPermission(null, liveZero!.claims, 'update'), false);
    assert.equal(await checkStockPermission(null, liveZero!.claims, 'adjust_stock'), false);
    assert.equal(await checkUserHasPermission(liveZero!.claims, 'dashboard:read'), false);
    assert.equal(await checkUserHasPermission(liveZero!.claims, 'sales:read'), false);

    // Sync write denied (403)
    const syncRes = await checkMemberSnapshotWritePermissions(
      liveZero!.claims,
      { products: [{ id: 'p1' }] },
      { products: [{ id: 'p1' }, { id: 'p2' }] }
    );
    assert.equal(syncRes.ok, false);
    assert.equal(syncRes.status, 403);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});
