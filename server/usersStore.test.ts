import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearMemoryAuthForTests,
  loginCompanyAccount,
  registerCompanyAccount,
  resolveActiveSession,
  verifySessionToken,
} from './auth.ts';
import {
  createCompanyMember,
  listCompanyUsers,
  updateCompanyMember,
} from './usersStore.ts';
import {
  clearMemoryWorkspacesForTests,
  pushWorkspaceSnapshot,
} from './neonStore.ts';

test('usersStore restricts list/create/update strictly to owner or role_admin', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();

  try {
    const reg = await registerCompanyAccount({
      email: 'owner@acme.cd',
      password: 'OwnerPassword1!',
      name: 'Owner Acme',
      companyName: 'Acme SARL',
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;
    const ownerClaims = verifySessionToken(reg.token)!;
    assert.equal(ownerClaims.role, 'owner');
    assert.equal(ownerClaims.rbacRoleId, 'role_admin');

    // Create a warehouse member (non-admin)
    const createdMember = await createCompanyMember(ownerClaims, {
      name: 'Paul Magasin',
      email: 'paul@acme.cd',
      rbacRoleId: 'role_warehouse',
      password: 'TempPassword1!',
      role: 'owner', // must be ignored & forced to 'member'
      companyId: 'comp_evil', // must be ignored & forced to caller's company
    });
    assert.equal(createdMember.ok, true);
    if (!createdMember.ok) return;
    assert.equal(createdMember.data.item.role, 'member');
    assert.equal(createdMember.data.item.companyId, ownerClaims.companyId);
    assert.equal(createdMember.data.item.rbacRoleId, 'role_warehouse');
    assert.equal(createdMember.data.item.actif, true);

    // Non-admin logs in and receives rbacRoleId in session
    const memberLogin = await loginCompanyAccount({
      email: 'paul@acme.cd',
      password: 'TempPassword1!',
    });
    assert.equal(memberLogin.ok, true);
    if (!memberLogin.ok) return;
    assert.equal(memberLogin.user.rbacRoleId, 'role_warehouse');
    const memberClaims = verifySessionToken(memberLogin.token)!;
    assert.equal(memberClaims.rbacRoleId, 'role_warehouse');

    // Non-admin is denied list, create, update (403)
    const deniedList = await listCompanyUsers(memberClaims);
    assert.equal(deniedList.ok, false);
    assert.equal(deniedList.status, 403);

    const deniedCreate = await createCompanyMember(memberClaims, {
      name: 'Intruder',
      email: 'intruder@acme.cd',
      rbacRoleId: 'role_admin',
      password: 'TempPassword1!',
    });
    assert.equal(deniedCreate.ok, false);
    assert.equal(deniedCreate.status, 403);

    const deniedUpdate = await updateCompanyMember(memberClaims, createdMember.data.item.id, {
      rbacRoleId: 'role_admin',
    });
    assert.equal(deniedUpdate.ok, false);
    assert.equal(deniedUpdate.status, 403);

    // Promote Paul to role_admin -> can now manage users, but STILL cannot modify/deactivate owner
    const promoted = await updateCompanyMember(ownerClaims, createdMember.data.item.id, {
      rbacRoleId: 'role_admin',
    });
    assert.equal(promoted.ok, true);

    // Live session re-read reflects new role IMMEDIATELY even with old token!
    const refreshedSession = await resolveActiveSession(`Bearer ${memberLogin.token}`);
    assert.ok(refreshedSession);
    assert.equal(refreshedSession?.claims.rbacRoleId, 'role_admin');

    const adminList = await listCompanyUsers(refreshedSession!.claims);
    assert.equal(adminList.ok, true);

    // Admin CANNOT modify or deactivate the owner
    const editOwnerRole = await updateCompanyMember(refreshedSession!.claims, ownerClaims.sub, {
      rbacRoleId: 'role_sales',
    });
    assert.equal(editOwnerRole.ok, false);
    assert.equal(editOwnerRole.status, 403);

    const deactivateOwner = await updateCompanyMember(refreshedSession!.claims, ownerClaims.sub, {
      actif: false,
    });
    assert.equal(deactivateOwner.ok, false);
    assert.equal(deactivateOwner.status, 403);

    const resetOwnerPw = await updateCompanyMember(refreshedSession!.claims, ownerClaims.sub, {
      password: 'HackedPassword1!',
    });
    assert.equal(resetOwnerPw.ok, false);
    assert.equal(resetOwnerPw.status, 403);

    // Admin CANNOT deactivate self
    const selfDisable = await updateCompanyMember(refreshedSession!.claims, createdMember.data.item.id, {
      actif: false,
    });
    assert.equal(selfDisable.ok, false);
    assert.equal(selfDisable.status, 400);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('usersStore validates INITIAL_ERP_ROLES, password length, duplicate emails, and cross-company isolation', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();

  try {
    const regA = await registerCompanyAccount({
      email: 'owner-a@compa.cd',
      password: 'OwnerPassword1!',
      name: 'Owner A',
      companyName: 'Comp A',
    });
    const regB = await registerCompanyAccount({
      email: 'owner-b@compb.cd',
      password: 'OwnerPassword1!',
      name: 'Owner B',
      companyName: 'Comp B',
    });
    assert.equal(regA.ok && regB.ok, true);
    if (!regA.ok || !regB.ok) return;
    const claimsA = verifySessionToken(regA.token)!;
    const claimsB = verifySessionToken(regB.token)!;

    // Invalid role rejected (400)
    const badRole = await createCompanyMember(claimsA, {
      name: 'Fake Role',
      email: 'fake@compa.cd',
      rbacRoleId: 'role_super_hacker',
      password: 'TempPassword1!',
    });
    assert.equal(badRole.ok, false);
    assert.equal(badRole.status, 400);

    // Short password rejected (400)
    const shortPw = await createCompanyMember(claimsA, {
      name: 'Short Pw',
      email: 'short@compa.cd',
      rbacRoleId: 'role_sales',
      password: 'short',
    });
    assert.equal(shortPw.ok, false);
    assert.equal(shortPw.status, 400);

    const created = await createCompanyMember(claimsA, {
      name: 'Claire Vente',
      email: 'claire@compa.cd',
      rbacRoleId: 'role_sales',
      password: 'InitialPassword1!',
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    // Duplicate email rejected (409)
    const dup = await createCompanyMember(claimsA, {
      name: 'Claire Clone',
      email: 'claire@compa.cd',
      rbacRoleId: 'role_hr',
      password: 'AnotherPassword1!',
    });
    assert.equal(dup.ok, false);
    assert.equal(dup.status, 409);

    // Cross-company update rejected (404)
    const crossUpdate = await updateCompanyMember(claimsB, created.data.item.id, {
      actif: false,
    });
    assert.equal(crossUpdate.ok, false);
    assert.equal(crossUpdate.status, 404);

    // Invalid role on update rejected (400)
    const badRoleUpdate = await updateCompanyMember(claimsA, created.data.item.id, {
      rbacRoleId: 'custom_unknown',
    });
    assert.equal(badRoleUpdate.ok, false);
    assert.equal(badRoleUpdate.status, 400);

    // Password reset updates hash immediately
    const resetRes = await updateCompanyMember(claimsA, created.data.item.id, {
      password: 'NewResetPassword2!',
    });
    assert.equal(resetRes.ok, true);

    const oldPwLogin = await loginCompanyAccount({
      email: 'claire@compa.cd',
      password: 'InitialPassword1!',
    });
    assert.equal(oldPwLogin.ok, false);
    assert.equal(oldPwLogin.status, 401);

    const newPwLogin = await loginCompanyAccount({
      email: 'claire@compa.cd',
      password: 'NewResetPassword2!',
    });
    assert.equal(newPwLogin.ok, true);
    if (!newPwLogin.ok) return;

    // Deactivation blocks login AND immediately invalidates active session token
    const deactivated = await updateCompanyMember(claimsA, created.data.item.id, {
      actif: false,
    });
    assert.equal(deactivated.ok, true);

    const liveAfterDeactivate = await resolveActiveSession(`Bearer ${newPwLogin.token}`);
    assert.equal(liveAfterDeactivate, null);

    const loginWhileInactive = await loginCompanyAccount({
      email: 'claire@compa.cd',
      password: 'NewResetPassword2!',
    });
    assert.equal(loginWhileInactive.ok, false);
    assert.equal(loginWhileInactive.status, 403);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('api/sync denies members overwriting company collections outside their role permissions', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();
  clearMemoryWorkspacesForTests();

  try {
    const reg = await registerCompanyAccount({
      email: 'boss@sync.cd',
      password: 'BossPassword1!',
      name: 'Boss',
      companyName: 'Sync Corp',
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;
    const ownerClaims = verifySessionToken(reg.token)!;

    const salesMember = await createCompanyMember(ownerClaims, {
      name: 'Sales Rep',
      email: 'sales@sync.cd',
      rbacRoleId: 'role_sales',
      password: 'SalesPassword1!',
    });
    assert.equal(salesMember.ok, true);
    if (!salesMember.ok) return;

    const salesLogin = await loginCompanyAccount({
      email: 'sales@sync.cd',
      password: 'SalesPassword1!',
    });
    assert.equal(salesLogin.ok, true);
    if (!salesLogin.ok) return;
    const salesClaims = verifySessionToken(salesLogin.token)!;

    // Non-admin cannot bootstrap an empty workspace
    const memberBootstrap = await pushWorkspaceSnapshot(salesClaims, {
      baseVersion: 0,
      snapshot: { products: [{ id: '1' }] },
    });
    assert.equal(memberBootstrap.ok, false);
    assert.equal(memberBootstrap.status, 403);

    // Owner initializes workspace
    const ownerSeed = await pushWorkspaceSnapshot(ownerClaims, {
      baseVersion: 0,
      snapshot: {
        products: [{ id: 'p1', name: 'Chaise' }],
        orders: [{ id: 'o1', total: 100 }],
        payroll: [{ id: 'pay1', net: 500 }],
        accountingEntries: [{ id: 'acc1', amount: 1000 }],
      },
    });
    assert.equal(ownerSeed.ok, true);

    // Sales member tries to overwrite products -> 403
    const badProducts = await pushWorkspaceSnapshot(salesClaims, {
      baseVersion: 1,
      snapshot: {
        products: [{ id: 'p1', name: 'HACKED' }],
        orders: [{ id: 'o1', total: 100 }],
        payroll: [{ id: 'pay1', net: 500 }],
        accountingEntries: [{ id: 'acc1', amount: 1000 }],
      },
    });
    assert.equal(badProducts.ok, false);
    assert.equal(badProducts.status, 403);

    // Sales member tries to overwrite payroll -> 403
    const badPayroll = await pushWorkspaceSnapshot(salesClaims, {
      baseVersion: 1,
      snapshot: {
        products: [{ id: 'p1', name: 'Chaise' }],
        orders: [{ id: 'o1', total: 100 }],
        payroll: [{ id: 'pay1', net: 999999 }],
        accountingEntries: [{ id: 'acc1', amount: 1000 }],
      },
    });
    assert.equal(badPayroll.ok, false);
    assert.equal(badPayroll.status, 403);

    // Sales member tries to overwrite accountingEntries -> 403
    const badAccounting = await pushWorkspaceSnapshot(salesClaims, {
      baseVersion: 1,
      snapshot: {
        products: [{ id: 'p1', name: 'Chaise' }],
        orders: [{ id: 'o1', total: 100 }],
        payroll: [{ id: 'pay1', net: 500 }],
        accountingEntries: [{ id: 'acc1', amount: 0 }],
      },
    });
    assert.equal(badAccounting.ok, false);
    assert.equal(badAccounting.status, 403);

    // Sales member updating ONLY orders succeeds (200)
    const allowedOrders = await pushWorkspaceSnapshot(salesClaims, {
      baseVersion: 1,
      snapshot: {
        products: [{ id: 'p1', name: 'Chaise' }],
        orders: [{ id: 'o1', total: 100 }, { id: 'o2', total: 250 }],
        payroll: [{ id: 'pay1', net: 500 }],
        accountingEntries: [{ id: 'acc1', amount: 1000 }],
      },
    });
    assert.equal(allowedOrders.ok, true);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});
