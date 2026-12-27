import crypto from 'node:crypto';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

export interface AuthUserPublic {
  id: string;
  email: string;
  name: string;
  companyId: string;
  companyName: string;
  workspaceId: string;
  role: 'owner' | 'member';
  rbacRoleId?: string;
}

interface StoredUserRecord extends AuthUserPublic {
  passwordHash: string;
  createdAt: string;
}

export interface SessionTokenPayload {
  sub: string;
  email: string;
  name: string;
  companyId: string;
  companyName: string;
  workspaceId: string;
  role: 'owner' | 'member';
  rbacRoleId?: string;
  exp: number;
}

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

// In-memory store used when DATABASE_URL is not configured (local/preview)
const memoryUsersByEmail = new Map<string, StoredUserRecord>();
const memoryUsersById = new Map<string, StoredUserRecord>();

let authSchemaPromise: Promise<void> | null = null;
let authSchemaDsn: string | null = null;

function getAuthSecret(): string {
  return process.env.AUTH_SECRET?.trim() || RUNTIME_FALLBACK_SECRET;
}

function getDatabaseUrl(): string {
  return (process.env.DATABASE_URL || '').trim();
}

export function isAuthDatabaseConfigured(): boolean {
  const dsn = getDatabaseUrl();
  return dsn.startsWith('postgres://') || dsn.startsWith('postgresql://');
}

async function ensureAuthSchema(): Promise<NeonQueryFunction<false, false> | null> {
  const dsn = getDatabaseUrl();
  if (!isAuthDatabaseConfigured()) return null;

  const sql = neon(dsn);
  if (authSchemaPromise && authSchemaDsn === dsn) {
    await authSchemaPromise;
    return sql;
  }

  authSchemaDsn = dsn;
  authSchemaPromise = (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_companies (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        owner_user_id TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        company_id TEXT NOT NULL REFERENCES mupikou_companies(id),
        role TEXT NOT NULL DEFAULT 'owner',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
  })().catch((err) => {
    authSchemaPromise = null;
    throw err;
  });

  await authSchemaPromise;
  return sql;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

function fromBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signSessionToken(user: AuthUserPublic): string {
  const payload: SessionTokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    companyId: user.companyId,
    companyName: user.companyName,
    workspaceId: user.workspaceId,
    role: user.role,
    rbacRoleId: user.rbacRoleId || (user.role === 'owner' ? 'role_admin' : 'role_sales'),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const headerB64 = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sigB64 = crypto
    .createHmac('sha256', getAuthSecret())
    .update(signingInput)
    .digest('base64url');
  return `${signingInput}.${sigB64}`;
}

export function verifySessionToken(token: string | undefined | null): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const signingInput = `${headerB64}.${payloadB64}`;
    const expectedSig = crypto
      .createHmac('sha256', getAuthSecret())
      .update(signingInput)
      .digest();
    const providedSig = Buffer.from(sigB64, 'base64url');
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const payload = JSON.parse(fromBase64Url(payloadB64)) as SessionTokenPayload;
    if (!payload || typeof payload.sub !== 'string' || typeof payload.companyId !== 'string') {
      return null;
    }
    if (typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_NAME = 'mupikou_session';

export function extractBearerToken(authHeader: string | string[] | undefined): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function parseCookieHeader(
  cookieHeader: string | string[] | undefined,
  cookieName: string
): string | null {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader;
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key !== cookieName) continue;
    const val = part.slice(eqIdx + 1).trim();
    try {
      return decodeURIComponent(val);
    } catch {
      return val;
    }
  }
  return null;
}

export function extractSessionToken(
  headers: Record<string, string | string[] | undefined> | undefined
): string | null {
  if (!headers) return null;
  const bearer = extractBearerToken(headers.authorization);
  if (bearer) return bearer;
  return parseCookieHeader(headers.cookie, SESSION_COOKIE_NAME);
}

