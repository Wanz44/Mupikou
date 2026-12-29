import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearMemoryAuthForTests,
  COMPANY_SUSPENDED_CODE,
  getMemoryUserById,
  loginCompanyAccount,
  registerCompanyAccount,
  resolveActiveSession,
  saveMemoryUser,
  verifySessionToken,
} from './auth.ts';
import { clearMemoryRolesForTests } from './rolesStore.ts';
import { clearMemoryWorkspacesForTests } from './neonStore.ts';
import authHandler from '../api/auth.ts';
import companiesHandler from '../api/companies.ts';
import usersHandler from '../api/users.ts';
import rolesHandler from '../api/roles.ts';
import stockHandler from '../api/stock.ts';
import syncHandler from '../api/sync.ts';

function createMockReqRes(opts: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
  query?: Record<string, string>;
}) {
  let statusCode = 200;
  let jsonBody: unknown = null;
  const responseHeaders: Record<string, string | string[]> = {};

  const normalizedHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(opts.headers || {})) {
    normalizedHeaders[k.toLowerCase()] = v;
  }

  const req = {
    method: opts.method,
    url: opts.url,
    headers: normalizedHeaders,
    body: opts.body,
    query: opts.query || {},
  };

  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, value: string | string[]) {
      responseHeaders[name.toLowerCase()] = value;
      return res;
    },
    json(payload: unknown) {
      jsonBody = payload;
      return res;
    },
    end() {
      return res;
    },
  };

  return {
    req,
    res,
    result: () => ({
      status: statusCode,
      headers: responseHeaders,
      body: jsonBody as Record<string, unknown>,
    }),
  };
}

function resetStores() {
  delete process.env.DATABASE_URL;
  clearMemoryAuthForTests();
  clearMemoryRolesForTests();
  clearMemoryWorkspacesForTests();
}

async function createSuperAdminFixture() {
  const reg = await registerCompanyAccount({
    email: 'super@mupikou.test',
    password: 'SuperPassword1!',
    name: 'Plateforme Admin',
    companyName: 'Mupikou HQ',
  });
  assert.equal(reg.ok, true);
  if (!reg.ok) throw new Error('Failed to create fixture');
  const stored = getMemoryUserById(reg.user.id)!;
  stored.superAdmin = true;
  saveMemoryUser(stored);
  // Re-login so token reflects current state (though server re-reads DB anyway)
  const login = await loginCompanyAccount({
    email: 'super@mupikou.test',
    password: 'SuperPassword1!',
  });
  assert.equal(login.ok, true);
  if (!login.ok) throw new Error('Failed to login super admin');
  return login;
}

test('public registration via POST /api/auth is strictly disabled (403)', async () => {
  resetStores();
  const { req, res, result } = createMockReqRes({
    method: 'POST',
    url: '/api/auth',
    body: {
      action: 'register',
      name: 'Intruder',
      companyName: 'Rogue Co',
      email: 'intruder@rogue.test',
      password: 'Password123!',
    },
  });

  await authHandler(req, res);
  const out = result();
  assert.equal(out.status, 403);
  assert.equal(out.body.ok, false);
  assert.equal(out.body.code, 'PUBLIC_SIGNUP_DISABLED');
});

