import crypto from 'node:crypto';
import {
  canManageCompanyUsers,
  ensureAuthSchema,
  getMemoryUserByEmail,
  getMemoryUserById,
  hashPassword,
  isAuthDatabaseConfigured,
  listMemoryUsersByCompany,
  sanitizeDisplayText,
  saveMemoryUser,
  validateEmail,
  validatePassword,
  type AuthUserPublic,
  type SessionTokenPayload,
} from './auth.ts';
import { isValidRoleIdForCompany } from './rolesStore.ts';

export interface CompanyUserRecord {
  id: string;
  email: string;
  name: string;
  companyId: string;
  role: 'owner' | 'member';
  rbacRoleId: string;
  actif: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

type UsersStoreResult<T> =
  | { ok: true; status: 200 | 201; data: T }
  | { ok: false; status: 400 | 403 | 404 | 409 | 500; code: string; error: string };

function mapDbUserRow(row: {
  id: string;
  email: string;
  name: string;
  company_id: string;
  role: string;
  rbac_role_id: string | null;
  actif: boolean | null;
  doit_changer_mdp?: boolean | null;
  created_at: string | Date | null;
}): CompanyUserRecord {
  const role: 'owner' | 'member' = row.role === 'member' ? 'member' : 'owner';
  const rbacRoleId =
    role === 'owner'
      ? 'role_admin'
      : typeof row.rbac_role_id === 'string' && row.rbac_role_id.trim().length > 0
        ? row.rbac_role_id.trim()
        : 'role_sales';
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    companyId: row.company_id,
    role,
    rbacRoleId,
    actif: row.actif !== false,
    mustChangePassword: row.doit_changer_mdp === true,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
  };
}

function mapMemoryUser(
  u: AuthUserPublic & { actif: boolean; mustChangePassword?: boolean; createdAt: string }
): CompanyUserRecord {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    companyId: u.companyId,
    role: u.role,
    rbacRoleId: u.role === 'owner' ? 'role_admin' : u.rbacRoleId,
    actif: u.actif !== false,
    mustChangePassword: u.mustChangePassword === true,
    createdAt: u.createdAt,
  };
}

function forbiddenManageUsers(): UsersStoreResult<never> {
  return {
    ok: false,
    status: 403,
    code: 'FORBIDDEN',
    error: 'Accès refusé : réservé au propriétaire ou au rôle Administrateur.',
  };
}

export async function listCompanyUsers(
  claims: SessionTokenPayload
): Promise<UsersStoreResult<{ items: CompanyUserRecord[]; databaseConfigured: boolean }>> {
  if (!canManageCompanyUsers(claims)) {
    return forbiddenManageUsers();
  }

  if (isAuthDatabaseConfigured()) {
    try {
      const sql = await ensureAuthSchema();
      if (!sql) {
        return {
          ok: true,
          status: 200,
          data: { items: [], databaseConfigured: false },
        };
      }
      const rows = (await sql`
        SELECT id, email, name, company_id, role, rbac_role_id, actif, doit_changer_mdp, created_at
        FROM mupikou_users
        WHERE company_id = ${claims.companyId}
        ORDER BY (CASE WHEN role = 'owner' THEN 0 ELSE 1 END), created_at ASC
      `) as Array<{
        id: string;
        email: string;
        name: string;
        company_id: string;
        role: string;
        rbac_role_id: string | null;
        actif: boolean | null;
        doit_changer_mdp: boolean | null;
        created_at: string | Date | null;
      }>;
      return {
        ok: true,
        status: 200,
        data: { items: rows.map(mapDbUserRow), databaseConfigured: true },
      };
    } catch (err) {
      console.error('[usersStore] listCompanyUsers error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de charger la liste des utilisateurs depuis Neon.',
      };
    }
  }

  const memUsers = listMemoryUsersByCompany(claims.companyId)
    .map(mapMemoryUser)
    .sort((a, b) => (a.role === b.role ? a.createdAt.localeCompare(b.createdAt) : a.role === 'owner' ? -1 : 1));
  return {
    ok: true,
    status: 200,
    data: { items: memUsers, databaseConfigured: false },
  };
}

export interface CompanyMemberDirectoryItem {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'member';
  rbacRoleId: string;
  actif: boolean;
  createdAt: string;
}

/**
 * Safe read-only directory of the caller's company users (mupikou_users).
 * NEVER selects or returns password_hash, password, failed_attempts, locked_until, super_admin, or doit_changer_mdp.
 */
