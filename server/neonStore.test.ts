import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearMemoryAuthForTests,
  extractBearerToken,
  hashPassword,
  loginCompanyAccount,
  registerCompanyAccount,
  updateAccountPassword,
  verifyPassword,
  verifySessionToken,
} from './auth.ts';
import {
  clearMemoryWorkspacesForTests,
  getHealthStatus,
  pullWorkspaceSnapshot,
  pushWorkspaceSnapshot,
  sanitizeWorkspaceId,
  validateSyncInput,
} from './neonStore.ts';

test('sanitizeWorkspaceId enforces safe identifier format', () => {
  assert.equal(sanitizeWorkspaceId('ws_comp_123'), 'ws_comp_123');
  assert.equal(sanitizeWorkspaceId('bad id with spaces!'), '');
  assert.equal(sanitizeWorkspaceId(undefined), '');
});

test('validateSyncInput rejects invalid bodies and accepts valid snapshot payloads', () => {
  assert.equal(validateSyncInput(null).ok, false);
  assert.equal(validateSyncInput({ snapshot: { products: 'not-an-array' } }).ok, false);

  const valid = validateSyncInput({
    workspaceId: 'ws_wanz1',
    baseVersion: 3,
    snapshot: { products: [{ id: '1', stock: 12 }], payroll: [{ id: 'P1' }] },
    pendingOperations: [
      { id: 'op-1', entity: 'products', action: 'adjust_stock', summary: '1 (+5)', timestamp: '2026-12-15T12:00:00Z' },
    ],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.workspaceId, 'ws_wanz1');
    assert.equal(valid.data.baseVersion, 3);
    assert.equal(valid.data.pendingOperations?.length, 1);
  }
});

test('password hashing and Bearer session token verification work securely', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();

  try {
    const hash = hashPassword('MupikouSecret123!');
    assert.equal(verifyPassword('MupikouSecret123!', hash), true);
    assert.equal(verifyPassword('WrongPassword!', hash), false);

    const reg = await registerCompanyAccount({
      email: 'ceo@wanzcorp.cd',
      password: 'MupikouSecret123!',
      name: 'Wanz CEO',
      companyName: 'Wanzcorporation',
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;

    assert.equal(extractBearerToken(`Bearer ${reg.token}`), reg.token);
    const claims = verifySessionToken(reg.token);
    assert.ok(claims);
    assert.equal(claims?.companyName, 'Wanzcorporation');

    const badLogin = await loginCompanyAccount({ email: 'ceo@wanzcorp.cd', password: 'WrongPassword!' });
    assert.equal(badLogin.ok, false);
    assert.equal(badLogin.status, 401);

    const goodLogin = await loginCompanyAccount({ email: 'ceo@wanzcorp.cd', password: 'MupikouSecret123!' });
    assert.equal(goodLogin.ok, true);

    if (claims) {
      const pwUpdate = await updateAccountPassword(claims, {
        currentPassword: 'MupikouSecret123!',
        newPassword: 'NewStrongPass99!',
        confirmPassword: 'NewStrongPass99!',
      });
      assert.equal(pwUpdate.ok, true);
      const loginNew = await loginCompanyAccount({ email: 'ceo@wanzcorp.cd', password: 'NewStrongPass99!' });
      assert.equal(loginNew.ok, true);
    }
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('multi-tenant workspace isolation blocks cross-company access and detects optimistic version conflicts', async () => {
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();
  clearMemoryWorkspacesForTests();

  try {
    const health = await getHealthStatus();
    assert.equal(health.ok, true);
    assert.equal(health.databaseConfigured, false);

    const regA = await registerCompanyAccount({
      email: 'a@company-a.cd',
      password: 'PasswordA123!',
      name: 'Alice',
      companyName: 'Company A',
    });
    const regB = await registerCompanyAccount({
      email: 'b@company-b.cd',
      password: 'PasswordB123!',
      name: 'Bob',
      companyName: 'Company B',
    });
    assert.equal(regA.ok && regB.ok, true);
    if (!regA.ok || !regB.ok) return;

    const claimsA = verifySessionToken(regA.token)!;
    const claimsB = verifySessionToken(regB.token)!;

    // Cross-tenant read/write blocked (403)
    const crossPull = await pullWorkspaceSnapshot(claimsB, regA.user.workspaceId);
    assert.equal(crossPull.ok, false);
    assert.equal(crossPull.status, 403);

    const crossPush = await pushWorkspaceSnapshot(claimsB, {
      workspaceId: regA.user.workspaceId,
      baseVersion: 0,
      snapshot: { products: [] },
      pendingOperations: [],
    });
    assert.equal(crossPush.ok, false);
    assert.equal(crossPush.status, 403);

    // Company A initial push -> version 1
    const push1 = await pushWorkspaceSnapshot(claimsA, {
      baseVersion: 0,
      snapshot: { products: [{ id: '1', stock: 10 }] },
      pendingOperations: [],
    });
    assert.equal(push1.ok, true);
    if (push1.ok) assert.equal(push1.version, 1);

    // Stale concurrent push with baseVersion=0 -> 409 Conflict
    const stalePush = await pushWorkspaceSnapshot(claimsA, {
      baseVersion: 0,
      snapshot: { products: [{ id: '1', stock: 999 }] },
      pendingOperations: [],
    });
    assert.equal(stalePush.ok, false);
    assert.equal(stalePush.status, 409);

    // Up-to-date push with baseVersion=1 -> version 2
    const push2 = await pushWorkspaceSnapshot(claimsA, {
      baseVersion: 1,
      snapshot: { products: [{ id: '1', stock: 25 }] },
      pendingOperations: [],
    });
    assert.equal(push2.ok, true);
    if (push2.ok) assert.equal(push2.version, 2);

    // Non-admin member cannot mutate roles or employees (403 RBAC denied)
    const memberClaims = {
      ...claimsA,
      role: 'member' as const,
      rbacRoleId: 'role_sales',
    };
    const pushSeed = await pushWorkspaceSnapshot(claimsA, {
      baseVersion: 2,
      snapshot: {
        products: [{ id: '1', stock: 25 }],
        roles: [{ id: 'role_sales', name: 'Commercial', permissionIds: ['sales:read'] }],
        employees: [{ id: 'emp_04', name: 'Claire', roleId: 'role_sales' }],
      },
      pendingOperations: [],
    });
    assert.equal(pushSeed.ok, true);

    const unauthorizedRbacPush = await pushWorkspaceSnapshot(memberClaims, {
      baseVersion: 3,
      snapshot: {
        products: [{ id: '1', stock: 25 }],
        roles: [{ id: 'role_sales', name: 'Commercial', permissionIds: ['admin:update'] }],
        employees: [{ id: 'emp_04', name: 'Claire', roleId: 'role_admin' }],
      },
      pendingOperations: [],
    });
    assert.equal(unauthorizedRbacPush.ok, false);
    assert.equal(unauthorizedRbacPush.status, 403);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});
