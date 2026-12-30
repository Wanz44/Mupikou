export interface ErpColumnInfo {
  name: string;
  dataType: string;
  udtName: string;
  isNullable: boolean;
  hasDefault: boolean;
  isIdentity: boolean;
  editable: boolean;
}

export interface ErpListResponse {
  resource: string;
  labelFr: string;
  table: string;
  readOnly: boolean;
  columns: ErpColumnInfo[];
  items: Array<Record<string, unknown>>;
  total: number;
  page: number;
  pageSize: number;
}

export interface ErpSchemaOverviewItem {
  resource: string;
  labelFr: string;
  labelEn: string;
  module: string;
  connected: boolean;
  readOnly: boolean;
  table: string | null;
  columns: ErpColumnInfo[];
}

export interface ErpApiError {
  ok: false;
  status: number;
  code?: string;
  error: string;
}

export type ErpApiResult<T> = { ok: true; status: number; data: T } | ErpApiError;

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function makeHeaders(token?: string | null, withJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) {
    headers['Content-Type'] = 'application/json';
  }
  headers['X-Requested-With'] = 'XMLHttpRequest';
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseResponse<T>(res: Response): Promise<ErpApiResult<T>> {
  let json: Record<string, unknown> = {};
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      status: res.status,
      error: 'Réponse serveur illisible. Veuillez réessayer.',
    };
  }
  if (!res.ok || json.ok === false) {
    return {
      ok: false,
      status: res.status,
      code: typeof json.code === 'string' ? json.code : undefined,
      error:
        typeof json.error === 'string' && json.error.trim()
          ? json.error
          : 'Une erreur est survenue lors de la communication avec le serveur.',
    };
  }
  return { ok: true, status: res.status, data: json as unknown as T };
}

export async function fetchErpSchema(token?: string | null): Promise<ErpApiResult<{
  resources: ErpSchemaOverviewItem[];
  allErpTables: string[];
}>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Reconnectez-vous pour consulter les modules ERP.',
    };
  }
  const res = await fetch('/api/erp?resource=schema', {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse(res);
}

export async function fetchErpList(
  resource: string,
  params: { q?: string; page?: number; pageSize?: number } = {},
  token?: string | null
): Promise<ErpApiResult<ErpListResponse>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger les données Neon.',
    };
  }
  const qs = new URLSearchParams({ resource });
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse<ErpListResponse>(res);
}

export async function createErpItem(
  resource: string,
  data: Record<string, unknown>,
  token?: string | null
): Promise<ErpApiResult<{ resource: string; table: string; item: Record<string, unknown> }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Aucune saisie ERP ne peut être enregistrée hors ligne.',
    };
  }
  const res = await fetch(`/api/erp?resource=${encodeURIComponent(resource)}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({ resource, action: 'create', data }),
  });
  return parseResponse(res);
}

export async function updateErpItem(
  resource: string,
  id: string | number,
  data: Record<string, unknown>,
  token?: string | null
): Promise<ErpApiResult<{ resource: string; table: string; item: Record<string, unknown> }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Aucune modification ne peut être enregistrée hors ligne.',
    };
  }
  const res = await fetch(
    `/api/erp?resource=${encodeURIComponent(resource)}&id=${encodeURIComponent(String(id))}`,
    {
      method: 'PUT',
      credentials: 'same-origin',
      headers: makeHeaders(token, true),
      body: JSON.stringify({ resource, id, data }),
    }
  );
  return parseResponse(res);
}

export async function deleteErpItem(
  resource: string,
  id: string | number,
  token?: string | null
): Promise<ErpApiResult<{ resource: string; table: string; deletedId: string }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Aucune suppression ne peut être effectuée hors ligne.',
    };
  }
  const res = await fetch(
    `/api/erp?resource=${encodeURIComponent(resource)}&id=${encodeURIComponent(String(id))}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: makeHeaders(token, true),
      body: JSON.stringify({ resource, id }),
    }
  );
  return parseResponse(res);
}

export interface ErpCurrencyTotals {
  currency: string;
  documentCount: number;
  totalHt: number;
  taxAmount: number;
  totalTtc: number;
}

export interface ErpDocumentLineInput {
  reference?: string | null;
  designation?: string | null;
  unite?: string | null;
  quantite: number;
  prix_unitaire: number;
  tva?: number;
  remise?: number;
}

export interface ErpDocumentComputed {
  currency: string;
  subtotalHt: number;
  taxAmount: number;
  totalTtc: number;
  lineCount: number;
  received?: boolean;
  refunded?: boolean;
}

