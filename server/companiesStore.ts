import crypto from 'node:crypto';
import {
  ensureAuthSchema,
  getMemoryCompanyById,
  getMemoryUserByEmail,
  hashPassword,
  isAuthDatabaseConfigured,
  isSuperAdmin,
  listMemoryCompanies,
  listMemoryUsersByCompany,
  sanitizeDisplayText,
  saveMemoryCompany,
  saveMemoryUser,
  validateEmail,
  validatePassword,
  type SessionTokenPayload,
} from './auth.ts';

export interface CompanySummaryRecord {
  id: string;
  name: string;
  actif: boolean;
  ownerUserId: string;
  ownerName: string;
  ownerEmail: string;
  userCount: number;
  createdAt: string;
  isCurrentUserCompany: boolean;
}

type CompaniesStoreResult<T> =
  | { ok: true; status: 200 | 201; data: T }
  | { ok: false; status: 400 | 403 | 404 | 409 | 500; code: string; error: string };

function forbiddenSuperAdmin(): CompaniesStoreResult<never> {
  return {
    ok: false,
    status: 403,
    code: 'FORBIDDEN',
    error: 'Accès refusé : réservé au super administrateur de la plateforme.',
  };
}

export async function listCompanies(
  claims: SessionTokenPayload
): Promise<CompaniesStoreResult<{ items: CompanySummaryRecord[]; databaseConfigured: boolean }>> {
  if (!isSuperAdmin(claims)) {
    return forbiddenSuperAdmin();
  }

  if (isAuthDatabaseConfigured()) {
    try {
      const sql = await ensureAuthSchema();
      if (!sql) {
        return { ok: true, status: 200, data: { items: [], databaseConfigured: false } };
      }
      const rows = (await sql`
        SELECT
          c.id,
          c.name,
          COALESCE(c.actif, TRUE) AS actif,
          c.owner_user_id,
          c.created_at,
          COALESCE(o.name, '') AS owner_name,
          COALESCE(o.email, '') AS owner_email,
          COUNT(u.id)::int AS user_count
        FROM mupikou_companies c
        LEFT JOIN mupikou_users o ON o.id = c.owner_user_id
        LEFT JOIN mupikou_users u ON u.company_id = c.id
        GROUP BY c.id, c.name, c.actif, c.owner_user_id, c.created_at, o.name, o.email
        ORDER BY c.created_at DESC
      `) as Array<{
        id: string;
        name: string;
        actif: boolean;
        owner_user_id: string;
        created_at: string | Date;
        owner_name: string;
        owner_email: string;
        user_count: number;
      }>;

      const items: CompanySummaryRecord[] = rows.map((row) => ({
        id: row.id,
        name: row.name,
        actif: row.actif !== false,
        ownerUserId: row.owner_user_id,
        ownerName: row.owner_name,
        ownerEmail: row.owner_email,
        userCount: Number(row.user_count || 0),
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
        isCurrentUserCompany: row.id === claims.companyId,
      }));

      return { ok: true, status: 200, data: { items, databaseConfigured: true } };
    } catch (err) {
      console.error('[companiesStore] listCompanies error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de charger la liste des entreprises.',
      };
    }
  }

  const items: CompanySummaryRecord[] = listMemoryCompanies().map((company) => {
    const members = listMemoryUsersByCompany(company.id);
    const owner = members.find((m) => m.id === company.ownerUserId) || members.find((m) => m.role === 'owner');
    return {
      id: company.id,
      name: company.name,
      actif: company.actif !== false,
      ownerUserId: company.ownerUserId,
      ownerName: owner?.name || '',
      ownerEmail: owner?.email || '',
      userCount: members.length,
      createdAt: company.createdAt,
      isCurrentUserCompany: company.id === claims.companyId,
    };
  });

  return { ok: true, status: 200, data: { items, databaseConfigured: false } };
}

