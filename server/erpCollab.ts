import type { SessionTokenPayload } from './auth.ts';
import {
  ERP_RESOURCES,
  ERP_SYSTEM_COLUMNS,
  buildAuditInsertQuery,
  checkErpPermission,
  coerceColumnValue,
  generateIdForColumn,
  getDefaultAdapter,
  hasRequiredColumns,
  isBooleanColumn,
  isJsonColumn,
  isTextColumn,
  loadErpSchema,
  mapPgError,
  pickFirstExistingColumn,
  quoteIdent,
  resolveTableForResource,
  serializeColumnsForClient,
  stripCompanyId,
  type ErpColumnMeta,
  type ErpListParams,
  type ErpQuerySpec,
  type ErpResult,
  type ErpTableMeta,
} from './erpStore.ts';

function parsePositiveInt(raw: unknown, fallback: number, min = 1, max = 100): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function normalizeId(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw).trim();
}

function matchesUser(value: unknown, claims: SessionTokenPayload): boolean {
  const s = normalizeId(value);
  if (!s) return false;
  if (s === claims.sub) return true;
  if (claims.email && s.toLowerCase() === claims.email.trim().toLowerCase()) return true;
  return false;
}

/**
 * Parses a channel member list stored as JSON array, Postgres array literal,
 * JavaScript array, or comma/semicolon-separated string.
 */
export function parseMemberList(raw: unknown): string[] {
  if (raw === null || raw === undefined || raw === '') return [];
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(raw.map((item) => normalizeId(item)).filter((item) => item.length > 0))
    );
  }
  const str = String(raw).trim();
  if (!str) return [];

  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return Array.from(
          new Set(parsed.map((item) => normalizeId(item)).filter((item) => item.length > 0))
        );
      }
    } catch {
      // Fallback below
    }
  }

  if (str.startsWith('{') && str.endsWith('}')) {
    const inner = str.slice(1, -1).trim();
    if (!inner) return [];
    const parts = inner.split(',').map((part) => {
      const t = part.trim();
      if (t.startsWith('"') && t.endsWith('"')) {
        return t.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\').trim();
      }
      return t;
    });
    return Array.from(new Set(parts.filter((item) => item.length > 0 && item.toUpperCase() !== 'NULL')));
  }

  return Array.from(
    new Set(
      str
        .split(/[,;]+/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    )
  );
}