export interface ErpDocumentItem extends Record<string, unknown> {
  lines: Array<Record<string, unknown>>;
  _computed: ErpDocumentComputed;
}

export interface ErpDocumentListResponse {
  resource: string;
  target?: 'factures' | 'commandes';
  documentType: 'bon_commande' | 'commande' | 'facture';
  labelFr: string;
  table: string;
  hasLinesTable: boolean;
  currencyColumn: string | null;
  statusColumn: string | null;
  readOnly: boolean;
  columns: ErpColumnInfo[];
  items: ErpDocumentItem[];
  totalsByCurrency: ErpCurrencyTotals[];
  total: number;
  page: number;
  pageSize: number;
}

export async function fetchErpDocuments(
  resource: 'bons_commande' | 'commandes' | 'factures' | 'remboursements',
  params: { q?: string; page?: number; pageSize?: number; target?: 'factures' | 'commandes' } = {},
  token?: string | null
): Promise<ErpApiResult<ErpDocumentListResponse>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger les documents depuis Neon.',
    };
  }
  const qs = new URLSearchParams({ resource });
  if (params.target) qs.set('target', params.target);
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse<ErpDocumentListResponse>(res);
}

export async function createErpDocumentItem(
  resource: 'bons_commande' | 'commandes' | 'factures',
  data: Record<string, unknown>,
  lines: ErpDocumentLineInput[],
  token?: string | null
): Promise<ErpApiResult<{ resource: string; table: string; item: ErpDocumentItem }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Aucun document ne peut être enregistré hors ligne.',
    };
  }
  const res = await fetch(`/api/erp?resource=${encodeURIComponent(resource)}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({ resource, action: 'create', data, lines }),
  });
  return parseResponse(res);
}

export async function updateErpDocumentItem(
  resource: 'bons_commande' | 'commandes' | 'factures',
  id: string | number,
  data: Record<string, unknown>,
  lines: ErpDocumentLineInput[] | undefined,
  token?: string | null
): Promise<ErpApiResult<{ resource: string; table: string; item: ErpDocumentItem }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Aucune modification ne peut être enregistrée hors ligne.',
    };
  }
  const body: Record<string, unknown> = { resource, id, data };
  if (lines !== undefined) {
    body.lines = lines;
  }
  const res = await fetch(
    `/api/erp?resource=${encodeURIComponent(resource)}&id=${encodeURIComponent(String(id))}`,
    {
      method: 'PUT',
      credentials: 'same-origin',
      headers: makeHeaders(token, true),
      body: JSON.stringify(body),
    }
  );
  return parseResponse(res);
}

export async function receivePurchaseOrderItem(
  id: string | number,
  options: { date_mouvement?: string; remarque?: string } = {},
  token?: string | null
): Promise<
  ErpApiResult<{
    poId: string;
    movementsCreated: number;
    references: string[];
    alreadyReceived: false;
  }>
> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de réceptionner un bon de commande hors ligne.',
    };
  }
  const res = await fetch(
    `/api/erp?resource=bons_commande&id=${encodeURIComponent(String(id))}`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: makeHeaders(token, true),
      body: JSON.stringify({
        resource: 'bons_commande',
        action: 'receive',
        id,
        date_mouvement: options.date_mouvement,
        remarque: options.remarque,
      }),
    }
  );
  return parseResponse(res);
}

export async function refundErpDocumentItem(
  targetResource: 'factures' | 'commandes',
  id: string | number,
  motif: string,
  token?: string | null
): Promise<ErpApiResult<{ resource: string; id: string; refunded: true }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible d’enregistrer un remboursement hors ligne.',
    };
  }
  const res = await fetch(
    `/api/erp?resource=${encodeURIComponent(targetResource)}&id=${encodeURIComponent(String(id))}`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: makeHeaders(token, true),
      body: JSON.stringify({
        resource: targetResource,
        target: targetResource,
        action: 'refund',
        id,
        motif: motif.trim() || undefined,
      }),
    }
  );
  return parseResponse(res);
}

// ============================================================================
// Production (erp.ordres_fabrication + erp.lignes document_type='fabrication')
// ============================================================================

export interface ManufacturingUnitSummary {
  unit: string;
  totalQty: number;
}

export interface ManufacturingOrderLineInput {
  reference?: string | null;
  designation?: string | null;
  unite?: string | null;
  quantite: number;
}

export interface ManufacturingOrderItem extends Record<string, unknown> {
  lines: Array<Record<string, unknown>>;
  _computed: {
    componentCount: number;
    completed: boolean;
    qtyByUnit: ManufacturingUnitSummary[];
  };
}

export interface ManufacturingListResponse {
  resource: 'ordres_fabrication';
  documentType: 'fabrication';
  labelFr: string;
  table: string;
  hasLinesTable: boolean;
  statusColumn: string | null;
  readOnly: boolean;
  columns: ErpColumnInfo[];
  items: ManufacturingOrderItem[];
  total: number;
  page: number;
  pageSize: number;
}

export async function fetchManufacturingOrders(
  params: { q?: string; page?: number; pageSize?: number } = {},
  token?: string | null
): Promise<ErpApiResult<ManufacturingListResponse>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger les ordres de fabrication.',
    };
  }
  const qs = new URLSearchParams({ resource: 'ordres_fabrication' });
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse<ManufacturingListResponse>(res);
}

export async function createManufacturingOrderItem(
  data: Record<string, unknown>,
  lines: ManufacturingOrderLineInput[],
  token?: string | null
): Promise<ErpApiResult<{ resource: string; table: string; item: ManufacturingOrderItem }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de créer un ordre de fabrication hors ligne.',
    };
  }
  const res = await fetch('/api/erp?resource=ordres_fabrication', {
    method: 'POST',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({ resource: 'ordres_fabrication', action: 'create', data, lines }),
  });
  return parseResponse(res);
}

export async function updateManufacturingOrderItem(
  id: string | number,
  data: Record<string, unknown>,
  lines: ManufacturingOrderLineInput[] | undefined,
  token?: string | null
): Promise<ErpApiResult<{ resource: string; table: string; item: ManufacturingOrderItem }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de modifier un ordre hors ligne.',
    };
  }
  const body: Record<string, unknown> = { resource: 'ordres_fabrication', id, data };
  if (lines !== undefined) body.lines = lines;
  const res = await fetch(`/api/erp?resource=ordres_fabrication&id=${encodeURIComponent(String(id))}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function completeManufacturingOrderItem(
  id: string | number,
  options: { date_mouvement?: string; remarque?: string } = {},
  token?: string | null
): Promise<
  ErpApiResult<{
    ofId: string;
    movementsCreated: number;
    references: string[];
    alreadyCompleted: false;
  }>
> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de terminer un ordre hors ligne.',
    };
  }
  const res = await fetch(`/api/erp?resource=ordres_fabrication&id=${encodeURIComponent(String(id))}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({
      resource: 'ordres_fabrication',
      action: 'complete',
      id,
      date_mouvement: options.date_mouvement,
      remarque: options.remarque,
    }),
  });
  return parseResponse(res);
}

// ============================================================================
// Comptabilité (erp.ecritures) — équilibre débit = crédit par devise
// ============================================================================

export interface CurrencyBalanceSummary {
  currency: string;
  lineCount: number;
  totalDebit: number;
  totalCredit: number;
  difference: number;
  balanced: boolean;
}

export interface AccountingLineInput {
  compte?: string | null;
  libelle?: string | null;
  devise: string;
  debit: number;
  credit: number;
  date_ecriture?: string | null;
}

export interface AccountingListResponse {
  resource: 'ecritures_comptables';
  labelFr: string;
  table: string;
  columns: ErpColumnInfo[];
  columnMapping: {
    piece: string | null;
    date: string | null;
    compte: string | null;
    libelle: string | null;
    debit: string | null;
    credit: string | null;
    currency: string | null;
  };
  items: Array<Record<string, unknown>>;
  balanceByCurrency: CurrencyBalanceSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export async function fetchAccountingEntries(
  params: { q?: string; page?: number; pageSize?: number } = {},
  token?: string | null
): Promise<ErpApiResult<AccountingListResponse>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger les écritures comptables.',
    };
  }
  const qs = new URLSearchParams({ resource: 'ecritures_comptables' });
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse<AccountingListResponse>(res);
}

export async function createAccountingPieceItem(
  payload: {
    pieceRef?: string;
    date_ecriture?: string;
    lines: AccountingLineInput[];
  },
  token?: string | null
): Promise<
  ErpApiResult<{
    resource: 'ecritures_comptables';
    table: string;
    pieceRef: string | null;
    items: Array<Record<string, unknown>>;
    balanceByCurrency: CurrencyBalanceSummary[];
  }>
> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Aucune écriture comptable ne peut être enregistrée hors ligne.',
    };
  }
  const res = await fetch('/api/erp?resource=ecritures_comptables', {
    method: 'POST',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({
      resource: 'ecritures_comptables',
      action: 'create',
      pieceRef: payload.pieceRef,
      date_ecriture: payload.date_ecriture,
      lines: payload.lines,
    }),
  });
  return parseResponse(res);
}

export async function deleteAccountingPieceItem(
  id: string | number,
  pieceRef?: string,
  token?: string | null
): Promise<ErpApiResult<{ resource: string; table: string; deletedCount: number; deletedRef: string }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Aucune suppression ne peut être effectuée hors ligne.',
    };
  }
  const qs = new URLSearchParams({ resource: 'ecritures_comptables', id: String(id) });
  if (pieceRef) qs.set('pieceRef', pieceRef);
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({ resource: 'ecritures_comptables', id, pieceRef }),
  });
  return parseResponse(res);
}

// ============================================================================
// RH / Paie (erp.paies) & Suivi du temps (erp.temps)
// ============================================================================

export interface PayrollCurrencySummary {
  currency: string;
  count: number;
  totalAmount: number;
}

export interface PayrollListResponse extends ErpListResponse {
  columnMapping: {
    amount: string | null;
    currency: string | null;
    status: string | null;
    period: string | null;
  };
  totalsByCurrency: PayrollCurrencySummary[];
}

export async function fetchPayrollList(
  params: { q?: string; page?: number; pageSize?: number } = {},
  token?: string | null
): Promise<ErpApiResult<PayrollListResponse>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger la paie.',
    };
  }
  const qs = new URLSearchParams({ resource: 'paies' });
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse<PayrollListResponse>(res);
}

export type TimeDurationUnit = 'minutes' | 'hours' | 'seconds' | 'unknown';

export interface TimeDurationSummary {
  unit: TimeDurationUnit;
  column: string;
  totalValue: number;
  entryCount: number;
}

export interface TimeListResponse extends ErpListResponse {
  columnMapping: {
    duration: string | null;
    durationUnit: TimeDurationUnit;
    project: string | null;
    task: string | null;
    user: string | null;
    date: string | null;
    note: string | null;
  };
  durationSummary: TimeDurationSummary | null;
}

export async function fetchTimeTrackingList(
  params: { q?: string; page?: number; pageSize?: number } = {},
  token?: string | null
): Promise<ErpApiResult<TimeListResponse>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger le suivi du temps.',
    };
  }
  const qs = new URLSearchParams({ resource: 'temps' });
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse<TimeListResponse>(res);
}

// ============================================================================
// Membres de l'entreprise (mupikou_users — sans mot de passe)
// ============================================================================

export interface CompanyMemberDirectoryItem {
  id: string;
  email: string;
  name: string;
  role: 'owner' | 'member';
  rbacRoleId: string;
  actif: boolean;
  createdAt: string;
}

export async function fetchCompanyMembersDirectory(
  token?: string | null
): Promise<
  ErpApiResult<{
    resource: 'membres';
    items: CompanyMemberDirectoryItem[];
    databaseConfigured: boolean;
  }>
> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger la liste des membres.',
    };
  }
  const res = await fetch('/api/erp?resource=membres', {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse(res);
}

// ============================================================================
// Chat & Messages (erp.messages — visibilité stricte expéditeur / destinataire / canal)
// ============================================================================

export interface MessageColumnMapping {
  sender: string | null;
  recipient: string | null;
  members: string | null;
  channel: string | null;
  content: string | null;
  read: string | null;
}

export interface MessagesListResponse extends ErpListResponse {
  columnMapping: MessageColumnMapping;
}

export async function fetchMessagesList(
  params: { q?: string; page?: number; pageSize?: number } = {},
  token?: string | null
): Promise<ErpApiResult<MessagesListResponse>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger les messages.',
    };
  }
  const qs = new URLSearchParams({ resource: 'messages' });
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse<MessagesListResponse>(res);
}

export async function sendMessageItem(
  data: Record<string, unknown>,
  token?: string | null
): Promise<ErpApiResult<{ resource: 'messages'; table: string; item: Record<string, unknown> }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Aucun message ne peut être envoyé hors ligne.',
    };
  }
  const res = await fetch('/api/erp?resource=messages', {
    method: 'POST',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({ resource: 'messages', action: 'create', data }),
  });
  return parseResponse(res);
}

export async function updateMessageItem(
  id: string | number,
  data: Record<string, unknown>,
  token?: string | null
): Promise<ErpApiResult<{ resource: 'messages'; table: string; item: Record<string, unknown> }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de modifier un message hors ligne.',
    };
  }
  const res = await fetch(`/api/erp?resource=messages&id=${encodeURIComponent(String(id))}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({ resource: 'messages', id, data }),
  });
  return parseResponse(res);
}