export async function listCompanyMembersDirectory(
  claims: SessionTokenPayload
): Promise<UsersStoreResult<{ items: CompanyMemberDirectoryItem[]; databaseConfigured: boolean }>> {
  const isPrivileged = claims.role === 'owner' || claims.rbacRoleId === 'role_admin';
  const perms = Array.isArray(claims.permissions) ? claims.permissions : [];
  if (!isPrivileged && !perms.includes('dashboard:read') && !perms.includes('admin:read') && !perms.includes('support:read')) {
    return {
      ok: false,
      status: 403,
      code: 'PERMISSION_DENIED',
      error: 'Permission insuffisante pour consulter les membres de l’entreprise.',
    };
  }

  if (isAuthDatabaseConfigured()) {
    try {
      const sql = await ensureAuthSchema();
      if (!sql) {
        return { ok: true, status: 200, data: { items: [], databaseConfigured: false } };
      }
      const rows = (await sql`
        SELECT id, email, name, role, rbac_role_id, actif, created_at
        FROM mupikou_users
        WHERE company_id = ${claims.companyId}
        ORDER BY (CASE WHEN role = 'owner' THEN 0 ELSE 1 END), name ASC
      `) as Array<{
        id: string;
        email: string;
        name: string;
        role: string;
        rbac_role_id: string | null;
        actif: boolean | null;
        created_at: string | Date | null;
      }>;
      return {
        ok: true,
        status: 200,
        data: {
          items: rows.map((row) => ({
            id: String(row.id),
            email: String(row.email),
            name: String(row.name),
            role: row.role === 'member' ? 'member' : 'owner',
            rbacRoleId: row.role === 'owner' ? 'role_admin' : String(row.rbac_role_id || 'role_sales'),
            actif: row.actif !== false,
            createdAt: row.created_at ? new Date(row.created_at).toISOString() : '',
          })),
          databaseConfigured: true,
        },
      };
    } catch (err) {
      console.error('[usersStore] listCompanyMembersDirectory error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de charger les membres depuis Neon.',
      };
    }
  }

  const memUsers = listMemoryUsersByCompany(claims.companyId)
    .map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      rbacRoleId: u.role === 'owner' ? 'role_admin' : u.rbacRoleId,
      actif: u.actif !== false,
      createdAt: u.createdAt,
    }))
    .sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name, 'fr') : a.role === 'owner' ? -1 : 1));
  return {
    ok: true,
    status: 200,
    data: { items: memUsers, databaseConfigured: false },
  };
}

export async function createCompanyMember(
  claims: SessionTokenPayload,
  input: Record<string, unknown>
): Promise<UsersStoreResult<{ item: CompanyUserRecord }>> {
  if (!canManageCompanyUsers(claims)) {
    return forbiddenManageUsers();
  }

  const email = validateEmail(input.email);
  if (!email) {
    return { ok: false, status: 400, code: 'INVALID_EMAIL', error: 'Adresse e-mail valide requise.' };
  }

  const name = sanitizeDisplayText(input.name);
  if (name.length < 2) {
    return { ok: false, status: 400, code: 'INVALID_NAME', error: 'Nom complet requis (2 caractères minimum).' };
  }

  const password = validatePassword(input.password);
  if (!password) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PASSWORD',
      error: 'Mot de passe temporaire requis (8 à 128 caractères).',
    };
  }

  const rawRoleId = input.rbacRoleId ?? input.rbac_role_id;
  if (!(await isValidRoleIdForCompany(claims.companyId, rawRoleId))) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_ROLE',
      error: 'Rôle RBAC invalide. Sélectionnez un rôle système ou un rôle personnalisé de votre entreprise.',
    };
  }
  const rbacRoleId = (rawRoleId as string).trim();

  const userId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const passwordHash = hashPassword(password);
  const createdAt = new Date().toISOString();

  if (isAuthDatabaseConfigured()) {
    try {
      const sql = await ensureAuthSchema();
      if (!sql) {
        return {
          ok: false,
          status: 500,
          code: 'DATABASE_ERROR',
          error: 'Base de données indisponible.',
        };
      }
      const existing = (await sql`
        SELECT id FROM mupikou_users WHERE email = ${email} LIMIT 1
      `) as Array<{ id: string }>;
      if (existing.length > 0) {
        return {
          ok: false,
          status: 409,
          code: 'EMAIL_EXISTS',
          error: 'Un compte existe déjà avec cette adresse e-mail.',
        };
      }

      const inserted = (await sql`
        INSERT INTO mupikou_users (id, email, name, password_hash, company_id, role, rbac_role_id, actif, super_admin, doit_changer_mdp, failed_login_attempts, locked_until)
        VALUES (${userId}, ${email}, ${name}, ${passwordHash}, ${claims.companyId}, 'member', ${rbacRoleId}, TRUE, FALSE, TRUE, 0, NULL)
        RETURNING id, email, name, company_id, role, rbac_role_id, actif, doit_changer_mdp, created_at
      `) as Array<{
        id: string;
        email: string;
        name: string;
        company_id: string;
        role: string;
        rbac_role_id: string | null;
        actif: boolean | null;
        doit_changer_mdp: boolean | null;
        created_at: string | Date | null;
      }>;

      return { ok: true, status: 201, data: { item: mapDbUserRow(inserted[0]) } };
    } catch (err) {
      const pgCode = (err as { code?: string })?.code;
      if (pgCode === '23505') {
        return {
          ok: false,
          status: 409,
          code: 'EMAIL_EXISTS',
          error: 'Un compte existe déjà avec cette adresse e-mail.',
        };
      }
      console.error('[usersStore] createCompanyMember error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de créer cet utilisateur dans Neon.',
      };
    }
  }

  if (getMemoryUserByEmail(email)) {
    return {
      ok: false,
      status: 409,
      code: 'EMAIL_EXISTS',
      error: 'Un compte existe déjà avec cette adresse e-mail.',
    };
  }

  saveMemoryUser({
    id: userId,
    email,
    name,
    companyId: claims.companyId,
    companyName: claims.companyName,
    workspaceId: claims.workspaceId,
    role: 'member',
    rbacRoleId,
    actif: true,
    mustChangePassword: true,
    superAdmin: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    passwordHash,
    createdAt,
  });

  return {
    ok: true,
    status: 201,
    data: {
      item: {
        id: userId,
        email,
        name,
        companyId: claims.companyId,
        role: 'member',
        rbacRoleId,
        actif: true,
        mustChangePassword: true,
        createdAt,
      },
    },
  };
}

