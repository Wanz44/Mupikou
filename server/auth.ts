import crypto from 'node:crypto';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { ALL_PERMISSION_IDS, INITIAL_ERP_ROLES } from '../src/utils/rbac.ts';
import { resolvePermissionsForUser, resolveRoleRecordForCompany } from './rolesStore.ts';

export interface AuthUserPublic {
  id: string;
  email: string;
  name: string;
  companyId: string;
  companyName: string;
  workspaceId: string;
  role: 'owner' | 'member';
  rbacRoleId: string;
  roleName?: string;
  permissions?: string[];
  actif?: boolean;
  mustChangePassword?: boolean;
  superAdmin?: boolean;
  createdAt?: string;
}

export interface StoredCompanyRecord {
  id: string;
  name: string;
  ownerUserId: string;
  actif: boolean;
  createdAt: string;
}

export interface StoredUserRecord extends AuthUserPublic {
  passwordHash: string;
  actif: boolean;
  mustChangePassword: boolean;
  superAdmin: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
}

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
export const PASSWORD_CHANGE_REQUIRED_CODE = 'PASSWORD_CHANGE_REQUIRED';
export const PASSWORD_CHANGE_REQUIRED_ERROR =
  'Vous devez changer votre mot de passe temporaire avant d’accéder à l’application.';
export const COMPANY_SUSPENDED_CODE = 'COMPANY_SUSPENDED';
export const COMPANY_SUSPENDED_ERROR =
  'L’accès de votre entreprise est suspendu. Contactez l’administrateur de la plateforme.';

export const VALID_RBAC_ROLE_IDS = new Set(INITIAL_ERP_ROLES.map((r) => r.id));

export function isValidRbacRoleId(raw: unknown): raw is string {
  return typeof raw === 'string' && VALID_RBAC_ROLE_IDS.has(raw.trim());
}

export function canManageCompanyUsers(
  claims: Pick<SessionTokenPayload, 'role' | 'rbacRoleId'>
): boolean {
  return claims.role === 'owner' || claims.rbacRoleId === 'role_admin';
}

export function isSuperAdmin(
  subject: { superAdmin?: boolean } | null | undefined
): boolean {
  return Boolean(subject && subject.superAdmin === true);
}

export function getPasswordChangeRequiredBlock(
  session: Pick<ActiveSessionResult, 'user'>
): { status: 403; body: { ok: false; code: string; error: string } } | null {
  if (session.user.mustChangePassword) {
    return {
      status: 403,
      body: {
        ok: false,
        code: PASSWORD_CHANGE_REQUIRED_CODE,
        error: PASSWORD_CHANGE_REQUIRED_ERROR,
      },
    };
  }
  return null;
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
  permissions?: string[];
  mustChangePassword?: boolean;
  superAdmin?: boolean;
  exp: number;
}

const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const DUMMY_PASSWORD_HASH = `${crypto.randomBytes(16).toString('hex')}:${crypto.randomBytes(64).toString('hex')}`;

// In-memory store used when DATABASE_URL is not configured (local/preview)
const memoryUsersByEmail = new Map<string, StoredUserRecord>();
const memoryUsersById = new Map<string, StoredUserRecord>();
const memoryCompaniesById = new Map<string, StoredCompanyRecord>();

let authSchemaPromise: Promise<void> | null = null;
let authSchemaDsn: string | null = null;

function getAuthSecret(): string {
  return process.env.AUTH_SECRET?.trim() || RUNTIME_FALLBACK_SECRET;
}

