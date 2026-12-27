import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSION_COOKIE_NAME,
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  clearMemoryAuthForTests,
  extractSessionToken,
  getAuthSessionInfo,
  isHttpsRequest,
  isTrustedCookieRequest,
  parseCookieHeader,
  registerCompanyAccount,
  signSessionToken,
  verifySessionToken,
} from './auth.js';

test('parseCookieHeader extracts URL-decoded cookie value and ignores unrelated cookies', () => {
  const header = `theme=dark; ${SESSION_COOKIE_NAME}=abc%2Edef%2Eghi; lang=fr`;
  assert.equal(parseCookieHeader(header, SESSION_COOKIE_NAME), 'abc.def.ghi');
  assert.equal(parseCookieHeader(header, 'missing'), null);
  assert.equal(parseCookieHeader(undefined, SESSION_COOKIE_NAME), null);
});

test('extractSessionToken prioritizes Authorization Bearer header over cookie and falls back to cookie', () => {
  const bearerHeaders = {
    authorization: 'Bearer bearer_tok',
    cookie: `${SESSION_COOKIE_NAME}=cookie_tok`,
  };
  assert.equal(extractSessionToken(bearerHeaders), 'bearer_tok');

  const cookieOnlyHeaders = {
    cookie: `${SESSION_COOKIE_NAME}=cookie_tok`,
  };
  assert.equal(extractSessionToken(cookieOnlyHeaders), 'cookie_tok');

  assert.equal(extractSessionToken({}), null);
});

test('buildSessionCookieHeader and buildClearSessionCookieHeader set secure flags appropriately', () => {
  const httpCookie = buildSessionCookieHeader('tok.1.2', false);
  assert.match(httpCookie, new RegExp(`^${SESSION_COOKIE_NAME}=tok\\.1\\.2;`));
  assert.match(httpCookie, /HttpOnly/);
  assert.match(httpCookie, /SameSite=Lax/);
  assert.doesNotMatch(httpCookie, /Secure/);

  const httpsCookie = buildSessionCookieHeader('tok.1.2', true);
  assert.match(httpsCookie, /HttpOnly/);
  assert.match(httpsCookie, /Secure/);
  assert.match(httpsCookie, /SameSite=None/);

  const clearHttp = buildClearSessionCookieHeader(false);
  assert.match(clearHttp, /Max-Age=0/);
  assert.match(clearHttp, /SameSite=Lax/);

  const clearHttps = buildClearSessionCookieHeader(true);
  assert.match(clearHttps, /Max-Age=0/);
  assert.match(clearHttps, /Secure; SameSite=None/);
});

test('isHttpsRequest checks req.secure and x-forwarded-proto', () => {
  assert.equal(isHttpsRequest({ secure: true, headers: {} }), true);
  assert.equal(isHttpsRequest({ headers: { 'x-forwarded-proto': 'https, http' } }), true);
  assert.equal(isHttpsRequest({ headers: { 'x-forwarded-proto': 'http' } }), false);
});

test('isTrustedCookieRequest allows Bearer, allows matching Origin/Host, rejects cross-origin', () => {
  assert.equal(
    isTrustedCookieRequest({
      authorization: 'Bearer tok',
      origin: 'https://evil.example',
      host: 'localhost:3000',
    }),
    true
  );

  assert.equal(
    isTrustedCookieRequest({
      origin: 'http://localhost:3000',
      host: 'localhost:3000',
    }),
    true
  );

  assert.equal(
    isTrustedCookieRequest({
      origin: 'https://app.example.com',
      'x-forwarded-host': 'app.example.com',
      host: 'internal:3000',
    }),
    true
  );

  assert.equal(
    isTrustedCookieRequest({
      origin: 'https://evil.example',
      host: 'localhost:3000',
    }),
    false
  );

  assert.equal(
    isTrustedCookieRequest({
      referer: 'https://evil.example/page',
      host: 'localhost:3000',
    }),
    false
  );
});

test('getAuthSessionInfo restores session from HttpOnly cookie header and returns a valid refreshed token', async () => {
  clearMemoryAuthForTests();
  const reg = await registerCompanyAccount({
    email: 'session@test.com',
    password: 'Password123!',
    name: 'Alice Test',
    companyName: 'Test Co',
  });
  assert.equal(reg.ok, true);
  if (!reg.ok) return;

  const info = await getAuthSessionInfo({
    cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(reg.token)}`,
  });

  assert.equal(info.authenticated, true);
  assert.ok(info.token);
  assert.equal(info.user?.email, 'session@test.com');
  const verified = verifySessionToken(info.token);
  assert.equal(verified?.companyId, reg.user.companyId);

  // Sanity check that tampered cookie yields unauthenticated
  const tampered = signSessionToken(reg.user) + 'x';
  const badInfo = await getAuthSessionInfo({
    cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(tampered)}`,
  });
  assert.equal(badInfo.authenticated, false);
  assert.equal(badInfo.token, null);
  clearMemoryAuthForTests();
});