export async function createCompanyWithOwner(
  claims: SessionTokenPayload,
  input: Record<string, unknown>
): Promise<CompaniesStoreResult<{ item: CompanySummaryRecord }>> {
  if (!isSuperAdmin(claims)) {
    return forbiddenSuperAdmin();
  }

  const companyName = sanitizeDisplayText(input.companyName ?? input.name);
  if (companyName.length < 2) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_COMPANY_NAME',
      error: 'Nom de l’entreprise requis (2 caractères minimum).',
    };
  }

  const ownerName = sanitizeDisplayText(input.ownerName ?? input.adminName);
  if (ownerName.length < 2) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_OWNER_NAME',
      error: 'Nom de l’administrateur requis (2 caractères minimum).',
    };
  }

  const ownerEmail = validateEmail(input.ownerEmail ?? input.adminEmail ?? input.email);
  if (!ownerEmail) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_EMAIL',
      error: 'Adresse e-mail valide requise pour l’administrateur.',
    };
  }

  const temporaryPassword = validatePassword(
    input.temporaryPassword ?? input.password ?? input.adminPassword
  );
  if (!temporaryPassword) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PASSWORD',
      error: 'Mot de passe temporaire requis (8 à 128 caractères).',
    };
  }

  const companyId = `comp_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const ownerUserId = `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const workspaceId = `ws_${companyId}`;
  const passwordHash = hashPassword(temporaryPassword);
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
        SELECT id FROM mupikou_users WHERE email = ${ownerEmail} LIMIT 1
      `) as Array<{ id: string }>;
      if (existing.length > 0) {
        return {
          ok: false,
          status: 409,
          code: 'EMAIL_EXISTS',
          error: 'Un compte existe déjà avec cette adresse e-mail.',
        };
      }

      // Single atomic transaction: create company + initial owner (super_admin=FALSE, doit_changer_mdp=TRUE)
      await sql.transaction((txn) => [
        txn`
          INSERT INTO mupikou_companies (id, name, owner_user_id, actif)
          VALUES (${companyId}, ${companyName}, ${ownerUserId}, TRUE)
        `,
        txn`
          INSERT INTO mupikou_users (
            id, email, name, password_hash, company_id,
            role, rbac_role_id, actif, super_admin, doit_changer_mdp,
            failed_login_attempts, locked_until
          )
          VALUES (
            ${ownerUserId}, ${ownerEmail}, ${ownerName}, ${passwordHash}, ${companyId},
            'owner', 'role_admin', TRUE, FALSE, TRUE,
            0, NULL
          )
        `,
      ]);

      return {
        ok: true,
        status: 201,
        data: {
          item: {
            id: companyId,
            name: companyName,
            actif: true,
            ownerUserId,
            ownerName,
            ownerEmail,
            userCount: 1,
            createdAt,
            isCurrentUserCompany: false,
          },
        },
      };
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
      console.error('[companiesStore] createCompanyWithOwner error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de créer l’entreprise et son administrateur.',
      };
    }
  }

  if (getMemoryUserByEmail(ownerEmail)) {
    return {
      ok: false,
      status: 409,
      code: 'EMAIL_EXISTS',
      error: 'Un compte existe déjà avec cette adresse e-mail.',
    };
  }

  saveMemoryCompany({
    id: companyId,
    name: companyName,
    ownerUserId,
    actif: true,
    createdAt,
  });
  saveMemoryUser({
    id: ownerUserId,
    email: ownerEmail,
    name: ownerName,
    companyId,
    companyName,
    workspaceId,
    role: 'owner',
    rbacRoleId: 'role_admin',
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
        id: companyId,
        name: companyName,
        actif: true,
        ownerUserId,
        ownerName,
        ownerEmail,
        userCount: 1,
        createdAt,
        isCurrentUserCompany: false,
      },
    },
  };
}

export async function setCompanyActiveStatus(
  claims: SessionTokenPayload,
  companyIdRaw: unknown,
  actifRaw: unknown
): Promise<CompaniesStoreResult<{ item: CompanySummaryRecord }>> {
  if (!isSuperAdmin(claims)) {
    return forbiddenSuperAdmin();
  }

  const companyId = typeof companyIdRaw === 'string' ? companyIdRaw.trim() : '';
  if (!companyId) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_COMPANY_ID',
      error: 'Identifiant d’entreprise requis.',
    };
  }

  if (typeof actifRaw !== 'boolean') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_STATUS',
      error: 'Le champ actif doit être un booléen.',
    };
  }

  if (companyId === claims.companyId && actifRaw === false) {
    return {
      ok: false,
      status: 400,
      code: 'CANNOT_SUSPEND_OWN_COMPANY',
      error: 'Vous ne pouvez pas suspendre votre propre entreprise.',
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
      const updated = (await sql`
        UPDATE mupikou_companies
        SET actif = ${actifRaw}
        WHERE id = ${companyId}
        RETURNING id, name, COALESCE(actif, TRUE) AS actif, owner_user_id, created_at
      `) as Array<{
        id: string;
        name: string;
        actif: boolean;
        owner_user_id: string;
        created_at: string | Date;
      }>;
      if (updated.length === 0) {
        return {
          ok: false,
          status: 404,
          code: 'NOT_FOUND',
          error: 'Entreprise introuvable.',
        };
      }
      const row = updated[0];
      const metaRows = (await sql`
        SELECT
          COALESCE(o.name, '') AS owner_name,
          COALESCE(o.email, '') AS owner_email,
          (SELECT COUNT(*)::int FROM mupikou_users u WHERE u.company_id = ${companyId}) AS user_count
        FROM mupikou_companies c
        LEFT JOIN mupikou_users o ON o.id = c.owner_user_id
        WHERE c.id = ${companyId}
        LIMIT 1
      `) as Array<{ owner_name: string; owner_email: string; user_count: number }>;
      const meta = metaRows[0];

      return {
        ok: true,
        status: 200,
        data: {
          item: {
            id: row.id,
            name: row.name,
            actif: row.actif !== false,
            ownerUserId: row.owner_user_id,
            ownerName: meta?.owner_name || '',
            ownerEmail: meta?.owner_email || '',
            userCount: Number(meta?.user_count || 0),
            createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
            isCurrentUserCompany: row.id === claims.companyId,
          },
        },
      };
    } catch (err) {
      console.error('[companiesStore] setCompanyActiveStatus error:', err);
      return {
        ok: false,
        status: 500,
        code: 'DATABASE_ERROR',
        error: 'Impossible de mettre à jour le statut de cette entreprise.',
      };
    }
  }

  const company = getMemoryCompanyById(companyId);
  if (!company) {
    return {
      ok: false,
      status: 404,
      code: 'NOT_FOUND',
      error: 'Entreprise introuvable.',
    };
  }
  company.actif = actifRaw;
  saveMemoryCompany(company);

  const members = listMemoryUsersByCompany(company.id);
  const owner = members.find((m) => m.id === company.ownerUserId) || members.find((m) => m.role === 'owner');
  return {
    ok: true,
    status: 200,
    data: {
      item: {
        id: company.id,
        name: company.name,
        actif: company.actif !== false,
        ownerUserId: company.ownerUserId,
        ownerName: owner?.name || '',
        ownerEmail: owner?.email || '',
        userCount: members.length,
        createdAt: company.createdAt,
        isCurrentUserCompany: company.id === claims.companyId,
      },
    },
  };
}