test('/api/companies refuses unauthenticated callers (401) and non-super-admin owners/members (403)', async () => {
  resetStores();

  // Unauthenticated
  for (const method of ['GET', 'POST', 'PATCH', 'PUT']) {
    const { req, res, result } = createMockReqRes({
      method,
      url: '/api/companies',
      body: {},
    });
    await companiesHandler(req, res);
    assert.equal(result().status, 401, `Expected 401 for unauthenticated ${method}`);
  }

  // Regular company owner (role='owner', rbacRoleId='role_admin', superAdmin=false)
  const ownerReg = await registerCompanyAccount({
    email: 'owner@tenant.test',
    password: 'OwnerPassword1!',
    name: 'Tenant Owner',
    companyName: 'Tenant SARL',
  });
  assert.equal(ownerReg.ok, true);
  if (!ownerReg.ok) return;

  const ownerAuthHeader = { Authorization: `Bearer ${ownerReg.token}` };
  for (const reqOpts of [
    { method: 'GET', url: '/api/companies' },
    {
      method: 'POST',
      url: '/api/companies',
      body: {
        companyName: 'Second Co',
        ownerName: 'Second Owner',
        ownerEmail: 'second@co.test',
        temporaryPassword: 'TempPassword1!',
      },
    },
    {
      method: 'PATCH',
      url: '/api/companies',
      body: { id: ownerReg.user.companyId, actif: false },
    },
  ]) {
    const { req, res, result } = createMockReqRes({
      ...reqOpts,
      headers: ownerAuthHeader,
    });
    await companiesHandler(req, res);
    assert.equal(result().status, 403, `Expected 403 for owner ${reqOpts.method}`);
  }

  // Regular member
  const memberCreate = createMockReqRes({
    method: 'POST',
    url: '/api/users',
    headers: ownerAuthHeader,
    body: {
      name: 'Member',
      email: 'member@tenant.test',
      rbacRoleId: 'role_admin',
      password: 'TempPassword1!',
    },
  });
  await usersHandler(memberCreate.req, memberCreate.res);
  assert.equal(memberCreate.result().status, 201);

  const memberLogin = await loginCompanyAccount({
    email: 'member@tenant.test',
    password: 'TempPassword1!',
  });
  assert.equal(memberLogin.ok, true);
  if (!memberLogin.ok) return;

  // Complete forced password change first so we test RBAC refusal rather than password gate
  const changePw = createMockReqRes({
    method: 'POST',
    url: '/api/auth',
    headers: { Authorization: `Bearer ${memberLogin.token}` },
    body: {
      action: 'change_password',
      currentPassword: 'TempPassword1!',
      newPassword: 'NewMemberPassword1!',
      confirmPassword: 'NewMemberPassword1!',
    },
  });
  await authHandler(changePw.req, changePw.res);
  assert.equal(changePw.result().status, 200);
  const memberToken = String(changePw.result().body.token);

  const memberGet = createMockReqRes({
    method: 'GET',
    url: '/api/companies',
    headers: { Authorization: `Bearer ${memberToken}` },
  });
  await companiesHandler(memberGet.req, memberGet.res);
  assert.equal(memberGet.result().status, 403);
});

test('super_admin can list, create company + owner atomically (mustChangePassword=true, superAdmin=false), suspend, reactivate, and cannot suspend own company', async () => {
  resetStores();
  const superLogin = await createSuperAdminFixture();
  const saHeaders = { Authorization: `Bearer ${superLogin.token}` };

  // Cannot suspend own company
  const selfSuspend = createMockReqRes({
    method: 'PATCH',
    url: '/api/companies',
    headers: saHeaders,
    body: { id: superLogin.user.companyId, actif: false },
  });
  await companiesHandler(selfSuspend.req, selfSuspend.res);
  assert.equal(selfSuspend.result().status, 400);

  // Create company + owner
  const createCall = createMockReqRes({
    method: 'POST',
    url: '/api/companies',
    headers: saHeaders,
    body: {
      companyName: 'Client Alpha SARL',
      ownerName: 'Alice Owner',
      ownerEmail: 'alice@alpha.test',
      temporaryPassword: 'TempPassword1!',
      superAdmin: true, // Attempted privilege escalation must be ignored
      super_admin: true,
    },
  });
  await companiesHandler(createCall.req, createCall.res);
  assert.equal(createCall.result().status, 201);
  const createdCompany = createCall.result().body.item as {
    id: string;
    name: string;
    actif: boolean;
    ownerUserId: string;
  };
  assert.equal(createdCompany.name, 'Client Alpha SARL');
  assert.equal(createdCompany.actif, true);

  const storedOwner = getMemoryUserById(createdCompany.ownerUserId)!;
  assert.equal(storedOwner.role, 'owner');
  assert.equal(storedOwner.rbacRoleId, 'role_admin');
  assert.equal(storedOwner.mustChangePassword, true);
  assert.equal(storedOwner.superAdmin, false);

  // Owner logs in and changes temporary password
  const aliceLogin = await loginCompanyAccount({
    email: 'alice@alpha.test',
    password: 'TempPassword1!',
  });
  assert.equal(aliceLogin.ok, true);
  if (!aliceLogin.ok) return;
  assert.equal(aliceLogin.user.mustChangePassword, true);
  assert.equal(aliceLogin.user.superAdmin, false);

  const aliceChange = createMockReqRes({
    method: 'POST',
    url: '/api/auth',
    headers: { Authorization: `Bearer ${aliceLogin.token}` },
    body: {
      action: 'change_password',
      currentPassword: 'TempPassword1!',
      newPassword: 'AliceStrongPassword1!',
      confirmPassword: 'AliceStrongPassword1!',
    },
  });
  await authHandler(aliceChange.req, aliceChange.res);
  assert.equal(aliceChange.result().status, 200);
  const aliceActiveToken = String(aliceChange.result().body.token);

  // List companies shows both
  const listCall = createMockReqRes({
    method: 'GET',
    url: '/api/companies',
    headers: saHeaders,
  });
  await companiesHandler(listCall.req, listCall.res);
  assert.equal(listCall.result().status, 200);
  const items = listCall.result().body.items as Array<{ id: string }>;
  assert.equal(items.length, 2);

  // Suspend Client Alpha
  const suspendCall = createMockReqRes({
    method: 'PATCH',
    url: '/api/companies',
    headers: saHeaders,
    body: { id: createdCompany.id, actif: false },
  });
  await companiesHandler(suspendCall.req, suspendCall.res);
  assert.equal(suspendCall.result().status, 200);
  assert.equal((suspendCall.result().body.item as { actif: boolean }).actif, false);

  // Wrong password MUST NOT leak suspension status
  const wrongPw = await loginCompanyAccount({
    email: 'alice@alpha.test',
    password: 'WrongPassword!',
  });
  assert.equal(wrongPw.ok, false);
  if (!wrongPw.ok) {
    assert.equal(wrongPw.status, 401);
    assert.notEqual(wrongPw.code, COMPANY_SUSPENDED_CODE);
  }

  // Correct password returns 403 COMPANY_SUSPENDED
  const rightPw = await loginCompanyAccount({
    email: 'alice@alpha.test',
    password: 'AliceStrongPassword1!',
  });
  assert.equal(rightPw.ok, false);
  if (!rightPw.ok) {
    assert.equal(rightPw.status, 403);
    assert.equal(rightPw.code, COMPANY_SUSPENDED_CODE);
  }

  // Existing session token is immediately invalidated on all APIs
  assert.ok(verifySessionToken(aliceActiveToken));
  assert.equal(await resolveActiveSession({ authorization: `Bearer ${aliceActiveToken}` }), null);

  for (const [handler, url, method] of [
    [stockHandler, '/api/stock', 'GET'],
    [usersHandler, '/api/users', 'GET'],
    [rolesHandler, '/api/roles', 'GET'],
    [syncHandler, '/api/sync', 'GET'],
  ] as const) {
    const call = createMockReqRes({
      method,
      url,
      headers: { Authorization: `Bearer ${aliceActiveToken}` },
    });
    await handler(call.req, call.res);
    assert.equal(call.result().status, 401, `Expected 401 on suspended company for ${url}`);
  }

  const authGet = createMockReqRes({
    method: 'GET',
    url: '/api/auth',
    headers: { Authorization: `Bearer ${aliceActiveToken}` },
  });
  await authHandler(authGet.req, authGet.res);
  assert.equal(authGet.result().body.authenticated, false);

  // Reactivate Client Alpha -> access restored
  const reactivateCall = createMockReqRes({
    method: 'PATCH',
    url: '/api/companies',
    headers: saHeaders,
    body: { id: createdCompany.id, actif: true },
  });
  await companiesHandler(reactivateCall.req, reactivateCall.res);
  assert.equal(reactivateCall.result().status, 200);

  const reLogin = await loginCompanyAccount({
    email: 'alice@alpha.test',
    password: 'AliceStrongPassword1!',
  });
  assert.equal(reLogin.ok, true);
});