export async function updateCompanyMember(
  claims: SessionTokenPayload,
  targetUserIdRaw: unknown,
  input: Record<string, unknown>
): Promise<UsersStoreResult<{ item: CompanyUserRecord }>> {
  if (!canManageCompanyUsers(claims)) {
    return forbiddenManageUsers();
  }

  const targetUserId = typeof targetUserIdRaw === 'string' ? targetUserIdRaw.trim() : '';
  if (!targetUserId) {
    return { ok: false, status: 400, code: 'INVALID_USER_ID', error: 'Identifiant utilisateur requis.' };
  }

  const hasRoleChange = 'rbacRoleId' in input || 'rbac_role_id' in input;
  const hasActifChange = 'actif' in input;
  const hasPasswordReset = 'password' in input || 'newPassword' in input;

  if (!hasRoleChange && !hasActifChange && !hasPasswordReset) {
    return {
      ok: false,
      status: 400,
      code: 'NO_CHANGES',
      error: 'Aucune modification fournie (rôle, statut actif ou mot de passe).',
    };
  }

  let nextRoleId: string | undefined;
  if (hasRoleChange) {
    const rawRole = input.rbacRoleId ?? input.rbac_role_id;
    if (!(await isValidRoleIdForCompany(claims.companyId, rawRole))) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_ROLE',
        error: 'Rôle RBAC invalide. Sélectionnez un rôle système ou un rôle personnalisé de votre entreprise.',
      };
    }
    nextRoleId = (rawRole as string).trim();
  }

  let nextActif: boolean | undefined;
  if (hasActifChange) {
    if (typeof input.actif !== 'boolean') {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_STATUS',
        error: 'Le champ actif doit être un booléen.',
      };
    }
    nextActif = input.actif;
  }

  let nextPasswordHash: string | undefined;
  if (hasPasswordReset) {
    const rawPassword = input.password ?? input.newPassword;
    const validPassword = validatePassword(rawPassword);
    if (!validPassword) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_PASSWORD',
        error: 'Le mot de passe temporaire doit contenir entre 8 et 128 caractères.',
      };
    }
    nextPasswordHash = hashPassword(validPassword);
  }

  if (targetUserId === claims.sub && nextActif === false) {
    return {
      ok: false,
      status: 400,
      code: 'SELF_DEACTIVATE',
      error: 'Vous ne pouvez pas désactiver votre propre compte.',
    };
  }

  if (isAuthDatabaseConfigured()) {
    try {
      const sql = await ensureAuthSchema();
      if (!sql) {
        return {
          ok: false,
          status: 500,
          code: 'DATABASE_ERROR',
          error: 'Base de données indisponible.',
        };
      }
      const existingRows = (await sql`
        SELECT id, email, name, company_id, role, rbac_role_id, actif, super_admin, doit_changer_mdp, created_at
        FROM mupikou_users
        WHERE id = ${targetUserId}
          AND company_id = ${claims.companyId}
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
      }>;

      const target = existingRows[0];
      if (!target) {
        return {
          ok: false,
          status: 404,
          code: 'NOT_FOUND',
          error: 'Utilisateur introuvable dans votre entreprise.',
        };
      }
      if (target.role === 'owner' || target.super_admin === true) {
        return {
          ok: false,
          status: 403,
          code: target.super_admin === true ? 'SUPER_ADMIN_PROTECTED' : 'OWNER_PROTECTED',
          error: target.super_admin === true
            ? 'Le compte super administrateur ne peut pas être modifié.'
            : 'Le propriétaire ne peut pas être modifié ni désactivé.',
        };
      }

      const finalRoleId =
        nextRoleId ??
        (typeof target.rbac_role_id === 'string' && target.rbac_role_id.trim().length > 0
          ? target.rbac_role_id.trim()
          : 'role_sales');
      const finalActif = nextActif !== undefined ? nextActif : target.actif !== false;

      const updatedRows = nextPasswordHash
        ? ((await sql`
            UPDATE mupikou_users
            SET rbac_role_id = ${finalRoleId},
                actif = ${finalActif},
                password_hash = ${nextPasswordHash},
                doit_changer_mdp = TRUE,
                failed_login_attempts = 0,
                locked_until = NULL
            WHERE id = ${targetUserId}
              AND company_id = ${claims.companyId}
              AND role <> 'owner'
              AND COALESCE(super_admin, FALSE) = FALSE
            RETURNING id, email, name, company_id, role, rbac_role_id, actif, doit_changer_mdp, created_at
          `) as Array<{
            id: string;
            email: string;
            name: string;
            company_id: string;
            role: string;
            rbac_role_id: string | null;
            actif: boolean | null;
            doit_changer_mdp: boolean | null;
            created_at: string | Date | null;
          }>)
        : ((await sql`
            UPDATE mupikou_users
            SET rbac_role_id = ${finalRoleId},
                actif = ${finalActif}
            WHERE id = ${targetUserId}
              AND company_id = ${claims.companyId}
              AND role <> 'owner'
              AND COALESCE(super_admin, FALSE) = FALSE
            RETURNING id, email, name, company_id, role, rbac_role_id, actif, doit_changer_mdp, created_at
          `) as Array<{
            id: string;
            email: string;
            name: string;
            company_id: string;
            role: string;
            rbac_role_id: string | null;
            actif: boolean | null;
            doit_changer_mdp: boolean | null;
            created_at: string | Date | null;
          }>);

      if (updatedRows.length === 0) {
        return {
          ok: false,
          status: 403,
          code: 'OWNER_PROTECTED',
          error: 'Modification refusée sur ce compte.',
        };
      }
      return { ok: true, status: 200, data: { item: mapDbUserRow(updatedRows[0]) } };
    } catch (err) {
      console.error('[usersStore] updateCompanyMember error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de mettre à jour cet utilisateur dans Neon.',
      };
    }
  }

  const target = getMemoryUserById(targetUserId);
  if (!target || target.companyId !== claims.companyId) {
    return {
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      error: 'Utilisateur introuvable dans votre entreprise.',
    };
  }
  if (target.role === 'owner' || target.superAdmin === true) {
    return {
      ok: false,
      status: 403,
      code: target.superAdmin === true ? 'SUPER_ADMIN_PROTECTED' : 'OWNER_PROTECTED',
      error: target.superAdmin === true
        ? 'Le compte super administrateur ne peut pas être modifié.'
        : 'Le propriétaire ne peut pas être modifié ni désactivé.',
    };
  }

  if (nextRoleId !== undefined) target.rbacRoleId = nextRoleId;
  if (nextActif !== undefined) target.actif = nextActif;
  if (nextPasswordHash !== undefined) {
    target.passwordHash = nextPasswordHash;
    target.mustChangePassword = true;
    target.failedLoginAttempts = 0;
    target.lockedUntil = null;
  }
  saveMemoryUser(target);

  return { ok: true, status: 200, data: { item: mapMemoryUser(target) } };
}