export async function deleteMessageItem(
  id: string | number,
  token?: string | null
): Promise<ErpApiResult<{ resource: 'messages'; table: string; deletedId: string }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de supprimer un message hors ligne.',
    };
  }
  const res = await fetch(`/api/erp?resource=messages&id=${encodeURIComponent(String(id))}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({ resource: 'messages', id }),
  });
  return parseResponse(res);
}

// ============================================================================
// Notifications (erp.notifications)
// ============================================================================

export interface NotificationColumnMapping {
  user: string | null;
  read: string | null;
  title: string | null;
  message: string | null;
  type: string | null;
}

export interface NotificationsListResponse extends ErpListResponse {
  columnMapping: NotificationColumnMapping;
  unreadCount: number;
}

export async function fetchNotificationsList(
  params: { q?: string; page?: number; pageSize?: number } = {},
  token?: string | null
): Promise<ErpApiResult<NotificationsListResponse>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger les notifications.',
    };
  }
  const qs = new URLSearchParams({ resource: 'notifications' });
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse<NotificationsListResponse>(res);
}

export async function markNotificationReadItem(
  id: string | number,
  isRead = true,
  token?: string | null
): Promise<ErpApiResult<{ resource: 'notifications'; table: string; item: Record<string, unknown> }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de mettre à jour cette notification.',
    };
  }
  const res = await fetch(`/api/erp?resource=notifications&id=${encodeURIComponent(String(id))}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({ resource: 'notifications', action: 'mark_read', id, isRead }),
  });
  return parseResponse(res);
}

