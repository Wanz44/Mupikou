import crypto from 'node:crypto';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import {
  ALL_PERMISSION_IDS,
  INITIAL_ERP_ROLES,
  hasPermissionId,
  isValidPermissionId,
} from '../src/utils/rbac.ts';
import type { SessionTokenPayload } from './auth.ts';

export interface CompanyRoleRecord {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  isLocked: boolean;
  savedInDb: boolean;
  permissionIds: string[];
  updatedAt: string | null;
}

type RolesStoreResult<T> =
  | { ok: true; status: 200 | 201; data: T }
  | { ok: false; status: 400 | 403 | 404 | 409 | 500; code: string; error: string };

interface MemoryRoleEntry {
  id: string;
  companyId: string;
  name: string;
  description: string;
  permissionIds: string[];
  updatedAt: string;
}

// In-memory store used when DATABASE_URL is not configured (local preview / unit tests)
const memoryRolesByCompany = new Map<string, Map<string, MemoryRoleEntry>>();

let rolesSchemaPromise: Promise<void> | null = null;
let rolesSchemaDsn: string | null = null;

function getRolesDatabaseUrl(): string {
  const raw = (process.env.DATABASE_URL || '').trim();
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

export function isRolesDatabaseConfigured(): boolean {
  const dsn = getRolesDatabaseUrl();
  return dsn.startsWith('postgres://') || dsn.startsWith('postgresql://');
}

export async function ensureRolesSchema(): Promise<NeonQueryFunction<false, false> | null> {
  const dsn = getRolesDatabaseUrl();
  if (!isRolesDatabaseConfigured()) return null;

  const sql = neon(dsn);
  if (rolesSchemaPromise && rolesSchemaDsn === dsn) {
    await rolesSchemaPromise;
    return sql;
  }

  rolesSchemaDsn = dsn;
  rolesSchemaPromise = (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_roles (
        id TEXT NOT NULL,
        company_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (company_id, id)
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_role_permissions (
        company_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        permission_id TEXT NOT NULL,
        PRIMARY KEY (company_id, role_id, permission_id)
      )
    `;
  })().catch((err) => {
    rolesSchemaPromise = null;
    throw err;
  });

  await rolesSchemaPromise;
  return sql;
}

function getMemoryCompanyRoles(companyId: string): Map<string, MemoryRoleEntry> {
  let map = memoryRolesByCompany.get(companyId);
  if (!map) {
    map = new Map<string, MemoryRoleEntry>();
    memoryRolesByCompany.set(companyId, map);
  }
  return map;
}

function isSystemRoleId(roleId: string): boolean {
  return INITIAL_ERP_ROLES.some((r) => r.id === roleId);
}

function canManageCompanyRoles(claims: Pick<SessionTokenPayload, 'role' | 'rbacRoleId'>): boolean {
  return claims.role === 'owner' || claims.rbacRoleId === 'role_admin';
}

function forbiddenManageRoles(): RolesStoreResult<never> {
  return {
    ok: false,
    status: 403,
    code: 'FORBIDDEN',
    error: 'Accès refusé : la gestion des rôles est réservée au propriétaire ou au rôle Administrateur.',
  };
}

function sanitizeRoleName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 80);
  return trimmed.length >= 2 ? trimmed : null;
}

function sanitizeRoleDescription(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 240);
}

function validatePermissionIdsInput(
  raw: unknown
): { ok: true; permissionIds: string[] } | { ok: false; status: 400; code: string; error: string } {
  if (!Array.isArray(raw)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PERMISSIONS',
      error: 'permissionIds doit être un tableau d’identifiants de permissions.',
    };
  }
  const unique = new Set<string>();
  for (const item of raw) {
    if (!isValidPermissionId(item)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PERMISSION_ID',
        error: `Permission invalide : « ${String(item)} » n’existe pas dans ALL_PERMISSION_IDS.`,
      };
    }
    unique.add(item);
  }
  return { ok: true, permissionIds: Array.from(unique) };
}

function makeCustomRoleId(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24) || 'custom';
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  return `role_${slug}_${suffix}`;
}

/**
 * Single source of truth for resolving a role's permissions for a company.
 * - `role_admin` always holds ALL_PERMISSION_IDS.
 * - If a role EXISTS in `mupikou_roles` (or memory store), its exact stored permissions are returned
 *   with NO fallback to defaults — even when empty ([] = zero access).
 * - Only if a role has NOT been persisted yet in the DB does it read the initial preset.
 */
export async function resolveRoleRecordForCompany(
  companyId: string,
  roleId: string,
  providedSql?: NeonQueryFunction<false, false> | null
): Promise<CompanyRoleRecord | null> {
  const cleanRoleId = (roleId || '').trim();
  if (!cleanRoleId) return null;

  if (cleanRoleId === 'role_admin') {
    const preset = INITIAL_ERP_ROLES.find((r) => r.id === 'role_admin')!;
    return {
      id: 'role_admin',
      name: preset.name,
      description: preset.descriptionFr,
      isSystem: true,
      isLocked: true,
      savedInDb: true,
      permissionIds: [...ALL_PERMISSION_IDS],
      updatedAt: null,
    };
  }

  if (isRolesDatabaseConfigured() || providedSql) {
    const sql = providedSql ?? (await ensureRolesSchema());
    if (sql) {
      const roleRows = (await sql`
        SELECT id, name, description, updated_at
        FROM mupikou_roles
        WHERE company_id = ${companyId}
          AND id = ${cleanRoleId}
        LIMIT 1
      `) as Array<{ id: string; name: string; description: string | null; updated_at: string | Date | null }>;

      if (roleRows.length > 0) {
        const permRows = (await sql`
          SELECT permission_id
          FROM mupikou_role_permissions
          WHERE company_id = ${companyId}
            AND role_id = ${cleanRoleId}
        `) as Array<{ permission_id: string }>;
        const validPerms = permRows
          .map((p) => p.permission_id)
          .filter((p) => isValidPermissionId(p));
        const r = roleRows[0];
        return {
          id: r.id,
          name: r.name,
          description: r.description || '',
          isSystem: isSystemRoleId(r.id),
          isLocked: false,
          savedInDb: true,
          permissionIds: Array.from(new Set(validPerms)),
          updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
        };
      }
    }
  } else {
    const mem = memoryRolesByCompany.get(companyId)?.get(cleanRoleId);
    if (mem) {
      return {
        id: mem.id,
        name: mem.name,
        description: mem.description,
        isSystem: isSystemRoleId(mem.id),
        isLocked: false,
        savedInDb: true,
        permissionIds: mem.permissionIds.filter((p) => isValidPermissionId(p)),
        updatedAt: mem.updatedAt,
      };
    }
  }

  const preset = INITIAL_ERP_ROLES.find((r) => r.id === cleanRoleId);
  if (!preset) return null;
  return {
    id: preset.id,
    name: preset.name,
    description: preset.descriptionFr,
    isSystem: true,
    isLocked: false,
    savedInDb: false,
    permissionIds: [...preset.permissionIds],
    updatedAt: null,
  };
}

/**
 * Resolves the exact list of permission IDs held by a user.
 * A saved role with 0 permissions returns [] (no fallback to default preset permissions).
 */
export async function resolvePermissionsForUser(
  user: { companyId: string; role: 'owner' | 'member'; rbacRoleId?: string },
  providedSql?: NeonQueryFunction<false, false> | null
): Promise<string[]> {
  if (user.role === 'owner' || user.rbacRoleId === 'role_admin') {
    return [...ALL_PERMISSION_IDS];
  }
  const roleRecord = await resolveRoleRecordForCompany(
    user.companyId,
    user.rbacRoleId || 'role_sales',
    providedSql
  );
  return roleRecord ? roleRecord.permissionIds : [];
}

/**
 * Single server-side permission check used across all APIs.
 */
export async function checkUserHasPermission(
  claims: Pick<SessionTokenPayload, 'companyId' | 'role' | 'rbacRoleId' | 'permissions'>,
  permissionId: string,
  providedSql?: NeonQueryFunction<false, false> | null
): Promise<boolean> {
  if (claims.role === 'owner' || claims.rbacRoleId === 'role_admin') {
    return true;
  }
  if (Array.isArray(claims.permissions)) {
    return hasPermissionId(claims.permissions, permissionId);
  }
  const perms = await resolvePermissionsForUser(claims, providedSql);
  return hasPermissionId(perms, permissionId);
}

/**
 * Checks whether a role ID is valid for a company (either an INITIAL_ERP_ROLES preset
 * or a custom role saved in `mupikou_roles` for that company).
 */
export async function isValidRoleIdForCompany(
  companyId: string,
  rawRoleId: unknown
): Promise<boolean> {
  if (typeof rawRoleId !== 'string') return false;
  const roleId = rawRoleId.trim();
  if (!roleId) return false;
  if (INITIAL_ERP_ROLES.some((r) => r.id === roleId)) return true;

  if (isRolesDatabaseConfigured()) {
    const sql = await ensureRolesSchema();
    if (!sql) return false;
    const rows = (await sql`
      SELECT id
      FROM mupikou_roles
      WHERE company_id = ${companyId}
        AND id = ${roleId}
      LIMIT 1
    `) as Array<{ id: string }>;
    return rows.length > 0;
  }

  return Boolean(memoryRolesByCompany.get(companyId)?.has(roleId));
}

export async function listCompanyRoles(
  claims: SessionTokenPayload
): Promise<RolesStoreResult<{ items: CompanyRoleRecord[]; databaseConfigured: boolean }>> {
  if (!canManageCompanyRoles(claims)) {
    return forbiddenManageRoles();
  }

  const byId = new Map<string, CompanyRoleRecord>();
  for (const preset of INITIAL_ERP_ROLES) {
    byId.set(preset.id, {
      id: preset.id,
      name: preset.name,
      description: preset.descriptionFr,
      isSystem: true,
      isLocked: preset.id === 'role_admin',
      savedInDb: preset.id === 'role_admin',
      permissionIds: preset.id === 'role_admin' ? [...ALL_PERMISSION_IDS] : [...preset.permissionIds],
      updatedAt: null,
    });
  }

  if (isRolesDatabaseConfigured()) {
    try {
      const sql = await ensureRolesSchema();
      if (!sql) {
        return { ok: true, status: 200, data: { items: Array.from(byId.values()), databaseConfigured: false } };
      }

      const roleRows = (await sql`
        SELECT id, name, description, updated_at
        FROM mupikou_roles
        WHERE company_id = ${claims.companyId}
        ORDER BY name ASC
      `) as Array<{ id: string; name: string; description: string | null; updated_at: string | Date | null }>;

      const permRows = (await sql`
        SELECT role_id, permission_id
        FROM mupikou_role_permissions
        WHERE company_id = ${claims.companyId}
      `) as Array<{ role_id: string; permission_id: string }>;

      const permsByRole = new Map<string, Set<string>>();
      for (const row of permRows) {
        if (!isValidPermissionId(row.permission_id)) continue;
        let set = permsByRole.get(row.role_id);
        if (!set) {
          set = new Set<string>();
          permsByRole.set(row.role_id, set);
        }
        set.add(row.permission_id);
      }

      for (const row of roleRows) {
        if (row.id === 'role_admin') continue; // role_admin is immutable with all permissions
        const perms = Array.from(permsByRole.get(row.id) || []);
        byId.set(row.id, {
          id: row.id,
          name: row.name,
          description: row.description || '',
          isSystem: isSystemRoleId(row.id),
          isLocked: false,
          savedInDb: true,
          permissionIds: perms, // Can be [] — zero fallback!
          updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
        });
      }

      return { ok: true, status: 200, data: { items: Array.from(byId.values()), databaseConfigured: true } };
    } catch (err) {
      console.error('[rolesStore] listCompanyRoles error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de charger les rôles depuis Neon PostgreSQL.',
      };
    }
  }

  const memMap = memoryRolesByCompany.get(claims.companyId);
  if (memMap) {
    for (const entry of memMap.values()) {
      if (entry.id === 'role_admin') continue;
      byId.set(entry.id, {
        id: entry.id,
        name: entry.name,
        description: entry.description,
        isSystem: isSystemRoleId(entry.id),
        isLocked: false,
        savedInDb: true,
        permissionIds: [...entry.permissionIds],
        updatedAt: entry.updatedAt,
      });
    }
  }

  return { ok: true, status: 200, data: { items: Array.from(byId.values()), databaseConfigured: false } };
}

export async function createCompanyRole(
  claims: SessionTokenPayload,
  input: Record<string, unknown>
): Promise<RolesStoreResult<{ item: CompanyRoleRecord }>> {
  if (!canManageCompanyRoles(claims)) {
    return forbiddenManageRoles();
  }

  const name = sanitizeRoleName(input.name);
  if (!name) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_NAME',
      error: 'Nom du rôle requis (2 à 80 caractères).',
    };
  }
  const description = sanitizeRoleDescription(input.description ?? input.descriptionFr);

  const permCheck = validatePermissionIdsInput(input.permissionIds ?? []);
  if (!permCheck.ok) return permCheck;

  const callerPerms = new Set(
    Array.isArray(claims.permissions)
      ? claims.permissions
      : await resolvePermissionsForUser(claims)
  );
  for (const pid of permCheck.permissionIds) {
    if (!hasPermissionId(callerPerms, pid)) {
      return {
        ok: false,
        status: 403,
        code: 'PERMISSION_ESCALATION',
        error: `Impossible d’accorder la permission « ${pid} » que vous ne possédez pas.`,
      };
    }
  }

  const roleId = makeCustomRoleId(name);
  const updatedAt = new Date().toISOString();

  if (isRolesDatabaseConfigured()) {
    try {
      const sql = await ensureRolesSchema();
      if (!sql) {
        return { ok: false, status: 500, code: 'DATABASE_ERROR', error: 'Base de données indisponible.' };
      }
      await sql.transaction((txn) => [
        txn`
          INSERT INTO mupikou_roles (id, company_id, name, description, updated_at)
          VALUES (${roleId}, ${claims.companyId}, ${name}, ${description}, NOW())
        `,
        ...permCheck.permissionIds.map(
          (pid) => txn`
            INSERT INTO mupikou_role_permissions (company_id, role_id, permission_id)
            VALUES (${claims.companyId}, ${roleId}, ${pid})
            ON CONFLICT (company_id, role_id, permission_id) DO NOTHING
          `
        ),
      ]);

      return {
        ok: true,
        status: 201,
        data: {
          item: {
            id: roleId,
            name,
            description,
            isSystem: false,
            isLocked: false,
            savedInDb: true,
            permissionIds: permCheck.permissionIds,
            updatedAt,
          },
        },
      };
    } catch (err) {
      console.error('[rolesStore] createCompanyRole error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de créer ce rôle dans Neon PostgreSQL.',
      };
    }
  }

  getMemoryCompanyRoles(claims.companyId).set(roleId, {
    id: roleId,
    companyId: claims.companyId,
    name,
    description,
    permissionIds: permCheck.permissionIds,
    updatedAt,
  });

  return {
    ok: true,
    status: 201,
    data: {
      item: {
        id: roleId,
        name,
        description,
        isSystem: false,
        isLocked: false,
        savedInDb: true,
        permissionIds: permCheck.permissionIds,
        updatedAt,
      },
    },
  };
}

export async function updateCompanyRole(
  claims: SessionTokenPayload,
  roleIdRaw: unknown,
  input: Record<string, unknown>
): Promise<RolesStoreResult<{ item: CompanyRoleRecord }>> {
  if (!canManageCompanyRoles(claims)) {
    return forbiddenManageRoles();
  }

  const roleId = typeof roleIdRaw === 'string' ? roleIdRaw.trim() : '';
  if (!roleId) {
    return { ok: false, status: 400, code: 'INVALID_ROLE_ID', error: 'Identifiant du rôle requis.' };
  }

  if (roleId === 'role_admin') {
    return {
      ok: false,
      status: 403,
      code: 'ROLE_LOCKED',
      error: 'Le rôle Administrateur (role_admin) ne peut pas être modifié.',
    };
  }

  const existing = await resolveRoleRecordForCompany(claims.companyId, roleId);
  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      error: 'Rôle introuvable dans votre entreprise.',
    };
  }

  const name = 'name' in input ? sanitizeRoleName(input.name) : existing.name;
  if (!name) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_NAME',
      error: 'Nom du rôle requis (2 à 80 caractères).',
    };
  }
  const description =
    'description' in input || 'descriptionFr' in input
      ? sanitizeRoleDescription(input.description ?? input.descriptionFr)
      : existing.description;

  let nextPermissionIds = existing.permissionIds;
  const replacePermissions = 'permissionIds' in input;
  if (replacePermissions) {
    const permCheck = validatePermissionIdsInput(input.permissionIds);
    if (!permCheck.ok) return permCheck;

    const callerPerms = new Set(
      Array.isArray(claims.permissions)
        ? claims.permissions
        : await resolvePermissionsForUser(claims)
    );
    for (const pid of permCheck.permissionIds) {
      if (!hasPermissionId(callerPerms, pid)) {
        return {
          ok: false,
          status: 403,
          code: 'PERMISSION_ESCALATION',
          error: `Impossible d’accorder la permission « ${pid} » que vous ne possédez pas.`,
        };
      }
    }
    nextPermissionIds = permCheck.permissionIds;
  }

  const updatedAt = new Date().toISOString();

  if (isRolesDatabaseConfigured()) {
    try {
      const sql = await ensureRolesSchema();
      if (!sql) {
        return { ok: false, status: 500, code: 'DATABASE_ERROR', error: 'Base de données indisponible.' };
      }

      // Atomic transaction: upsert role metadata AND replace all role permissions
      await sql.transaction((txn) => {
        const queries = [
          txn`
            INSERT INTO mupikou_roles (id, company_id, name, description, updated_at)
            VALUES (${roleId}, ${claims.companyId}, ${name}, ${description}, NOW())
            ON CONFLICT (company_id, id) DO UPDATE
            SET name = EXCLUDED.name,
                description = EXCLUDED.description,
                updated_at = NOW()
          `,
        ];
        if (replacePermissions) {
          queries.push(
            txn`
              DELETE FROM mupikou_role_permissions
              WHERE company_id = ${claims.companyId}
                AND role_id = ${roleId}
            `
          );
          for (const pid of nextPermissionIds) {
            queries.push(
              txn`
                INSERT INTO mupikou_role_permissions (company_id, role_id, permission_id)
                VALUES (${claims.companyId}, ${roleId}, ${pid})
                ON CONFLICT (company_id, role_id, permission_id) DO NOTHING
              `
            );
          }
        }
        return queries;
      });

      return {
        ok: true,
        status: 200,
        data: {
          item: {
            id: roleId,
            name,
            description,
            isSystem: existing.isSystem,
            isLocked: false,
            savedInDb: true,
            permissionIds: nextPermissionIds,
            updatedAt,
          },
        },
      };
    } catch (err) {
      console.error('[rolesStore] updateCompanyRole error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de mettre à jour ce rôle dans Neon PostgreSQL.',
      };
    }
  }

  getMemoryCompanyRoles(claims.companyId).set(roleId, {
    id: roleId,
    companyId: claims.companyId,
    name,
    description,
    permissionIds: [...nextPermissionIds],
    updatedAt,
  });

  return {
    ok: true,
    status: 200,
    data: {
      item: {
        id: roleId,
        name,
        description,
        isSystem: existing.isSystem,
        isLocked: false,
        savedInDb: true,
        permissionIds: [...nextPermissionIds],
        updatedAt,
      },
    },
  };
}

export async function deleteCompanyRole(
  claims: SessionTokenPayload,
  roleIdRaw: unknown,
  countAssignedUsers?: (companyId: string, roleId: string) => Promise<number>
): Promise<RolesStoreResult<{ deletedId: string }>> {
  if (!canManageCompanyRoles(claims)) {
    return forbiddenManageRoles();
  }

  const roleId = typeof roleIdRaw === 'string' ? roleIdRaw.trim() : '';
  if (!roleId) {
    return { ok: false, status: 400, code: 'INVALID_ROLE_ID', error: 'Identifiant du rôle requis.' };
  }
  if (roleId === 'role_admin' || isSystemRoleId(roleId)) {
    return {
      ok: false,
      status: 403,
      code: 'ROLE_LOCKED',
      error: 'Les rôles système intégrés ne peuvent pas être supprimés.',
    };
  }

  if (countAssignedUsers) {
    const assigned = await countAssignedUsers(claims.companyId, roleId);
    if (assigned > 0) {
      return {
        ok: false,
        status: 409,
        code: 'ROLE_IN_USE',
        error: `Impossible de supprimer ce rôle : ${assigned} utilisateur(s) y sont encore affectés.`,
      };
    }
  }

  if (isRolesDatabaseConfigured()) {
    try {
      const sql = await ensureRolesSchema();
      if (!sql) {
        return { ok: false, status: 500, code: 'DATABASE_ERROR', error: 'Base de données indisponible.' };
      }

      const assignedRows = (await sql`
        SELECT COUNT(*)::int AS cnt
        FROM mupikou_users
        WHERE company_id = ${claims.companyId}
          AND rbac_role_id = ${roleId}
      `) as Array<{ cnt: number }>;
      if ((assignedRows[0]?.cnt || 0) > 0) {
        return {
          ok: false,
          status: 409,
          code: 'ROLE_IN_USE',
          error: `Impossible de supprimer ce rôle : ${assignedRows[0].cnt} utilisateur(s) y sont encore affectés.`,
        };
      }

      const existingRows = (await sql`
        SELECT id FROM mupikou_roles
        WHERE company_id = ${claims.companyId}
          AND id = ${roleId}
        LIMIT 1
      `) as Array<{ id: string }>;
      if (existingRows.length === 0) {
        return {
          ok: false,
          status: 404,
          code: 'NOT_FOUND',
          error: 'Rôle introuvable dans votre entreprise.',
        };
      }

      await sql.transaction((txn) => [
        txn`
          DELETE FROM mupikou_role_permissions
          WHERE company_id = ${claims.companyId}
            AND role_id = ${roleId}
        `,
        txn`
          DELETE FROM mupikou_roles
          WHERE company_id = ${claims.companyId}
            AND id = ${roleId}
        `,
      ]);

      return { ok: true, status: 200, data: { deletedId: roleId } };
    } catch (err) {
      console.error('[rolesStore] deleteCompanyRole error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de supprimer ce rôle dans Neon PostgreSQL.',
      };
    }
  }

  const memMap = memoryRolesByCompany.get(claims.companyId);
  if (!memMap || !memMap.has(roleId)) {
    return {
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      error: 'Rôle introuvable dans votre entreprise.',
    };
  }
  memMap.delete(roleId);
  return { ok: true, status: 200, data: { deletedId: roleId } };
}

export function clearMemoryRolesForTests(): void {
  memoryRolesByCompany.clear();
}