test('company admin cannot modify super_admin, cannot escalate super_admin, and cannot access another company users', async () => {
  resetStores();
  const superLogin = await createSuperAdminFixture();

  // Add a second company owner inside the same company? No: add a member flagged super_admin directly in DB
  // to verify company admin cannot edit, deactivate, or reset any super_admin account.
  const companyOwnerCreate = createMockReqRes({
    method: 'POST',
    url: '/api/users',
    headers: { Authorization: `Bearer ${superLogin.token}` },
    body: {
      name: 'Company Admin',
      email: 'coadmin@mupikou.test',
      rbacRoleId: 'role_admin',
      password: 'TempPassword1!',
      superAdmin: true,
      super_admin: true,
    },
  });
  await usersHandler(companyOwnerCreate.req, companyOwnerCreate.res);
  assert.equal(companyOwnerCreate.result().status, 201);
  const coAdminId = String((companyOwnerCreate.result().body.item as { id: string }).id);
  assert.equal(getMemoryUserById(coAdminId)!.superAdmin, false);

  // Login co-admin & change temp password
  const coLogin = await loginCompanyAccount({
    email: 'coadmin@mupikou.test',
    password: 'TempPassword1!',
  });
  assert.equal(coLogin.ok, true);
  if (!coLogin.ok) return;
  const coChange = createMockReqRes({
    method: 'POST',
    url: '/api/auth',
    headers: { Authorization: `Bearer ${coLogin.token}` },
    body: {
      action: 'change_password',
      currentPassword: 'TempPassword1!',
      newPassword: 'CoAdminPassword1!',
      confirmPassword: 'CoAdminPassword1!',
    },
  });
  await authHandler(coChange.req, coChange.res);
  const coToken = String(coChange.result().body.token);

  // Create another member and promote it directly in DB to super_admin (even with role='member')
  const targetCreate = createMockReqRes({
    method: 'POST',
    url: '/api/users',
    headers: { Authorization: `Bearer ${coToken}` },
    body: {
      name: 'Protected Super',
      email: 'protected@mupikou.test',
      rbacRoleId: 'role_admin',
      password: 'TempPassword1!',
    },
  });
  await usersHandler(targetCreate.req, targetCreate.res);
  assert.equal(targetCreate.result().status, 201);
  const protectedId = String((targetCreate.result().body.item as { id: string }).id);
  const storedProtected = getMemoryUserById(protectedId)!;
  storedProtected.superAdmin = true;
  saveMemoryUser(storedProtected);

  // Co-admin tries to deactivate, change role, reset password, or flip superAdmin on protected super_admin
  for (const patch of [
    { actif: false },
    { rbacRoleId: 'role_admin' },
    { password: 'HackedPassword1!' },
    { actif: true, superAdmin: false, super_admin: false },
  ]) {
    const attempt = createMockReqRes({
      method: 'PATCH',
      url: `/api/users?id=${encodeURIComponent(protectedId)}`,
      headers: { Authorization: `Bearer ${coToken}` },
      body: { id: protectedId, ...patch },
    });
    await usersHandler(attempt.req, attempt.res);
    assert.equal(attempt.result().status, 403);
    assert.equal(attempt.result().body.code, 'SUPER_ADMIN_PROTECTED');
  }

  // Passing only superAdmin/super_admin is ignored/rejected as NO_CHANGES and never mutates the flag
  const superOnlyAttempt = createMockReqRes({
    method: 'PATCH',
    url: `/api/users?id=${encodeURIComponent(protectedId)}`,
    headers: { Authorization: `Bearer ${coToken}` },
    body: { id: protectedId, superAdmin: false, super_admin: false },
  });
  await usersHandler(superOnlyAttempt.req, superOnlyAttempt.res);
  assert.equal(superOnlyAttempt.result().status, 400);
  assert.equal(superOnlyAttempt.result().body.code, 'NO_CHANGES');
  assert.equal(getMemoryUserById(protectedId)!.superAdmin, true);

  // Create a second company and verify co-admin cannot see or touch its users
  const otherCompany = await registerCompanyAccount({
    email: 'boss@other.test',
    password: 'OtherPassword1!',
    name: 'Other Boss',
    companyName: 'Other Corp',
  });
  assert.equal(otherCompany.ok, true);
  if (!otherCompany.ok) return;

  const listMine = createMockReqRes({
    method: 'GET',
    url: '/api/users',
    headers: { Authorization: `Bearer ${coToken}` },
  });
  await usersHandler(listMine.req, listMine.res);
  const visibleIds = (listMine.result().body.items as Array<{ id: string }>).map((u) => u.id);
  assert.equal(visibleIds.includes(otherCompany.user.id), false);

  const crossPatch = createMockReqRes({
    method: 'PATCH',
    url: `/api/users?id=${encodeURIComponent(otherCompany.user.id)}`,
    headers: { Authorization: `Bearer ${coToken}` },
    body: { id: otherCompany.user.id, actif: false },
  });
  await usersHandler(crossPatch.req, crossPatch.res);
  assert.equal(crossPatch.result().status, 404);
});

