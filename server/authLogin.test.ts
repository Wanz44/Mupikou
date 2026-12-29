import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearMemoryAuthForTests,
  loginCompanyAccount,
  LOGIN_LOCKOUT_MS,
  MAX_FAILED_LOGIN_ATTEMPTS,
  PASSWORD_CHANGE_REQUIRED_CODE,
  registerCompanyAccount,
  resolveActiveSession,
  updateAccountPassword,
  verifySessionToken,
} from './auth.ts';
import { createCompanyMember, updateCompanyMember } from './usersStore.ts';
import { clearMemoryRolesForTests } from './rolesStore.ts';
import { clearMemoryWorkspacesForTests } from './neonStore.ts';
import { getFirstAuthorizedPath } from '../src/utils/rbac.ts';
import authHandler from '../api/auth.ts';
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

  const req = {
    method: opts.method,
    url: opts.url,
    headers: opts.headers || {},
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

test('forced password change is set on member creation & reset, and blocks all non-auth APIs until changed', async () => {
  const prevUrl = process.env.DATABASE_URL;
  resetStores();

  try {
    const reg = await registerCompanyAccount({
      email: 'owner@login-test.cd',
      password: 'OwnerPassword1!',
      name: 'Owner Test',
      companyName: 'Login Test SARL',
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;
    assert.equal(reg.user.mustChangePassword, false);

    const ownerClaims = verifySessionToken(reg.token)!;
    const created = await createCompanyMember(ownerClaims, {
      name: 'Employe Nouveau',
      email: 'emp@login-test.cd',
      rbacRoleId: 'role_admin',
      password: 'TempPassword1!',
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.equal(created.data.item.mustChangePassword, true);

    // Login as newly created member
    const empLogin = await loginCompanyAccount({
      email: 'emp@login-test.cd',
      password: 'TempPassword1!',
    });
    assert.equal(empLogin.ok, true);
    if (!empLogin.ok) return;
    assert.equal(empLogin.user.mustChangePassword, true);

    const authHeaders = { authorization: `Bearer ${empLogin.token}` };

    // GET /api/auth is allowed so UI knows mustChangePassword=true
    const authGet = createMockReqRes({ method: 'GET', url: '/api/auth', headers: authHeaders });
    await authHandler(authGet.req as never, authGet.res as never);
    assert.equal(authGet.result().status, 200);
    assert.equal((authGet.result().body.user as { mustChangePassword?: boolean }).mustChangePassword, true);

    // All other API routes MUST be blocked with 403 PASSWORD_CHANGE_REQUIRED
    for (const [label, handler, method, url, body] of [
      ['GET /api/stock', stockHandler, 'GET', '/api/stock', undefined],
      ['GET /api/users', usersHandler, 'GET', '/api/users', undefined],
      ['GET /api/roles', rolesHandler, 'GET', '/api/roles', undefined],
      ['GET /api/sync', syncHandler, 'GET', '/api/sync', undefined],
      ['POST /api/sync', syncHandler, 'POST', '/api/sync', { workspaceId: empLogin.user.workspaceId, snapshot: {} }],
    ] as const) {
      const mock = createMockReqRes({ method, url, headers: authHeaders, body });
      await handler(mock.req as never, mock.res as never);
      const r = mock.result();
      assert.equal(r.status, 403, `${label} should return 403 while mustChangePassword is true`);
      assert.equal(r.body.code, PASSWORD_CHANGE_REQUIRED_CODE, `${label} should return PASSWORD_CHANGE_REQUIRED`);
    }

    const empClaims = verifySessionToken(empLogin.token)!;

    // Reject wrong currentPassword
    const wrongOld = await updateAccountPassword(empClaims, {
      currentPassword: 'WrongOldPassword!',
      newPassword: 'BrandNewPassword1!',
      confirmPassword: 'BrandNewPassword1!',
    });
    assert.equal(wrongOld.ok, false);
    assert.equal(wrongOld.status, 401);

    // Reject mismatched confirmation
    const mismatch = await updateAccountPassword(empClaims, {
      currentPassword: 'TempPassword1!',
      newPassword: 'BrandNewPassword1!',
      confirmPassword: 'DifferentPassword1!',
    });
    assert.equal(mismatch.ok, false);
    assert.equal(mismatch.status, 400);

    // Reject reusing the same password
    const samePw = await updateAccountPassword(empClaims, {
      currentPassword: 'TempPassword1!',
      newPassword: 'TempPassword1!',
      confirmPassword: 'TempPassword1!',
    });
    assert.equal(samePw.ok, false);
    assert.equal(samePw.status, 400);

    // Valid change via POST /api/auth clears mustChangePassword and unblocks APIs
    const changeReq = createMockReqRes({
      method: 'POST',
      url: '/api/auth',
      headers: authHeaders,
      body: {
        action: 'change_password',
        currentPassword: 'TempPassword1!',
        newPassword: 'BrandNewPassword1!',
        confirmPassword: 'BrandNewPassword1!',
      },
    });
    await authHandler(changeReq.req as never, changeReq.res as never);
    const changeRes = changeReq.result();
    assert.equal(changeRes.status, 200);
    assert.equal((changeRes.body.user as { mustChangePassword?: boolean }).mustChangePassword, false);

    // Protected APIs are now unblocked
    const usersAfter = createMockReqRes({ method: 'GET', url: '/api/users', headers: authHeaders });
    await usersHandler(usersAfter.req as never, usersAfter.res as never);
    assert.equal(usersAfter.result().status, 200);

    // Admin password reset sets mustChangePassword back to true immediately
    const resetRes = await updateCompanyMember(ownerClaims, created.data.item.id, {
      password: 'ResetTempPassword9!',
    });
    assert.equal(resetRes.ok, true);
    if (!resetRes.ok) return;
    assert.equal(resetRes.data.item.mustChangePassword, true);

    const activeAfterReset = await resolveActiveSession(`Bearer ${empLogin.token}`);
    assert.ok(activeAfterReset);
    assert.equal(activeAfterReset?.user.mustChangePassword, true);

    const blockedAgain = createMockReqRes({ method: 'GET', url: '/api/stock', headers: authHeaders });
    await stockHandler(blockedAgain.req as never, blockedAgain.res as never);
    assert.equal(blockedAgain.result().status, 403);
    assert.equal(blockedAgain.result().body.code, PASSWORD_CHANGE_REQUIRED_CODE);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('login locks account for 15 minutes after 5 failed attempts and unlocks after 15 minutes', async () => {
  const prevUrl = process.env.DATABASE_URL;
  resetStores();

  try {
    const reg = await registerCompanyAccount({
      email: 'lock@login-test.cd',
      password: 'CorrectPassword1!',
      name: 'Lock User',
      companyName: 'Lock Corp',
    });
    assert.equal(reg.ok, true);
    const t0 = Date.UTC(2026, 11, 28, 12, 0, 0);

    for (let i = 1; i < MAX_FAILED_LOGIN_ATTEMPTS; i++) {
      const fail = await loginCompanyAccount({
        email: 'lock@login-test.cd',
        password: 'WrongPassword!',
        nowMs: t0 + i * 1000,
      });
      assert.equal(fail.ok, false);
      assert.equal(fail.status, 401);
    }

    // 5th failed attempt triggers 15-minute lockout
    const fifth = await loginCompanyAccount({
      email: 'lock@login-test.cd',
      password: 'WrongPassword!',
      nowMs: t0 + 10_000,
    });
    assert.equal(fifth.ok, false);
    assert.equal(fifth.status, 429);
    assert.equal(fifth.code, 'ACCOUNT_LOCKED');

    // Even the correct password is blocked during lockout window
    const blockedCorrect = await loginCompanyAccount({
      email: 'lock@login-test.cd',
      password: 'CorrectPassword1!',
      nowMs: t0 + 10_000 + 5 * 60 * 1000,
    });
    assert.equal(blockedCorrect.ok, false);
    assert.equal(blockedCorrect.status, 429);
    assert.equal(blockedCorrect.code, 'ACCOUNT_LOCKED');

    // After 15 minutes, correct password works again and resets attempt counter
    const unlocked = await loginCompanyAccount({
      email: 'lock@login-test.cd',
      password: 'CorrectPassword1!',
      nowMs: t0 + 10_000 + LOGIN_LOCKOUT_MS + 1000,
    });
    assert.equal(unlocked.ok, true);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('disabled account message is only revealed when password is correct', async () => {
  const prevUrl = process.env.DATABASE_URL;
  resetStores();

  try {
    const reg = await registerCompanyAccount({
      email: 'owner@disabled-test.cd',
      password: 'OwnerPassword1!',
      name: 'Owner Disabled Test',
      companyName: 'Disabled Corp',
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;
    const ownerClaims = verifySessionToken(reg.token)!;

    const created = await createCompanyMember(ownerClaims, {
      name: 'Inactive User',
      email: 'inactive@disabled-test.cd',
      rbacRoleId: 'role_warehouse',
      password: 'ValidTempPassword1!',
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const disabled = await updateCompanyMember(ownerClaims, created.data.item.id, { actif: false });
    assert.equal(disabled.ok, true);

    // Wrong password MUST NOT reveal account is disabled
    const wrongPw = await loginCompanyAccount({
      email: 'inactive@disabled-test.cd',
      password: 'WrongPassword!',
    });
    assert.equal(wrongPw.ok, false);
    assert.equal(wrongPw.status, 401);
    assert.equal(wrongPw.error, 'E-mail ou mot de passe incorrect.');

    // Correct password reveals disabled status inviting user to contact admin
    const correctPw = await loginCompanyAccount({
      email: 'inactive@disabled-test.cd',
      password: 'ValidTempPassword1!',
    });
    assert.equal(correctPw.ok, false);
    assert.equal(correctPw.status, 403);
    assert.equal(correctPw.code, 'ACCOUNT_DISABLED');
    assert.match(String(correctPw.error), /administrateur/i);
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('getFirstAuthorizedPath opens the first allowed route per role', () => {
  assert.equal(getFirstAuthorizedPath(['dashboard:read', 'products:read']), '/dashboard/stock');
  assert.equal(getFirstAuthorizedPath(['products:read', 'accounting:read']), '/stock/articles');
  assert.equal(getFirstAuthorizedPath(['accounting:read']), '/apps/accounting/treasury');
  assert.equal(getFirstAuthorizedPath(['admin:read']), '/apps/admin/users');
  assert.equal(getFirstAuthorizedPath([]), null);
  assert.equal(getFirstAuthorizedPath(undefined), null);
});