export async function markAllNotificationsReadItem(
  token?: string | null
): Promise<ErpApiResult<{ resource: 'notifications'; table: string; updatedCount: number }>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de mettre à jour les notifications.',
    };
  }
  const res = await fetch('/api/erp?resource=notifications', {
    method: 'POST',
    credentials: 'same-origin',
    headers: makeHeaders(token, true),
    body: JSON.stringify({ resource: 'notifications', action: 'mark_all_read' }),
  });
  return parseResponse(res);
}

// ============================================================================
// Tableaux de bord agrégés côté serveur (erp.* & stock.*)
// ============================================================================

export type DashboardType =
  | 'project'
  | 'crm'
  | 'analytics'
  | 'hrm'
  | 'time'
  | 'hiring'
  | 'employee';

export interface CountBucket {
  label: string;
  count: number;
}

export interface CurrencyTotalBucket {
  currency: string;
  count: number;
  totalAmount: number;
}

export interface DocumentCurrencyBucket {
  currency: string;
  documentCount: number;
  totalHt: number;
  taxAmount: number;
  totalTtc: number;
}

export interface CurrencyBalanceBucket {
  currency: string;
  count: number;
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
}

export interface UnitStockBucket {
  unite: string;
  articlesCount: number;
  entrees: number;
  sorties: number;
  stockFinal: number;
}