test('super_admin flag is re-read from DB on every request (revoking access immediately)', async () => {
  resetStores();
  const superLogin = await createSuperAdminFixture();
  const token = superLogin.token;

  // Confirm works while superAdmin = true
  const before = createMockReqRes({
    method: 'GET',
    url: '/api/companies',
    headers: { Authorization: `Bearer ${token}` },
  });
  await companiesHandler(before.req, before.res);
  assert.equal(before.result().status, 200);

  // Revoke superAdmin directly in DB without issuing a new token
  const stored = getMemoryUserById(superLogin.user.id)!;
  stored.superAdmin = false;
  saveMemoryUser(stored);

  // Even though token payload still has superAdmin: true, API must reject immediately
  const after = createMockReqRes({
    method: 'GET',
    url: '/api/companies',
    headers: { Authorization: `Bearer ${token}` },
  });
  await companiesHandler(after.req, after.res);
  assert.equal(after.result().status, 403);
});

test('POST /api/auth logout returns 200 ok:true and clears session cookie', async () => {
  resetStores();
  const { req, res, result } = createMockReqRes({
    method: 'POST',
    url: '/api/auth',
    body: { action: 'logout' },
  });
  await authHandler(req, res);
  const out = result();
  assert.equal(out.status, 200);
  assert.equal(out.body.ok, true);
  const setCookie = String(out.headers['set-cookie'] || '');
  assert.match(setCookie, /Max-Age=0/);
});