function getDatabaseUrl(): string {
  const raw = (process.env.DATABASE_URL || '').trim();
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

export function isAuthDatabaseConfigured(): boolean {
  const dsn = getDatabaseUrl();
  return dsn.startsWith('postgres://') || dsn.startsWith('postgresql://');
}

export async function ensureAuthSchema(): Promise<NeonQueryFunction<false, false> | null> {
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
        actif BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE mupikou_companies ADD COLUMN IF NOT EXISTS actif BOOLEAN NOT NULL DEFAULT TRUE`;
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        company_id TEXT NOT NULL REFERENCES mupikou_companies(id),
        role TEXT NOT NULL DEFAULT 'owner',
        rbac_role_id TEXT NOT NULL DEFAULT 'role_sales',
        actif BOOLEAN NOT NULL DEFAULT TRUE,
        super_admin BOOLEAN NOT NULL DEFAULT FALSE,
        doit_changer_mdp BOOLEAN NOT NULL DEFAULT FALSE,
        failed_login_attempts INTEGER NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE mupikou_users ADD COLUMN IF NOT EXISTS super_admin BOOLEAN NOT NULL DEFAULT FALSE`;
    await sql`ALTER TABLE mupikou_users ADD COLUMN IF NOT EXISTS doit_changer_mdp BOOLEAN NOT NULL DEFAULT FALSE`;
    await sql`ALTER TABLE mupikou_users ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0`;
    await sql`ALTER TABLE mupikou_users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ`;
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
    mustChangePassword: Boolean(user.mustChangePassword),
    superAdmin: Boolean(user.superAdmin),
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

function normalizeUserRole(raw: unknown): 'owner' | 'member' {
  return raw === 'member' ? 'member' : 'owner';
}

function normalizeRbacRoleId(raw: unknown, role: 'owner' | 'member'): string {
  if (role === 'owner') return 'role_admin';
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return 'role_sales';
}

export interface ActiveSessionResult {
  claims: SessionTokenPayload;
  user: AuthUserPublic;
}

/**
 * Verifies the session token AND re-reads the user from the database (or in-memory store)
 * so role changes or account deactivation take effect immediately on every API request.
 */
export async function resolveActiveSession(
  headersOrAuthHeader: Record<string, string | string[] | undefined> | string | string[] | undefined
): Promise<ActiveSessionResult | null> {
  const token =
    typeof headersOrAuthHeader === 'object' && headersOrAuthHeader !== null && !Array.isArray(headersOrAuthHeader)
      ? extractSessionToken(headersOrAuthHeader)
      : extractBearerToken(headersOrAuthHeader);
  const tokenClaims = verifySessionToken(token);
  if (!tokenClaims) return null;

  if (isAuthDatabaseConfigured()) {
    try {
      const sql = await ensureAuthSchema();
      if (!sql) return null;
      const rows = (await sql`
        SELECT u.id, u.email, u.name, u.company_id, u.role, u.rbac_role_id, u.actif, u.super_admin, u.doit_changer_mdp, u.created_at,
               c.name AS company_name, c.actif AS company_actif
        FROM mupikou_users u
        JOIN mupikou_companies c ON c.id = u.company_id
        WHERE u.id = ${tokenClaims.sub}
          AND u.company_id = ${tokenClaims.companyId}
        LIMIT 1
      `) as Array<{
        id: string;
        email: string;
        name: string;
        company_id: string;
        role: string;
        rbac_role_id: string | null;
        actif: boolean | null;
        super_admin: boolean | null;
        doit_changer_mdp: boolean | null;
        created_at: string | Date | null;
        company_name: string;
        company_actif: boolean | null;
      }>;
      const row = rows[0];
      if (!row || row.actif === false || row.company_actif === false) {
        return null;
      }
      const role = normalizeUserRole(row.role);
      const rbacRoleId = normalizeRbacRoleId(row.rbac_role_id, role);
      const mustChangePassword = row.doit_changer_mdp === true;
      const superAdmin = row.super_admin === true;
      const roleRecord =
        role === 'owner'
          ? { name: 'Administrateur', permissionIds: [...ALL_PERMISSION_IDS] }
          : await resolveRoleRecordForCompany(row.company_id, rbacRoleId, sql);
      const permissions = role === 'owner' ? [...ALL_PERMISSION_IDS] : roleRecord ? roleRecord.permissionIds : [];
      const publicUser: AuthUserPublic = {
        id: row.id,
        email: row.email,
        name: row.name,
        companyId: row.company_id,
        companyName: row.company_name,
        workspaceId: `ws_${row.company_id}`,
        role,
        rbacRoleId,
        roleName: roleRecord?.name || rbacRoleId,
        permissions,
        actif: true,
        mustChangePassword,
        superAdmin,
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
      };
      const freshClaims: SessionTokenPayload = {
        sub: publicUser.id,
        email: publicUser.email,
        name: publicUser.name,
        companyId: publicUser.companyId,
        companyName: publicUser.companyName,
        workspaceId: publicUser.workspaceId,
        role: publicUser.role,
        rbacRoleId: publicUser.rbacRoleId,
        permissions,
        mustChangePassword,
        superAdmin,
        exp: tokenClaims.exp,
      };
      return { claims: freshClaims, user: publicUser };
    } catch (err) {
      console.error('[auth] resolveActiveSession DB error:', err);
      return null;
    }
  }

  const stored = memoryUsersById.get(tokenClaims.sub);
  if (!stored || stored.companyId !== tokenClaims.companyId || stored.actif === false) {
    return null;
  }
  const company = memoryCompaniesById.get(stored.companyId);
  if (company && company.actif === false) {
    return null;
  }
  const role = normalizeUserRole(stored.role);
  const rbacRoleId = normalizeRbacRoleId(stored.rbacRoleId, role);
  const mustChangePassword = stored.mustChangePassword === true;
  const superAdmin = stored.superAdmin === true;
  const roleRecord =
    role === 'owner'
      ? { name: 'Administrateur', permissionIds: [...ALL_PERMISSION_IDS] }
      : await resolveRoleRecordForCompany(stored.companyId, rbacRoleId);
  const permissions = role === 'owner' ? [...ALL_PERMISSION_IDS] : roleRecord ? roleRecord.permissionIds : [];
  const publicUser: AuthUserPublic = {
    id: stored.id,
    email: stored.email,
    name: stored.name,
    companyId: stored.companyId,
    companyName: company?.name || stored.companyName,
    workspaceId: stored.workspaceId,
    role,
    rbacRoleId,
    roleName: roleRecord?.name || rbacRoleId,
    permissions,
    actif: true,
    mustChangePassword,
    superAdmin,
    createdAt: stored.createdAt,
  };
  const freshClaims: SessionTokenPayload = {
    sub: publicUser.id,
    email: publicUser.email,
    name: publicUser.name,
    companyId: publicUser.companyId,
    companyName: publicUser.companyName,
    workspaceId: publicUser.workspaceId,
    role: publicUser.role,
    rbacRoleId: publicUser.rbacRoleId,
    permissions,
    mustChangePassword,
    superAdmin,
    exp: tokenClaims.exp,
  };
  return { claims: freshClaims, user: publicUser };
}

export async function getAuthSessionInfo(
  headersOrAuthHeader: Record<string, string | string[] | undefined> | string | string[] | undefined,
  preResolved?: ActiveSessionResult | null
) {
  const session = preResolved !== undefined ? preResolved : await resolveActiveSession(headersOrAuthHeader);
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

  const publicUser: AuthUserPublic | null = session ? session.user : null;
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
  const createdAt = new Date().toISOString();
  const publicUser: AuthUserPublic = {
    id: userId,
    email,
    name,
    companyId,
    companyName,
    workspaceId,
    role: 'owner',
    rbacRoleId: 'role_admin',
    roleName: 'Administrateur',
    permissions: [...ALL_PERMISSION_IDS],
    actif: true,
    mustChangePassword: false,
    superAdmin: false,
    createdAt,
  };

  if (isAuthDatabaseConfigured()) {
    const sql = await ensureAuthSchema();
    if (sql) {
      const existing = (await sql`SELECT id FROM mupikou_users WHERE email = ${email} LIMIT 1`) as Array<{ id: string }>;
      if (existing.length > 0) {
        return { ok: false, status: 409, error: 'Un compte existe déjà avec cette adresse e-mail.' };
      }
      await sql`
        INSERT INTO mupikou_companies (id, name, owner_user_id, actif)
        VALUES (${companyId}, ${companyName}, ${userId}, TRUE)
      `;
      await sql`
        INSERT INTO mupikou_users (id, email, name, password_hash, company_id, role, rbac_role_id, actif, super_admin, doit_changer_mdp, failed_login_attempts, locked_until)
        VALUES (${userId}, ${email}, ${name}, ${passwordHash}, ${companyId}, 'owner', 'role_admin', TRUE, FALSE, FALSE, 0, NULL)
      `;
      const token = signSessionToken(publicUser);
      return { ok: true, status: 201, token, user: publicUser };
    }
  }

  if (memoryUsersByEmail.has(email)) {
    return { ok: false, status: 409, error: 'Un compte existe déjà avec cette adresse e-mail.' };
  }
  memoryCompaniesById.set(companyId, {
    id: companyId,
    name: companyName,
    ownerUserId: userId,
    actif: true,
    createdAt,
  });
  const stored: StoredUserRecord = {
    ...publicUser,
    passwordHash,
    actif: true,
    mustChangePassword: false,
    superAdmin: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    createdAt,
  };
  memoryUsersByEmail.set(email, stored);
  memoryUsersById.set(userId, stored);

  const token = signSessionToken(publicUser);
  return { ok: true, status: 201, token, user: publicUser };
}

function getRemainingLockoutMinutes(lockedUntilMs: number, nowMs: number): number {
  return Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 60000));
}