export interface DurationBucket {
  label: string;
  entryCount: number;
  totalValue: number;
  unit: TimeDurationUnit;
}

export interface DateDurationPoint {
  date: string;
  entryCount: number;
  totalValue: number;
  unit: TimeDurationUnit;
}

export interface ProjectDashboardData {
  type: 'project';
  hasData: boolean;
  generatedAt: string;
  tables: { projets: string | null; taches: string | null; temps: string | null };
  totals: {
    projets: number;
    taches: number;
    tempsEntries: number;
  };
  projetsByStatus: CountBucket[];
  tachesByStatus: CountBucket[];
  tachesByPriority: CountBucket[];
  timeSummary: {
    unit: TimeDurationUnit;
    column: string | null;
    totalValue: number;
    entryCount: number;
  } | null;
}

export interface CrmDashboardData {
  type: 'crm';
  hasData: boolean;
  generatedAt: string;
  tables: { clients: string | null; opportunites: string | null };
  totals: {
    clients: number;
    opportunites: number;
  };
  clientsByStatus: CountBucket[];
  opportunitesByStage: CountBucket[];
  pipelineByCurrency: CurrencyTotalBucket[];
}

export interface HrDashboardData {
  type: 'hrm';
  hasData: boolean;
  generatedAt: string;
  tables: { employes: string | null; paies: string | null };
  totals: {
    employes: number;
    paies: number;
  };
  employesByStatus: CountBucket[];
  employesByDepartment: CountBucket[];
  employesByContract: CountBucket[];
  paiesByStatus: CountBucket[];
  paiesByCurrency: CurrencyTotalBucket[];
}