export function isHttpsRequest(req: {
  secure?: boolean;
  headers?: Record<string, string | string[] | undefined>;
}): boolean {
  if (req.secure) return true;
  const protoHeader = req.headers?.['x-forwarded-proto'];
  const proto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader;
  if (typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  return process.env.VERCEL === '1';
}

export function buildSessionCookieHeader(token: string, isHttps: boolean): string {
  const maxAge = Math.floor(TOKEN_TTL_MS / 1000);
  const base = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${maxAge}`;
  return isHttps ? `${base}; Secure; SameSite=None` : `${base}; SameSite=Lax`;
}

export function buildClearSessionCookieHeader(isHttps: boolean): string {
  const base = `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0`;
  return isHttps ? `${base}; Secure; SameSite=None` : `${base}; SameSite=Lax`;
}

/**
 * Basic same-origin CSRF check for state-changing requests authenticated solely via cookie.
 * Bearer-header requests are not vulnerable to CSRF.
 */
export function isTrustedCookieRequest(
  headers: Record<string, string | string[] | undefined> | undefined
): boolean {
  if (!headers) return true;
  if (extractBearerToken(headers.authorization)) return true;

  const originHeader = Array.isArray(headers.origin) ? headers.origin[0] : headers.origin;
  const refererHeader = Array.isArray(headers.referer) ? headers.referer[0] : headers.referer;
  const sourceUrl = originHeader || refererHeader;
  if (!sourceUrl) return true;

  const forwardedHost = Array.isArray(headers['x-forwarded-host'])
    ? headers['x-forwarded-host'][0]
    : headers['x-forwarded-host'];
  const hostHeader = Array.isArray(headers.host) ? headers.host[0] : headers.host;
  const expectedHost = (forwardedHost || hostHeader || '').split(',')[0].trim().toLowerCase();
  if (!expectedHost) return true;

  try {
    const parsedHost = new URL(sourceUrl).host.toLowerCase();
    return parsedHost === expectedHost;
  } catch {
    return false;
  }
}

export function validateEmail(email: unknown): string | null {
  if (typeof email !== 'string') return null;
  const normalized = email.trim().toLowerCase();
  if (normalized.length < 5 || normalized.length > 160) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) return null;
  return normalized;
}

export function validatePassword(password: unknown): string | null {
  if (typeof password !== 'string') return null;
  if (password.length < 8 || password.length > 128) return null;
  return password;
}

export function sanitizeDisplayText(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  return raw.trim().slice(0, 100);
}

export async function getAuthSessionInfo(
  headersOrAuthHeader: Record<string, string | string[] | undefined> | string | string[] | undefined
) {
  const token =
    typeof headersOrAuthHeader === 'object' && headersOrAuthHeader !== null && !Array.isArray(headersOrAuthHeader)
      ? extractSessionToken(headersOrAuthHeader)
      : extractBearerToken(headersOrAuthHeader);
  const claims = verifySessionToken(token);
  const dbConfigured = isAuthDatabaseConfigured();

  let hasRegisteredUsers = memoryUsersById.size > 0;
  if (dbConfigured) {
    try {
      const sql = await ensureAuthSchema();
      if (sql) {
        const rows = (await sql`SELECT COUNT(*)::int AS cnt FROM mupikou_users`) as Array<{ cnt: number }>;
        hasRegisteredUsers = (rows[0]?.cnt || 0) > 0;
      }
    } catch {
      // ignore transient check failure
    }
  }

  const publicUser: AuthUserPublic | null = claims
    ? {
        id: claims.sub,
        email: claims.email,
        name: claims.name,
        companyId: claims.companyId,
        companyName: claims.companyName,
        workspaceId: claims.workspaceId,
        role: claims.role,
        rbacRoleId: claims.rbacRoleId,
      }
    : null;

  const refreshedToken = publicUser ? signSessionToken(publicUser) : null;

  return {
    ok: true,
    authenticated: Boolean(publicUser),
    hasRegisteredUsers,
    databaseConfigured: dbConfigured,
    token: refreshedToken,
    user: publicUser,
  };
}

export async function registerCompanyAccount(input: {
  email: unknown;
  password: unknown;
  name: unknown;
  companyName: unknown;
}): Promise<
  | { ok: true; status: 201; token: string; user: AuthUserPublic }
  | { ok: false; status: 400 | 409; error: string }
> {
  const email = validateEmail(input.email);
  if (!email) {
    return { ok: false, status: 400, error: 'Valid email address is required.' };
  }
  const password = validatePassword(input.password);
  if (!password) {
    return { ok: false, status: 400, error: 'Password must be between 8 and 128 characters.' };
  }
  const name = sanitizeDisplayText(input.name);
  if (name.length < 2) {
    return { ok: false, status: 400, error: 'Full name (min. 2 characters) is required.' };
  }
  const companyName = sanitizeDisplayText(input.companyName);
  if (companyName.length < 2) {
    return { ok: false, status: 400, error: 'Company name (min. 2 characters) is required.' };
  }

  const userId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const companyId = `comp_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const workspaceId = `ws_${companyId}`;
  const passwordHash = hashPassword(password);
  const publicUser: AuthUserPublic = {
    id: userId,
    email,
    name,
    companyId,
    companyName,
    workspaceId,
    role: 'owner',
  };

  if (isAuthDatabaseConfigured()) {
    const sql = await ensureAuthSchema();
    if (sql) {
      const existing = (await sql`SELECT id FROM mupikou_users WHERE email = ${email} LIMIT 1`) as Array<{ id: string }>;
      if (existing.length > 0) {
        return { ok: false, status: 409, error: 'An account with this email already exists.' };
      }
      await sql`
        INSERT INTO mupikou_companies (id, name, owner_user_id)
        VALUES (${companyId}, ${companyName}, ${userId})
      `;
      await sql`
        INSERT INTO mupikou_users (id, email, name, password_hash, company_id, role)
        VALUES (${userId}, ${email}, ${name}, ${passwordHash}, ${companyId}, 'owner')
      `;
      const token = signSessionToken(publicUser);
      return { ok: true, status: 201, token, user: publicUser };
    }
  }

  if (memoryUsersByEmail.has(email)) {
    return { ok: false, status: 409, error: 'An account with this email already exists.' };
  }
  const stored: StoredUserRecord = {
    ...publicUser,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  memoryUsersByEmail.set(email, stored);
  memoryUsersById.set(userId, stored);

  const token = signSessionToken(publicUser);
  return { ok: true, status: 201, token, user: publicUser };
}

export async function loginCompanyAccount(input: {
  email: unknown;
  password: unknown;
}): Promise<
  | { ok: true; status: 200; token: string; user: AuthUserPublic }
  | { ok: false; status: 400 | 401; error: string }
> {
  const email = validateEmail(input.email);
  const password = validatePassword(input.password);
  if (!email || !password) {
    return { ok: false, status: 400, error: 'Valid email and password (8+ chars) are required.' };
  }

  if (isAuthDatabaseConfigured()) {
    const sql = await ensureAuthSchema();
    if (sql) {
      const rows = (await sql`
        SELECT u.id, u.email, u.name, u.password_hash, u.company_id, u.role, c.name AS company_name
        FROM mupikou_users u
        JOIN mupikou_companies c ON c.id = u.company_id
        WHERE u.email = ${email}
        LIMIT 1
      `) as Array<{
        id: string;
        email: string;
        name: string;
        password_hash: string;
        company_id: string;
        role: 'owner' | 'member';
        company_name: string;
      }>;

      const row = rows[0];
      if (!row || !verifyPassword(password, row.password_hash)) {
        return { ok: false, status: 401, error: 'Invalid email or password.' };
      }

      const publicUser: AuthUserPublic = {
        id: row.id,
        email: row.email,
        name: row.name,
        companyId: row.company_id,
        companyName: row.company_name,
        workspaceId: `ws_${row.company_id}`,
        role: row.role === 'member' ? 'member' : 'owner',
      };
      return { ok: true, status: 200, token: signSessionToken(publicUser), user: publicUser };
    }
  }

  const stored = memoryUsersByEmail.get(email);
  if (!stored || !verifyPassword(password, stored.passwordHash)) {
    return { ok: false, status: 401, error: 'Invalid email or password.' };
  }

  const publicUser: AuthUserPublic = {
    id: stored.id,
    email: stored.email,
    name: stored.name,
    companyId: stored.companyId,
    companyName: stored.companyName,
    workspaceId: stored.workspaceId,
    role: stored.role,
  };
  return { ok: true, status: 200, token: signSessionToken(publicUser), user: publicUser };
}

export async function updateAccountPassword(
  claims: SessionTokenPayload,
  newPasswordRaw: unknown
): Promise<{ ok: true; status: 200 } | { ok: false; status: 400 | 404; error: string }> {
  const newPassword = validatePassword(newPasswordRaw);
  if (!newPassword) {
    return { ok: false, status: 400, error: 'Password must be between 8 and 128 characters.' };
  }
  const newHash = hashPassword(newPassword);

  if (isAuthDatabaseConfigured()) {
    const sql = await ensureAuthSchema();
    if (sql) {
      const updated = (await sql`
        UPDATE mupikou_users
        SET password_hash = ${newHash}
        WHERE id = ${claims.sub} AND company_id = ${claims.companyId}
        RETURNING id
      `) as Array<{ id: string }>;
      if (updated.length === 0) {
        return { ok: false, status: 404, error: 'Account not found.' };
      }
      return { ok: true, status: 200 };
    }
  }

  const existing = memoryUsersById.get(claims.sub);
  if (!existing || existing.companyId !== claims.companyId) {
    return { ok: false, status: 404, error: 'Account not found.' };
  }
  existing.passwordHash = newHash;
  return { ok: true, status: 200 };
}

export function clearMemoryAuthForTests(): void {
  memoryUsersByEmail.clear();
  memoryUsersById.clear();
}