function formatMembersForColumn(col: ErpColumnMeta, members: string[]): string {
  const unique = Array.from(new Set(members.map((m) => m.trim()).filter(Boolean)));
  if (isJsonColumn(col)) {
    return JSON.stringify(unique);
  }
  if (col.dataType === 'array' || col.udtName.startsWith('_')) {
    const escaped = unique.map((m) => `"${m.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
    return `{${escaped.join(',')}}`;
  }
  return unique.join(',');
}

// ============================================================================
// CHAT / MESSAGES (erp.messages)
// Règle stricte : un message n'est lisible que par son expéditeur,
// son destinataire ou les membres du canal (y compris pour owner / admin).
// ============================================================================

export interface MessageColumnMapping {
  sender: string | null;
  recipient: string | null;
  members: string | null;
  channel: string | null;
  content: string | null;
  read: string | null;
}

export function resolveMessageColumns(table: ErpTableMeta): MessageColumnMapping {
  return {
    sender:
      pickFirstExistingColumn(table, [
        'expediteur_id',
        'sender_id',
        'auteur_id',
        'user_id',
        'from_user_id',
        'emetteur_id',
        'expediteur',
      ])?.name ?? null,
    recipient:
      pickFirstExistingColumn(table, [
        'destinataire_id',
        'recipient_id',
        'receiver_id',
        'to_user_id',
        'cible_id',
        'destinataire',
      ])?.name ?? null,
    members:
      pickFirstExistingColumn(table, [
        'membres_canal',
        'channel_members',
        'participants',
        'membres',
        'destinataires',
        'canal_membres',
      ])?.name ?? null,
    channel:
      pickFirstExistingColumn(table, [
        'canal',
        'channel',
        'salon',
        'conversation_id',
        'conversation',
      ])?.name ?? null,
    content:
      pickFirstExistingColumn(table, [
        'contenu',
        'content',
        'message',
        'texte',
        'body',
      ])?.name ?? null,
    read:
      pickFirstExistingColumn(table, ['lu', 'est_lu', 'is_read', 'read'])?.name ?? null,
  };
}

/**
 * Strict message access check: ONLY sender, recipient, or channel member.
 * Owners and administrators are NOT exempted.
 */
export function isUserAllowedToAccessMessage(
  row: Record<string, unknown>,
  claims: SessionTokenPayload,
  mapping: MessageColumnMapping
): boolean {
  if (mapping.sender && matchesUser(row[mapping.sender], claims)) {
    return true;
  }
  if (mapping.recipient && matchesUser(row[mapping.recipient], claims)) {
    return true;
  }
  if (mapping.members) {
    const members = parseMemberList(row[mapping.members]);
    if (members.some((m) => matchesUser(m, claims))) {
      return true;
    }
  }
  return false;
}

function isMessageSender(
  row: Record<string, unknown>,
  claims: SessionTokenPayload,
  mapping: MessageColumnMapping
): boolean {
  return Boolean(mapping.sender && matchesUser(row[mapping.sender], claims));
}

export interface MessagesListResponse {
  resource: 'messages';
  labelFr: string;
  table: string;
  readOnly: boolean;
  columns: ReturnType<typeof serializeColumnsForClient>;
  columnMapping: MessageColumnMapping;
  items: Array<Record<string, unknown>>;
  total: number;
  page: number;
  pageSize: number;
}

export async function listMessages(
  claims: SessionTokenPayload,
  params: ErpListParams = {}
): Promise<ErpResult<MessagesListResponse>> {
  const resource = ERP_RESOURCES.messages;
  const perm = await checkErpPermission(claims, resource, 'read');
  if (!perm.ok) return perm;

  const conn = getDefaultAdapter();
  if (!conn) {
    return {
      ok: false,
      status: 503,
      code: 'DB_NOT_CONFIGURED',
      error: 'Base de données Neon non configurée (DATABASE_URL manquant).',
    };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: 'La table correspondant aux messages est introuvable dans le schéma "erp".',
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }

    const mapping = resolveMessageColumns(table);
    const selectCols = table.columns
      .filter((c) => c.name !== 'company_id')
      .map((c) => quoteIdent(c.name))
      .join(', ');
    const orderCol = table.columnMap.has('created_at')
      ? quoteIdent('created_at')
      : quoteIdent('id');

    const requestedId = normalizeId(params.id);
    if (requestedId) {
      const singleRows = await conn.adapter.query(
        `SELECT ${selectCols}
         FROM "erp".${quoteIdent(table.name)}
         WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2
         LIMIT 1`,
        [claims.companyId, requestedId]
      );
      if (singleRows.length === 0) {
        return {
          ok: false,
          status: 404,
          code: 'NOT_FOUND',
          error: 'Message introuvable dans votre entreprise.',
        };
      }
      const row = singleRows[0];
      if (!isUserAllowedToAccessMessage(row, claims, mapping)) {
        return {
          ok: false,
          status: 403,
          code: 'MESSAGE_ACCESS_DENIED',
          error: 'Accès refusé : un message est visible uniquement par son expéditeur, son destinataire ou les membres du canal.',
        };
      }
      return {
        ok: true,
        status: 200,
        data: {
          resource: 'messages',
          labelFr: resource.labelFr,
          table: table.name,
          readOnly: false,
          columns: serializeColumnsForClient(table),
          columnMapping: mapping,
          items: [row],
          total: 1,
          page: 1,
          pageSize: 1,
        },
      };
    }

    const whereParts: string[] = [`${quoteIdent('company_id')} = $1`];
    const queryParams: unknown[] = [claims.companyId];
    const q = (params.q || '').trim();
    if (q) {
      const textCols = table.columns.filter((c) => c.name !== 'company_id' && isTextColumn(c));
      if (textCols.length > 0) {
        queryParams.push(`%${q}%`);
        const pIdx = queryParams.length;
        whereParts.push(
          `(${textCols.map((c) => `COALESCE(${quoteIdent(c.name)}::text, '') ILIKE $${pIdx}`).join(' OR ')})`
        );
      }
    }

    const allCompanyRows = await conn.adapter.query(
      `SELECT ${selectCols}
       FROM "erp".${quoteIdent(table.name)}
       WHERE ${whereParts.join(' AND ')}
       ORDER BY ${orderCol} DESC`,
      queryParams
    );

    // Filter strictly in server memory so JSON/array/text member formats are all handled reliably
    const authorizedRows = allCompanyRows.filter((row) =>
      isUserAllowedToAccessMessage(row, claims, mapping)
    );

    const page = parsePositiveInt(params.page, 1, 1, 10_000);
    const pageSize = parsePositiveInt(params.pageSize, 50, 1, 100);
    const offset = (page - 1) * pageSize;
    const pagedItems = authorizedRows.slice(offset, offset + pageSize);

    return {
      ok: true,
      status: 200,
      data: {
        resource: 'messages',
        labelFr: resource.labelFr,
        table: table.name,
        readOnly: false,
        columns: serializeColumnsForClient(table),
        columnMapping: mapping,
        items: pagedItems,
        total: authorizedRows.length,
        page,
        pageSize,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function createMessage(
  claims: SessionTokenPayload,
  payload: Record<string, unknown>
): Promise<ErpResult<{ resource: 'messages'; table: string; item: Record<string, unknown> }>> {
  const resource = ERP_RESOURCES.messages;
  const perm = await checkErpPermission(claims, resource, 'create');
  if (!perm.ok) return perm;

  const conn = getDefaultAdapter();
  if (!conn) {
    return {
      ok: false,
      status: 503,
      code: 'DB_NOT_CONFIGURED',
      error: 'Base de données Neon non configurée (DATABASE_URL manquant).',
    };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: 'La table correspondant aux messages est introuvable dans le schéma "erp".',
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }
    const auditTable = tables.get('journal_audit');
    if (!auditTable) {
      return {
        ok: false,
        status: 503,
        code: 'AUDIT_TABLE_MISSING',
        error: 'La table erp.journal_audit est introuvable. Envoi annulé pour préserver la traçabilité.',
      };
    }

    const mapping = resolveMessageColumns(table);
    const rawFields =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;

    const recipientVal = mapping.recipient ? normalizeId(rawFields[mapping.recipient]) : '';
    const rawMembersInput = mapping.members ? rawFields[mapping.members] : undefined;
    const membersList = parseMemberList(rawMembersInput);
    const channelVal = mapping.channel ? normalizeId(rawFields[mapping.channel]) : '';

    if (mapping.recipient || mapping.members) {
      if (!recipientVal && membersList.length === 0) {
        return {
          ok: false,
          status: 400,
          code: 'RECIPIENT_REQUIRED',
          error: 'Veuillez indiquer un destinataire ou les membres du canal pour envoyer ce message.',
        };
      }
    }

    if (mapping.content) {
      const textVal = normalizeId(rawFields[mapping.content]);
      if (!textVal) {
        return {
          ok: false,
          status: 400,
          code: 'CONTENT_REQUIRED',
          error: 'Le contenu du message ne peut pas être vide.',
        };
      }
    }

    const insertCols: string[] = [];
    const insertPlaceholders: string[] = [];
    const insertParams: unknown[] = [];
    const pushInsert = (colName: string, value: unknown) => {
      insertCols.push(quoteIdent(colName));
      insertParams.push(value);
      insertPlaceholders.push(`$${insertParams.length}`);
    };

    const idCol = table.columnMap.get('id')!;
    const generatedId = generateIdForColumn(idCol, 'MSG');
    const explicitId = generatedId.auto ? null : generatedId.value;
    if (explicitId !== null) {
      pushInsert('id', explicitId);
    }
    pushInsert('company_id', claims.companyId);

    for (const col of table.columns) {
      if (ERP_SYSTEM_COLUMNS.has(col.name)) continue;

      // Always force sender from verified server session — never trust browser
      if (mapping.sender && col.name === mapping.sender) {
        pushInsert(col.name, claims.sub);
        continue;
      }

      // Always ensure sender is part of channel members when members are provided
      if (mapping.members && col.name === mapping.members) {
        if (membersList.length > 0 || (channelVal && !recipientVal)) {
          const finalMembers = Array.from(new Set([claims.sub, ...membersList]));
          pushInsert(col.name, formatMembersForColumn(col, finalMembers));
        } else if (Object.prototype.hasOwnProperty.call(rawFields, col.name)) {
          pushInsert(col.name, col.isNullable ? null : formatMembersForColumn(col, [claims.sub]));
        }
        continue;
      }

      if (mapping.read && col.name === mapping.read && !Object.prototype.hasOwnProperty.call(rawFields, col.name)) {
        if (isBooleanColumn(col)) {
          pushInsert(col.name, false);
        }
        continue;
      }

      const hasProp = Object.prototype.hasOwnProperty.call(rawFields, col.name);
      if (!hasProp) {
        if (!col.isNullable && !col.hasDefault && !col.isIdentity) {
          return {
            ok: false,
            status: 400,
            code: 'VALIDATION_ERROR',
            error: `Le champ obligatoire « ${col.name} » est manquant.`,
          };
        }
        continue;
      }

      const coerced = coerceColumnValue(col, rawFields[col.name]);
      if (!coerced.ok) {
        return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: coerced.error };
      }
      pushInsert(col.name, coerced.value);
    }

    const insertSql = `INSERT INTO "erp".${quoteIdent(table.name)} (${insertCols.join(', ')}) VALUES (${insertPlaceholders.join(', ')}) RETURNING *`;
    // Do not copy private message body into audit log
    const auditMeta: Record<string, unknown> = {
      canal: channelVal || null,
      destinataire: recipientVal || null,
      membres_count: membersList.length > 0 ? new Set([claims.sub, ...membersList]).size : 0,
    };

    if (explicitId !== null) {
      const auditSpec = buildAuditInsertQuery(
        auditTable,
        claims,
        resource,
        table.name,
        'create',
        explicitId,
        `Envoi de message dans erp.${table.name} (${explicitId})`,
        auditMeta
      );
      const txResults = await conn.adapter.transaction([
        { text: insertSql, params: insertParams },
        auditSpec,
      ]);
      const created = txResults[0]?.[0];
      if (!created) {
        return { ok: false, status: 500, code: 'CREATE_FAILED', error: 'Envoi du message non confirmé par la base.' };
      }
      return {
        ok: true,
        status: 201,
        data: { resource: 'messages', table: table.name, item: stripCompanyId(created) },
      };
    }

    // Fallback when ID is DB-generated: write inside single transaction using query
    const auditSpec = buildAuditInsertQuery(
      auditTable,
      claims,
      resource,
      table.name,
      'create',
      null,
      `Envoi de message dans erp.${table.name}`,
      auditMeta
    );
    const txResults = await conn.adapter.transaction([
      { text: insertSql, params: insertParams },
      auditSpec,
    ]);
    const created = txResults[0]?.[0];
    if (!created) {
      return { ok: false, status: 500, code: 'CREATE_FAILED', error: 'Envoi du message non confirmé par la base.' };
    }
    return {
      ok: true,
      status: 201,
      data: { resource: 'messages', table: table.name, item: stripCompanyId(created) },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function updateMessage(
  claims: SessionTokenPayload,
  rawId: unknown,
  payload: Record<string, unknown>
): Promise<ErpResult<{ resource: 'messages'; table: string; item: Record<string, unknown> }>> {
  const resource = ERP_RESOURCES.messages;
  const perm = await checkErpPermission(claims, resource, 'update');
  if (!perm.ok) return perm;

  const id = normalizeId(rawId);
  if (!id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant du message requis.' };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return {
      ok: false,
      status: 503,
      code: 'DB_NOT_CONFIGURED',
      error: 'Base de données Neon non configurée (DATABASE_URL manquant).',
    };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: 'La table correspondant aux messages est introuvable dans le schéma "erp".',
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }
    const auditTable = tables.get('journal_audit');
    if (!auditTable) {
      return {
        ok: false,
        status: 503,
        code: 'AUDIT_TABLE_MISSING',
        error: 'La table erp.journal_audit est introuvable. Modification annulée.',
      };
    }

    const mapping = resolveMessageColumns(table);
    const existingRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return {
        ok: false,
        status: 404,
        code: 'NOT_FOUND',
        error: 'Message introuvable dans votre entreprise.',
      };
    }
    const existing = existingRows[0];
    if (!isUserAllowedToAccessMessage(existing, claims, mapping)) {
      return {
        ok: false,
        status: 403,
        code: 'MESSAGE_ACCESS_DENIED',
        error: 'Accès refusé : vous n’êtes ni l’expéditeur, ni le destinataire, ni membre de ce canal.',
      };
    }

    const senderOwned = isMessageSender(existing, claims, mapping);
    const rawFields =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;

    const setParts: string[] = [];
    const updateParams: unknown[] = [];
    const updatedKeys: string[] = [];

    for (const col of table.columns) {
      if (ERP_SYSTEM_COLUMNS.has(col.name)) continue;
      if (!Object.prototype.hasOwnProperty.call(rawFields, col.name)) continue;

      // Never allow reassigning sender
      if (mapping.sender && col.name === mapping.sender) continue;

      if (!senderOwned) {
        if (!mapping.read || col.name !== mapping.read) {
          return {
            ok: false,
            status: 403,
            code: 'SENDER_ONLY',
            error: 'Seul l’expéditeur peut modifier le contenu de ce message.',
          };
        }
      }

      if (mapping.members && col.name === mapping.members) {
        const nextMembers = Array.from(new Set([claims.sub, ...parseMemberList(rawFields[col.name])]));
        updateParams.push(formatMembersForColumn(col, nextMembers));
        setParts.push(`${quoteIdent(col.name)} = $${updateParams.length}`);
        updatedKeys.push(col.name);
        continue;
      }

      const coerced = coerceColumnValue(col, rawFields[col.name]);
      if (!coerced.ok) {
        return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: coerced.error };
      }
      updateParams.push(coerced.value);
      setParts.push(`${quoteIdent(col.name)} = $${updateParams.length}`);
      updatedKeys.push(col.name);
    }

    if (setParts.length === 0) {
      return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: 'Aucun champ valide à modifier.' };
    }
    if (table.columnMap.has('updated_at')) {
      setParts.push(`${quoteIdent('updated_at')} = NOW()`);
    }

    updateParams.push(claims.companyId);
    const companyIdx = updateParams.length;
    updateParams.push(id);
    const idIdx = updateParams.length;

    const updateSpec: ErpQuerySpec = {
      text: `UPDATE "erp".${quoteIdent(table.name)} SET ${setParts.join(', ')} WHERE ${quoteIdent('company_id')} = $${companyIdx} AND ${quoteIdent('id')} = $${idIdx} RETURNING *`,
      params: updateParams,
    };
    const auditSpec = buildAuditInsertQuery(
      auditTable,
      claims,
      resource,
      table.name,
      'update',
      id,
      `Modification de message dans erp.${table.name} (${id})`,
      { champs_modifies: updatedKeys }
    );

    const txResults = await conn.adapter.transaction([updateSpec, auditSpec]);
    const updated = txResults[0]?.[0];
    if (!updated) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Message introuvable dans votre entreprise.' };
    }

    return {
      ok: true,
      status: 200,
      data: { resource: 'messages', table: table.name, item: stripCompanyId(updated) },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function deleteMessage(
  claims: SessionTokenPayload,
  rawId: unknown
): Promise<ErpResult<{ resource: 'messages'; table: string; deletedId: string }>> {
  const resource = ERP_RESOURCES.messages;
  const perm = await checkErpPermission(claims, resource, 'delete');
  if (!perm.ok) return perm;

  const id = normalizeId(rawId);
  if (!id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant du message requis.' };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return {
      ok: false,
      status: 503,
      code: 'DB_NOT_CONFIGURED',
      error: 'Base de données Neon non configurée (DATABASE_URL manquant).',
    };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: 'La table correspondant aux messages est introuvable dans le schéma "erp".',
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }
    const auditTable = tables.get('journal_audit');
    if (!auditTable) {
      return {
        ok: false,
        status: 503,
        code: 'AUDIT_TABLE_MISSING',
        error: 'La table erp.journal_audit est introuvable. Suppression annulée.',
      };
    }

    const mapping = resolveMessageColumns(table);
    const existingRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return {
        ok: false,
        status: 404,
        code: 'NOT_FOUND',
        error: 'Message introuvable dans votre entreprise.',
      };
    }
    const existing = existingRows[0];
    if (!isMessageSender(existing, claims, mapping)) {
      return {
        ok: false,
        status: 403,
        code: 'SENDER_ONLY',
        error: 'Seul l’expéditeur peut supprimer ce message.',
      };
    }

    const deleteSpec: ErpQuerySpec = {
      text: `DELETE FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 RETURNING ${quoteIdent('id')}`,
      params: [claims.companyId, id],
    };
    const auditSpec = buildAuditInsertQuery(
      auditTable,
      claims,
      resource,
      table.name,
      'delete',
      id,
      `Suppression de message dans erp.${table.name} (${id})`,
      { message_id: id }
    );

    const txResults = await conn.adapter.transaction([deleteSpec, auditSpec]);
    if (!txResults[0]?.[0]) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Message introuvable dans votre entreprise.' };
    }

    return {
      ok: true,
      status: 200,
      data: { resource: 'messages', table: table.name, deletedId: id },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

// ============================================================================
// NOTIFICATIONS (erp.notifications) — Scoping utilisateur / entreprise
// ============================================================================

export interface NotificationColumnMapping {
  user: string | null;
  read: string | null;
  title: string | null;
  message: string | null;
  type: string | null;
}

export function resolveNotificationColumns(table: ErpTableMeta): NotificationColumnMapping {
  return {
    user:
      pickFirstExistingColumn(table, [
        'user_id',
        'utilisateur_id',
        'destinataire_id',
        'recipient_id',
      ])?.name ?? null,
    read:
      pickFirstExistingColumn(table, ['lu', 'est_lu', 'is_read', 'read'])?.name ?? null,
    title:
      pickFirstExistingColumn(table, ['titre', 'title', 'sujet', 'subject'])?.name ?? null,
    message:
      pickFirstExistingColumn(table, ['message', 'contenu', 'content', 'description', 'body'])?.name ?? null,
    type:
      pickFirstExistingColumn(table, ['type', 'niveau', 'level', 'categorie', 'category'])?.name ?? null,
  };
}

function isNotificationVisibleToUser(
  row: Record<string, unknown>,
  claims: SessionTokenPayload,
  mapping: NotificationColumnMapping
): boolean {
  if (!mapping.user) return true;
  const target = normalizeId(row[mapping.user]);
  if (!target) return true; // broadcast notification for the company
  return matchesUser(target, claims);
}

function isNotificationUnread(
  row: Record<string, unknown>,
  mapping: NotificationColumnMapping
): boolean {
  if (!mapping.read) return false;
  const v = row[mapping.read];
  if (typeof v === 'boolean') return !v;
  if (v === null || v === undefined || v === '' || v === 0 || v === '0' || v === 'false') return true;
  return false;
}

export interface NotificationsListResponse {
  resource: 'notifications';
  labelFr: string;
  table: string;
  readOnly: boolean;
  columns: ReturnType<typeof serializeColumnsForClient>;
  columnMapping: NotificationColumnMapping;
  items: Array<Record<string, unknown>>;
  unreadCount: number;
  total: number;
  page: number;
  pageSize: number;
}

export async function listNotifications(
  claims: SessionTokenPayload,
  params: ErpListParams = {}
): Promise<ErpResult<NotificationsListResponse>> {
  const resource = ERP_RESOURCES.notifications;
  const perm = await checkErpPermission(claims, resource, 'read');
  if (!perm.ok) return perm;

  const conn = getDefaultAdapter();
  if (!conn) {
    return {
      ok: false,
      status: 503,
      code: 'DB_NOT_CONFIGURED',
      error: 'Base de données Neon non configurée (DATABASE_URL manquant).',
    };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: 'La table correspondant aux notifications est introuvable dans le schéma "erp".',
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }

    const mapping = resolveNotificationColumns(table);
    const selectCols = table.columns
      .filter((c) => c.name !== 'company_id')
      .map((c) => quoteIdent(c.name))
      .join(', ');
    const orderCol = table.columnMap.has('created_at')
      ? quoteIdent('created_at')
      : quoteIdent('id');

    const whereParts: string[] = [`${quoteIdent('company_id')} = $1`];
    const queryParams: unknown[] = [claims.companyId];
    const q = (params.q || '').trim();
    if (q) {
      const textCols = table.columns.filter((c) => c.name !== 'company_id' && isTextColumn(c));
      if (textCols.length > 0) {
        queryParams.push(`%${q}%`);
        const pIdx = queryParams.length;
        whereParts.push(
          `(${textCols.map((c) => `COALESCE(${quoteIdent(c.name)}::text, '') ILIKE $${pIdx}`).join(' OR ')})`
        );
      }
    }

    const rows = await conn.adapter.query(
      `SELECT ${selectCols}
       FROM "erp".${quoteIdent(table.name)}
       WHERE ${whereParts.join(' AND ')}
       ORDER BY ${orderCol} DESC`,
      queryParams
    );

    const visibleRows = rows.filter((row) => isNotificationVisibleToUser(row, claims, mapping));
    const unreadCount = visibleRows.filter((row) => isNotificationUnread(row, mapping)).length;

    const page = parsePositiveInt(params.page, 1, 1, 10_000);
    const pageSize = parsePositiveInt(params.pageSize, 50, 1, 100);
    const offset = (page - 1) * pageSize;

    return {
      ok: true,
      status: 200,
      data: {
        resource: 'notifications',
        labelFr: resource.labelFr,
        table: table.name,
        readOnly: false,
        columns: serializeColumnsForClient(table),
        columnMapping: mapping,
        items: visibleRows.slice(offset, offset + pageSize),
        unreadCount,
        total: visibleRows.length,
        page,
        pageSize,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function markNotificationRead(
  claims: SessionTokenPayload,
  rawId: unknown,
  isRead = true
): Promise<ErpResult<{ resource: 'notifications'; table: string; item: Record<string, unknown> }>> {
  const resource = ERP_RESOURCES.notifications;
  const perm = await checkErpPermission(claims, resource, 'update');
  if (!perm.ok) return perm;

  const id = normalizeId(rawId);
  if (!id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant de notification requis.' };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return {
      ok: false,
      status: 503,
      code: 'DB_NOT_CONFIGURED',
      error: 'Base de données Neon non configurée (DATABASE_URL manquant).',
    };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: 'La table correspondant aux notifications est introuvable dans le schéma "erp".',
      };
    }
    const auditTable = tables.get('journal_audit');
    if (!auditTable) {
      return {
        ok: false,
        status: 503,
        code: 'AUDIT_TABLE_MISSING',
        error: 'La table erp.journal_audit est introuvable. Action annulée.',
      };
    }

    const mapping = resolveNotificationColumns(table);
    if (!mapping.read) {
      return {
        ok: false,
        status: 400,
        code: 'READ_COLUMN_MISSING',
        error: `La table erp.${table.name} ne contient pas de colonne de lecture (lu/is_read).`,
      };
    }

    const existingRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Notification introuvable dans votre entreprise.' };
    }
    if (!isNotificationVisibleToUser(existingRows[0], claims, mapping)) {
      return {
        ok: false,
        status: 403,
        code: 'NOTIFICATION_ACCESS_DENIED',
        error: 'Accès refusé à cette notification.',
      };
    }

    const setParts: string[] = [`${quoteIdent(mapping.read)} = $1`];
    if (table.columnMap.has('updated_at')) {
      setParts.push(`${quoteIdent('updated_at')} = NOW()`);
    }

    const updateSpec: ErpQuerySpec = {
      text: `UPDATE "erp".${quoteIdent(table.name)} SET ${setParts.join(', ')} WHERE ${quoteIdent('company_id')} = $2 AND ${quoteIdent('id')} = $3 RETURNING *`,
      params: [Boolean(isRead), claims.companyId, id],
    };
    const auditSpec = buildAuditInsertQuery(
      auditTable,
      claims,
      resource,
      table.name,
      'update',
      id,
      `Notification ${id} marquée comme ${isRead ? 'lue' : 'non lue'}`,
      { lu: Boolean(isRead) }
    );

    const txResults = await conn.adapter.transaction([updateSpec, auditSpec]);
    const updated = txResults[0]?.[0];
    if (!updated) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Notification introuvable.' };
    }

    return {
      ok: true,
      status: 200,
      data: { resource: 'notifications', table: table.name, item: stripCompanyId(updated) },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function markAllNotificationsRead(
  claims: SessionTokenPayload
): Promise<ErpResult<{ resource: 'notifications'; table: string; updatedCount: number }>> {
  const resource = ERP_RESOURCES.notifications;
  const perm = await checkErpPermission(claims, resource, 'update');
  if (!perm.ok) return perm;

  const conn = getDefaultAdapter();
  if (!conn) {
    return {
      ok: false,
      status: 503,
      code: 'DB_NOT_CONFIGURED',
      error: 'Base de données Neon non configurée (DATABASE_URL manquant).',
    };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: 'La table correspondant aux notifications est introuvable dans le schéma "erp".',
      };
    }
    const auditTable = tables.get('journal_audit');
    if (!auditTable) {
      return {
        ok: false,
        status: 503,
        code: 'AUDIT_TABLE_MISSING',
        error: 'La table erp.journal_audit est introuvable. Action annulée.',
      };
    }

    const mapping = resolveNotificationColumns(table);
    if (!mapping.read) {
      return {
        ok: false,
        status: 400,
        code: 'READ_COLUMN_MISSING',
        error: `La table erp.${table.name} ne contient pas de colonne de lecture (lu/is_read).`,
      };
    }

    const setParts: string[] = [`${quoteIdent(mapping.read)} = $1`];
    if (table.columnMap.has('updated_at')) {
      setParts.push(`${quoteIdent('updated_at')} = NOW()`);
    }

    const params: unknown[] = [true, claims.companyId];
    let userWhere = '';
    if (mapping.user) {
      const colIdent = quoteIdent(mapping.user);
      params.push(claims.sub);
      const subIdx = params.length;
      if (claims.email) {
        params.push(claims.email.trim().toLowerCase());
        const emailIdx = params.length;
        userWhere = ` AND (${colIdent} IS NULL OR TRIM(${colIdent}::text) = '' OR ${colIdent} = $${subIdx} OR LOWER(${colIdent}::text) = $${emailIdx})`;
      } else {
        userWhere = ` AND (${colIdent} IS NULL OR TRIM(${colIdent}::text) = '' OR ${colIdent} = $${subIdx})`;
      }
    }

    const updateSpec: ErpQuerySpec = {
      text: `UPDATE "erp".${quoteIdent(table.name)} SET ${setParts.join(', ')} WHERE ${quoteIdent('company_id')} = $2 AND COALESCE(${quoteIdent(mapping.read)}, FALSE) = FALSE${userWhere} RETURNING ${quoteIdent('id')}`,
      params,
    };
    const auditSpec = buildAuditInsertQuery(
      auditTable,
      claims,
      resource,
      table.name,
      'update',
      null,
      'Toutes les notifications visibles marquées comme lues',
      { action: 'mark_all_read' }
    );

    const txResults = await conn.adapter.transaction([updateSpec, auditSpec]);
    const updatedCount = Array.isArray(txResults[0]) ? txResults[0].length : 0;

    return {
      ok: true,
      status: 200,
      data: { resource: 'notifications', table: table.name, updatedCount },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}