export interface TimeDashboardData {
  type: 'time';
  hasData: boolean;
  generatedAt: string;
  tables: { temps: string | null; projets: string | null; taches: string | null };
  totals: {
    entries: number;
    projets: number;
    taches: number;
  };
  durationSummary: {
    unit: TimeDurationUnit;
    column: string | null;
    totalValue: number;
    entryCount: number;
  } | null;
  byProject: DurationBucket[];
  byUser: DurationBucket[];
  dailySeries: DateDurationPoint[];
}

export interface HiringDashboardData {
  type: 'hiring';
  hasData: boolean;
  generatedAt: string;
  tables: { offres_emploi: string | null; candidatures: string | null };
  totals: {
    offres: number;
    candidatures: number;
  };
  offresByStatus: CountBucket[];
  offresByDepartment: CountBucket[];
  candidaturesByStatus: CountBucket[];
  candidaturesByOffer: CountBucket[];
}

export interface EmployeeDashboardData {
  type: 'employee';
  hasData: boolean;
  generatedAt: string;
  tables: {
    employes: string | null;
    paies: string | null;
    taches: string | null;
    temps: string | null;
  };
  productionAllowed: boolean;
  totals: {
    employes: number;
    paies: number;
    taches: number | null;
    tempsEntries: number | null;
  };
  employesByStatus: CountBucket[];
  employesByDepartment: CountBucket[];
  employesByPosition: CountBucket[];
  paiesByCurrency: CurrencyTotalBucket[];
  tachesByStatus: CountBucket[] | null;
  timeSummary: {
    unit: TimeDurationUnit;
    column: string | null;
    totalValue: number;
    entryCount: number;
  } | null;
}

export interface AnalyticsDashboardData {
  type: 'analytics';
  hasData: boolean;
  generatedAt: string;
  sections: {
    stock: {
      allowed: boolean;
      available: boolean;
      totalArticles: number;
      alertCount: number;
      ruptureCount: number;
      entreesCount: number;
      sortiesCount: number;
      totalMovementsCount: number;
      byUnit: UnitStockBucket[];
    };
    sales: {
      allowed: boolean;
      commandesCount: number;
      facturesCount: number;
      commandesByCurrency: DocumentCurrencyBucket[];
      facturesByCurrency: DocumentCurrencyBucket[];
    };
    purchases: {
      allowed: boolean;
      fournisseursCount: number;
      bonsCommandeCount: number;
      bonsCommandeByCurrency: DocumentCurrencyBucket[];
    };
    crm: {
      allowed: boolean;
      clientsCount: number;
      opportunitesCount: number;
      pipelineByCurrency: CurrencyTotalBucket[];
    };
    production: {
      allowed: boolean;
      ordresCount: number;
      projetsCount: number;
      tachesCount: number;
      tempsEntriesCount: number;
      ordresByStatus: CountBucket[];
      timeSummary: {
        unit: TimeDurationUnit;
        totalValue: number;
        entryCount: number;
      } | null;
    };
    accounting: {
      allowed: boolean;
      ecrituresCount: number;
      balanceByCurrency: CurrencyBalanceBucket[];
    };
    hr: {
      allowed: boolean;
      employesCount: number;
      paiesCount: number;
      offresCount: number;
      candidaturesCount: number;
      paiesByCurrency: CurrencyTotalBucket[];
    };
  };
}

export type DashboardPayload =
  | ProjectDashboardData
  | CrmDashboardData
  | AnalyticsDashboardData
  | HrDashboardData
  | TimeDashboardData
  | HiringDashboardData
  | EmployeeDashboardData;

export async function fetchErpDashboard<T extends DashboardPayload = DashboardPayload>(
  type: DashboardType,
  token?: string | null
): Promise<ErpApiResult<T>> {
  if (isOffline()) {
    return {
      ok: false,
      status: 0,
      code: 'OFFLINE',
      error: 'Vous êtes hors connexion. Impossible de charger ce tableau de bord.',
    };
  }
  const qs = new URLSearchParams({ resource: 'dashboard', type });
  const res = await fetch(`/api/erp?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: makeHeaders(token),
  });
  return parseResponse<T>(res);
}