export async function loginCompanyAccount(input: {
  email: unknown;
  password: unknown;
  nowMs?: number;
}): Promise<
  | { ok: true; status: 200; token: string; user: AuthUserPublic }
  | { ok: false; status: 400 | 401 | 403 | 429; code?: string; error: string; retryAfterMinutes?: number }
> {
  const email = validateEmail(input.email);
  const password = validatePassword(input.password);
  if (!email || !password) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      error: 'Veuillez saisir une adresse e-mail valide et un mot de passe (8 caractères minimum).',
    };
  }
  const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();

  if (isAuthDatabaseConfigured()) {
    const sql = await ensureAuthSchema();
    if (sql) {
      const rows = (await sql`
        SELECT u.id, u.email, u.name, u.password_hash, u.company_id, u.role, u.rbac_role_id, u.actif, u.super_admin, u.doit_changer_mdp, u.failed_login_attempts, u.locked_until, u.created_at,
               c.name AS company_name, c.actif AS company_actif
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
        rbac_role_id: string | null;
        actif: boolean | null;
        super_admin: boolean | null;
        doit_changer_mdp: boolean | null;
        failed_login_attempts: number | null;
        locked_until: string | Date | null;
        created_at: string | Date | null;
        company_name: string;
        company_actif: boolean | null;
      }>;

      const row = rows[0];
      if (!row) {
        verifyPassword(password, DUMMY_PASSWORD_HASH);
        return { ok: false, status: 401, code: 'INVALID_CREDENTIALS', error: 'E-mail ou mot de passe incorrect.' };
      }

      const lockedUntilMs = row.locked_until ? new Date(row.locked_until).getTime() : 0;
      if (lockedUntilMs > nowMs) {
        const retryAfterMinutes = getRemainingLockoutMinutes(lockedUntilMs, nowMs);
        return {
          ok: false,
          status: 429,
          code: 'ACCOUNT_LOCKED',
          retryAfterMinutes,
          error: `Trop de tentatives échouées. Veuillez patienter ${retryAfterMinutes} minute(s) avant de réessayer.`,
        };
      }

      const priorAttempts = lockedUntilMs > 0 && lockedUntilMs <= nowMs ? 0 : Math.max(0, row.failed_login_attempts || 0);

      // Always verify password BEFORE revealing whether the account is deactivated
      if (!verifyPassword(password, row.password_hash)) {
        const nextAttempts = priorAttempts + 1;
        if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
          const nextLock = new Date(nowMs + LOGIN_LOCKOUT_MS);
          await sql`
            UPDATE mupikou_users
            SET failed_login_attempts = ${nextAttempts},
                locked_until = ${nextLock.toISOString()}
            WHERE id = ${row.id}
          `;
          return {
            ok: false,
            status: 429,
            code: 'ACCOUNT_LOCKED',
            retryAfterMinutes: 15,
            error: 'Trop de tentatives échouées. Votre compte est temporairement bloqué pendant 15 minutes.',
          };
        }
        await sql`
          UPDATE mupikou_users
          SET failed_login_attempts = ${nextAttempts},
              locked_until = NULL
          WHERE id = ${row.id}
        `;
        return { ok: false, status: 401, code: 'INVALID_CREDENTIALS', error: 'E-mail ou mot de passe incorrect.' };
      }

      // Reset lockout counter once the correct password is provided
      await sql`
        UPDATE mupikou_users
        SET failed_login_attempts = 0,
            locked_until = NULL
        WHERE id = ${row.id}
      `;

      if (row.actif === false) {
        return {
          ok: false,
          status: 403,
          code: 'ACCOUNT_DISABLED',
          error: 'Ce compte est désactivé. Contactez votre administrateur.',
        };
      }
      if (row.company_actif === false) {
        return {
          ok: false,
          status: 403,
          code: COMPANY_SUSPENDED_CODE,
          error: COMPANY_SUSPENDED_ERROR,
        };
      }

      const role = normalizeUserRole(row.role);
      const rbacRoleId = normalizeRbacRoleId(row.rbac_role_id, role);
      const mustChangePassword = row.doit_changer_mdp === true;
      const superAdmin = row.super_admin === true;
      const permissions = await resolvePermissionsForUser(
        { companyId: row.company_id, role, rbacRoleId },
        sql
      );
      const roleRec = role === 'owner' ? null : await resolveRoleRecordForCompany(row.company_id, rbacRoleId, sql);
      const publicUser: AuthUserPublic = {
        id: row.id,
        email: row.email,
        name: row.name,
        companyId: row.company_id,
        companyName: row.company_name,
        workspaceId: `ws_${row.company_id}`,
        role,
        rbacRoleId,
        roleName: role === 'owner' ? 'Administrateur' : roleRec?.name || rbacRoleId,
        permissions,
        actif: true,
        mustChangePassword,
        superAdmin,
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
      };
      return { ok: true, status: 200, token: signSessionToken(publicUser), user: publicUser };
    }
  }

  const stored = memoryUsersByEmail.get(email);
  if (!stored) {
    verifyPassword(password, DUMMY_PASSWORD_HASH);
    return { ok: false, status: 401, code: 'INVALID_CREDENTIALS', error: 'E-mail ou mot de passe incorrect.' };
  }

  const lockedUntilMs = stored.lockedUntil ? new Date(stored.lockedUntil).getTime() : 0;
  if (lockedUntilMs > nowMs) {
    const retryAfterMinutes = getRemainingLockoutMinutes(lockedUntilMs, nowMs);
    return {
      ok: false,
      status: 429,
      code: 'ACCOUNT_LOCKED',
      retryAfterMinutes,
      error: `Trop de tentatives échouées. Veuillez patienter ${retryAfterMinutes} minute(s) avant de réessayer.`,
    };
  }

  const priorAttempts = lockedUntilMs > 0 && lockedUntilMs <= nowMs ? 0 : Math.max(0, stored.failedLoginAttempts || 0);

  // Always verify password BEFORE revealing whether the account is deactivated
  if (!verifyPassword(password, stored.passwordHash)) {
    const nextAttempts = priorAttempts + 1;
    stored.failedLoginAttempts = nextAttempts;
    if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      stored.lockedUntil = new Date(nowMs + LOGIN_LOCKOUT_MS).toISOString();
      saveMemoryUser(stored);
      return {
        ok: false,
        status: 429,
        code: 'ACCOUNT_LOCKED',
        retryAfterMinutes: 15,
        error: 'Trop de tentatives échouées. Votre compte est temporairement bloqué pendant 15 minutes.',
      };
    }
    stored.lockedUntil = null;
    saveMemoryUser(stored);
    return { ok: false, status: 401, code: 'INVALID_CREDENTIALS', error: 'E-mail ou mot de passe incorrect.' };
  }

  stored.failedLoginAttempts = 0;
  stored.lockedUntil = null;
  saveMemoryUser(stored);

  if (stored.actif === false) {
    return {
      ok: false,
      status: 403,
      code: 'ACCOUNT_DISABLED',
      error: 'Ce compte est désactivé. Contactez votre administrateur.',
    };
  }
  const memCompany = memoryCompaniesById.get(stored.companyId);
  if (memCompany && memCompany.actif === false) {
    return {
      ok: false,
      status: 403,
      code: COMPANY_SUSPENDED_CODE,
      error: COMPANY_SUSPENDED_ERROR,
    };
  }

  const role = normalizeUserRole(stored.role);
  const rbacRoleId = normalizeRbacRoleId(stored.rbacRoleId, role);
  const mustChangePassword = stored.mustChangePassword === true;
  const superAdmin = stored.superAdmin === true;
  const permissions = await resolvePermissionsForUser({
    companyId: stored.companyId,
    role,
    rbacRoleId,
  });
  const roleRec = role === 'owner' ? null : await resolveRoleRecordForCompany(stored.companyId, rbacRoleId);
  const publicUser: AuthUserPublic = {
    id: stored.id,
    email: stored.email,
    name: stored.name,
    companyId: stored.companyId,
    companyName: memCompany?.name || stored.companyName,
    workspaceId: stored.workspaceId,
    role,
    rbacRoleId,
    roleName: role === 'owner' ? 'Administrateur' : roleRec?.name || rbacRoleId,
    permissions,
    actif: true,
    mustChangePassword,
    superAdmin,
    createdAt: stored.createdAt,
  };
  return { ok: true, status: 200, token: signSessionToken(publicUser), user: publicUser };
}

export async function updateAccountPassword(
  claims: SessionTokenPayload,
  input: {
    currentPassword: unknown;
    newPassword: unknown;
    confirmPassword: unknown;
  }
): Promise<
  | { ok: true; status: 200; token: string; user: AuthUserPublic }
  | { ok: false; status: 400 | 401 | 403 | 404; code: string; error: string }
> {
  const currentPassword = typeof input.currentPassword === 'string' ? input.currentPassword : '';
  if (!currentPassword) {
    return { ok: false, status: 400, code: 'CURRENT_PASSWORD_REQUIRED', error: 'L’ancien mot de passe est requis.' };
  }
  const newPassword = validatePassword(input.newPassword);
  if (!newPassword) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_NEW_PASSWORD',
      error: 'Le nouveau mot de passe doit contenir entre 8 et 128 caractères.',
    };
  }
  const confirmPassword = typeof input.confirmPassword === 'string' ? input.confirmPassword : '';
  if (confirmPassword !== newPassword) {
    return {
      ok: false,
      status: 400,
      code: 'PASSWORD_MISMATCH',
      error: 'Les deux nouveaux mots de passe ne correspondent pas.',
    };
  }
  if (newPassword === currentPassword) {
    return {
      ok: false,
      status: 400,
      code: 'SAME_PASSWORD',
      error: 'Le nouveau mot de passe doit être différent de l’ancien.',
    };
  }

  const newHash = hashPassword(newPassword);

  if (isAuthDatabaseConfigured()) {
    const sql = await ensureAuthSchema();
    if (sql) {
      const rows = (await sql`
        SELECT u.id, u.email, u.name, u.password_hash, u.company_id, u.role, u.rbac_role_id, u.actif, u.super_admin, u.created_at,
               c.name AS company_name, c.actif AS company_actif
        FROM mupikou_users u
        JOIN mupikou_companies c ON c.id = u.company_id
        WHERE u.id = ${claims.sub} AND u.company_id = ${claims.companyId}
        LIMIT 1
      `) as Array<{
        id: string;
        email: string;
        name: string;
        password_hash: string;
        company_id: string;
        role: string;
        rbac_role_id: string | null;
        actif: boolean | null;
        super_admin: boolean | null;
        created_at: string | Date | null;
        company_name: string;
        company_actif: boolean | null;
      }>;
      const row = rows[0];
      if (!row) {
        return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Compte introuvable.' };
      }
      if (row.actif === false) {
        return {
          ok: false,
          status: 403,
          code: 'ACCOUNT_DISABLED',
          error: 'Ce compte est désactivé. Contactez votre administrateur.',
        };
      }
      if (row.company_actif === false) {
        return {
          ok: false,
          status: 403,
          code: COMPANY_SUSPENDED_CODE,
          error: COMPANY_SUSPENDED_ERROR,
        };
      }
      if (!verifyPassword(currentPassword, row.password_hash)) {
        return { ok: false, status: 401, code: 'INVALID_CURRENT_PASSWORD', error: 'L’ancien mot de passe est incorrect.' };
      }

      await sql`
        UPDATE mupikou_users
        SET password_hash = ${newHash},
            doit_changer_mdp = FALSE,
            failed_login_attempts = 0,
            locked_until = NULL
        WHERE id = ${claims.sub} AND company_id = ${claims.companyId}
      `;

      const role = normalizeUserRole(row.role);
      const rbacRoleId = normalizeRbacRoleId(row.rbac_role_id, role);
      const superAdmin = row.super_admin === true;
      const permissions = await resolvePermissionsForUser({ companyId: row.company_id, role, rbacRoleId }, sql);
      const roleRec = role === 'owner' ? null : await resolveRoleRecordForCompany(row.company_id, rbacRoleId, sql);
      const publicUser: AuthUserPublic = {
        id: row.id,
        email: row.email,
        name: row.name,
        companyId: row.company_id,
        companyName: row.company_name,
        workspaceId: `ws_${row.company_id}`,
        role,
        rbacRoleId,
        roleName: role === 'owner' ? 'Administrateur' : roleRec?.name || rbacRoleId,
        permissions,
        actif: true,
        mustChangePassword: false,
        superAdmin,
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
      };
      return { ok: true, status: 200, token: signSessionToken(publicUser), user: publicUser };
    }
  }

  const existing = memoryUsersById.get(claims.sub);
  if (!existing || existing.companyId !== claims.companyId) {
    return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Compte introuvable.' };
  }
  if (existing.actif === false) {
    return {
      ok: false,
      status: 403,
      code: 'ACCOUNT_DISABLED',
      error: 'Ce compte est désactivé. Contactez votre administrateur.',
    };
  }
  const existingCompany = memoryCompaniesById.get(existing.companyId);
  if (existingCompany && existingCompany.actif === false) {
    return {
      ok: false,
      status: 403,
      code: COMPANY_SUSPENDED_CODE,
      error: COMPANY_SUSPENDED_ERROR,
    };
  }
  if (!verifyPassword(currentPassword, existing.passwordHash)) {
    return { ok: false, status: 401, code: 'INVALID_CURRENT_PASSWORD', error: 'L’ancien mot de passe est incorrect.' };
  }

  existing.passwordHash = newHash;
  existing.mustChangePassword = false;
  existing.failedLoginAttempts = 0;
  existing.lockedUntil = null;
  saveMemoryUser(existing);

  const role = normalizeUserRole(existing.role);
  const rbacRoleId = normalizeRbacRoleId(existing.rbacRoleId, role);
  const superAdmin = existing.superAdmin === true;
  const permissions = await resolvePermissionsForUser({
    companyId: existing.companyId,
    role,
    rbacRoleId,
  });
  const roleRec = role === 'owner' ? null : await resolveRoleRecordForCompany(existing.companyId, rbacRoleId);
  const publicUser: AuthUserPublic = {
    id: existing.id,
    email: existing.email,
    name: existing.name,
    companyId: existing.companyId,
    companyName: existingCompany?.name || existing.companyName,
    workspaceId: existing.workspaceId,
    role,
    rbacRoleId,
    roleName: role === 'owner' ? 'Administrateur' : roleRec?.name || rbacRoleId,
    permissions,
    actif: true,
    mustChangePassword: false,
    superAdmin,
    createdAt: existing.createdAt,
  };
  return { ok: true, status: 200, token: signSessionToken(publicUser), user: publicUser };
}

export function listMemoryUsersByCompany(companyId: string): StoredUserRecord[] {
  const results: StoredUserRecord[] = [];
  for (const user of memoryUsersById.values()) {
    if (user.companyId === companyId) {
      results.push(user);
    }
  }
  return results.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function getMemoryUserById(userId: string): StoredUserRecord | undefined {
  return memoryUsersById.get(userId);
}

export function getMemoryUserByEmail(email: string): StoredUserRecord | undefined {
  return memoryUsersByEmail.get(email);
}

export function saveMemoryUser(record: StoredUserRecord): void {
  memoryUsersByEmail.set(record.email, record);
  memoryUsersById.set(record.id, record);
}

export function saveMemoryCompany(record: StoredCompanyRecord): void {
  memoryCompaniesById.set(record.id, record);
}

export function getMemoryCompanyById(companyId: string): StoredCompanyRecord | undefined {
  return memoryCompaniesById.get(companyId);
}

export function listMemoryCompanies(): StoredCompanyRecord[] {
  return Array.from(memoryCompaniesById.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function clearMemoryAuthForTests(): void {
  memoryUsersByEmail.clear();
  memoryUsersById.clear();
  memoryCompaniesById.clear();
}
