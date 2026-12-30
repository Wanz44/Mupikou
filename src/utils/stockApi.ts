export interface StockArticle {
  company_id: string;
  reference: string;
  code_couleur: string | null;
  designation: string;
  categorie: string | null;
  seuil_alerte: number;
  stock_initial: number;
  unite: string | null;
  departement: string | null;
  emplacement: string | null;
  remarque: string | null;
  updated_at: string | null;
}

export interface StockInventoryItem extends StockArticle {
  entrees: number;
  sorties: number;
  stock_final: number;
  statut: string;
}

export interface StockUnitSummary {
  unite: string;
  articlesCount: number;
  entrees: number;
  sorties: number;
  stockFinal: number;
}

export interface StockMovementDailyPoint {
  date: string;
  entreesCount: number;
  sortiesCount: number;
}

export interface StockInventorySummary {
  totalArticles: number;
  alertCount: number;
  ruptureCount: number;
  entreesCount: number;
  sortiesCount: number;
  totalMovementsCount: number;
  byUnit: StockUnitSummary[];
  dailyMovements: StockMovementDailyPoint[];
}

export interface StockMovementRecord {
  id: number | string;
  company_id: string;
  reference: string;
  type: 'entree' | 'sortie';
  quantite: number;
  date_mouvement: string;
  remarque: string | null;
  cree_par: string | null;
  created_at: string;
  designation?: string | null;
  unite?: string | null;
  emplacement?: string | null;
}

export interface StockWarehouseItem {
  emplacement: string;
  departement: string;
  articles_count: number;
  alert_count: number;
  by_unit: StockUnitSummary[];
}

export interface PaginatedStockResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ArticleInputPayload {
  reference: string;
  code_couleur?: string;
  designation: string;
  categorie?: string;
  seuil_alerte?: number;
  stock_initial?: number;
  unite?: string;
  departement?: string;
  emplacement?: string;
  remarque?: string;
}

export interface MovementInputPayload {
  reference: string;
  type: 'entree' | 'sortie';
  quantite: number;
  date_mouvement?: string;
  remarque?: string;
}

export interface StockApiError {
  status: number;
  code?: string;
  message: string;
}

async function requestStockApi<T>(
  url: string,
  token: string | null,
  options: RequestInit = {},
  onUnauthorized?: () => void
): Promise<{ ok: true; data: T } | { ok: false; error: StockApiError }> {
  if (!token) {
    return {
      ok: false,
      error: { status: 401, code: 'UNAUTHENTICATED', message: 'Session requise. Veuillez vous reconnecter.' },
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: {
        status: 0,
        code: 'OFFLINE',
        message:
          "Vous êtes hors connexion. Cette opération de stock n'a pas été enregistrée. Reconnectez-vous puis réessayez.",
      },
    };
  }

  try {
    const res = await fetch(url, {
      ...options,
      credentials: 'same-origin',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (res.status === 401) {
      onUnauthorized?.();
      return {
        ok: false,
        error: {
          status: 401,
          code: 'UNAUTHORIZED',
          message: String(json.error || 'Session expirée. Veuillez vous reconnecter.'),
        },
      };
    }

    if (!res.ok || json.ok === false) {
      return {
        ok: false,
        error: {
          status: res.status,
          code: typeof json.code === 'string' ? json.code : undefined,
          message: String(json.error || `Erreur serveur (${res.status}).`),
        },
      };
    }

    return { ok: true, data: json as T };
  } catch {
    return {
      ok: false,
      error: {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
      },
    };
  }
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v).trim());
    }
  }
  return sp.toString();
}

export function fetchStockArticles(
  token: string | null,
  params: { q?: string; categorie?: string; emplacement?: string; departement?: string; page?: number; pageSize?: number },
  onUnauthorized?: () => void
) {
  const qs = buildQuery({ resource: 'articles', ...params });
  return requestStockApi<PaginatedStockResponse<StockArticle>>(`/api/stock?${qs}`, token, {}, onUnauthorized);
}

export function fetchStockInventory(
  token: string | null,
  params: { q?: string; categorie?: string; emplacement?: string; departement?: string; statut?: string; page?: number; pageSize?: number },
  onUnauthorized?: () => void
) {
  const qs = buildQuery({ resource: 'inventaire', ...params });
  return requestStockApi<
    PaginatedStockResponse<StockInventoryItem> & {
      summary: StockInventorySummary;
      alertItems: StockInventoryItem[];
    }
  >(
    `/api/stock?${qs}`,
    token,
    {},
    onUnauthorized
  );
}

export function fetchStockMovements(
  token: string | null,
  params: { type?: 'entree' | 'sortie' | ''; reference?: string; q?: string; page?: number; pageSize?: number },
  onUnauthorized?: () => void
) {
  const qs = buildQuery({ resource: 'mouvements', ...params });
  return requestStockApi<PaginatedStockResponse<StockMovementRecord>>(`/api/stock?${qs}`, token, {}, onUnauthorized);
}

export function fetchStockWarehouses(token: string | null, onUnauthorized?: () => void) {
  return requestStockApi<{ items: StockWarehouseItem[] }>(`/api/stock?resource=emplacements`, token, {}, onUnauthorized);
}

export function postStockArticle(
  token: string | null,
  payload: ArticleInputPayload,
  onUnauthorized?: () => void
) {
  return requestStockApi<{ item: StockArticle }>(
    '/api/stock',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ action: 'article', ...payload }),
    },
    onUnauthorized
  );
}

export function putStockArticle(
  token: string | null,
  reference: string,
  payload: ArticleInputPayload,
  onUnauthorized?: () => void
) {
  return requestStockApi<{ item: StockArticle }>(
    `/api/stock?reference=${encodeURIComponent(reference)}`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({ ...payload, reference }),
    },
    onUnauthorized
  );
}

export function postStockMovement(
  token: string | null,
  payload: MovementInputPayload,
  onUnauthorized?: () => void
) {
  return requestStockApi<{ item: StockMovementRecord }>(
    '/api/stock',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ action: 'mouvement', ...payload }),
    },
    onUnauthorized
  );
}

export function postStockImport(
  token: string | null,
  rows: ArticleInputPayload[],
  onUnauthorized?: () => void
) {
  return requestStockApi<{ importedCount: number; errors: Array<{ row: number; error: string }> }>(
    '/api/stock',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ action: 'import', rows }),
    },
    onUnauthorized
  );
}

export interface WorkbookImportPayload {
  articles: ArticleInputPayload[];
  entrees: MovementInputPayload[];
  sorties: MovementInputPayload[];
}

export interface WorkbookImportResult {
  articlesCount: number;
  entreesInserted: number;
  entreesSkipped: number;
  sortiesInserted: number;
  sortiesSkipped: number;
  batchCount: number;
}

export function postStockWorkbookImport(
  token: string | null,
  payload: WorkbookImportPayload,
  onUnauthorized?: () => void
) {
  return requestStockApi<WorkbookImportResult>(
    '/api/stock',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ action: 'import_workbook', ...payload }),
    },
    onUnauthorized
  );
}
