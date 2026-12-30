import assert from 'node:assert/strict';
import test from 'node:test';
import { saveMemoryUser, type SessionTokenPayload } from './auth.ts';
import {
  clearErpSchemaCache,
  setErpDbAdapterForTests,
  type ErpDbAdapter,
  type ErpQuerySpec,
} from './erpStore.ts';
import {
  buildDailyDurationSeries,
  countByColumn,
  detectDurationUnit,
  getErpDashboard,
  resolveDashboardType,
  sumByCurrency,
  sumDurationByGroup,
  type AnalyticsDashboardData,
  type CrmDashboardData,
  type EmployeeDashboardData,
  type HiringDashboardData,
  type HrDashboardData,
  type ProjectDashboardData,
  type TimeDashboardData,
} from './erpDashboards.ts';

interface FakeRow {
  id: string;
  company_id: string;
  [key: string]: unknown;
}

function makeCol(
  table: string,
  name: string,
  dataType: string = 'text',
  udtName: string = 'text'
): Record<string, unknown> {
  return {
    table_name: table,
    column_name: name,
    data_type: dataType,
    udt_name: udtName,
    is_nullable: name === 'id' || name === 'company_id' ? 'NO' : 'YES',
    column_default: null,
    is_identity: 'NO',
  };
}

function createFakeDashboardDb(options?: { missingStockTables?: boolean }) {
  const executedSql: string[] = [];
  const data: Record<string, FakeRow[]> = {
    projets: [],
    taches: [],
    temps: [],
    clients: [],
    opportunites: [],
    employes: [],
    paies: [],
    offres_emploi: [],
    candidatures: [],
    fournisseurs: [],
    bons_commande: [],
    commandes: [],
    factures: [],
    lignes: [],
    ordres_fabrication: [],
    ecritures: [],
    'stock.inventaire': [],
    'stock.mouvements': [],
  };

  const schemaRows: Array<Record<string, unknown>> = [
    // projets
    makeCol('projets', 'id'),
    makeCol('projets', 'company_id'),
    makeCol('projets', 'nom'),
    makeCol('projets', 'statut'),
    // taches
    makeCol('taches', 'id'),
    makeCol('taches', 'company_id'),
    makeCol('taches', 'titre'),
    makeCol('taches', 'statut'),
    makeCol('taches', 'priorite'),
    // temps
    makeCol('temps', 'id'),
    makeCol('temps', 'company_id'),
    makeCol('temps', 'duree_minutes', 'numeric', 'numeric'),
    makeCol('temps', 'projet'),
    makeCol('temps', 'utilisateur'),
    makeCol('temps', 'date'),
    // clients
    makeCol('clients', 'id'),
    makeCol('clients', 'company_id'),
    makeCol('clients', 'nom'),
    makeCol('clients', 'statut'),
    // opportunites
    makeCol('opportunites', 'id'),
    makeCol('opportunites', 'company_id'),
    makeCol('opportunites', 'titre'),
    makeCol('opportunites', 'etape'),
    makeCol('opportunites', 'montant', 'numeric', 'numeric'),
    makeCol('opportunites', 'devise'),
    // employes
    makeCol('employes', 'id'),
    makeCol('employes', 'company_id'),
    makeCol('employes', 'nom'),
    makeCol('employes', 'statut'),
    makeCol('employes', 'departement'),
    makeCol('employes', 'type_contrat'),
    makeCol('employes', 'poste'),
    // paies
    makeCol('paies', 'id'),
    makeCol('paies', 'company_id'),
    makeCol('paies', 'statut'),
    makeCol('paies', 'montant', 'numeric', 'numeric'),
    makeCol('paies', 'devise'),
    // offres_emploi
    makeCol('offres_emploi', 'id'),
    makeCol('offres_emploi', 'company_id'),
    makeCol('offres_emploi', 'titre'),
    makeCol('offres_emploi', 'statut'),
    makeCol('offres_emploi', 'departement'),
    // candidatures
    makeCol('candidatures', 'id'),
    makeCol('candidatures', 'company_id'),
    makeCol('candidatures', 'statut'),
    makeCol('candidatures', 'offre'),
    // fournisseurs
    makeCol('fournisseurs', 'id'),
    makeCol('fournisseurs', 'company_id'),
    makeCol('fournisseurs', 'nom'),
    // bons_commande
    makeCol('bons_commande', 'id'),
    makeCol('bons_commande', 'company_id'),
    makeCol('bons_commande', 'devise'),
    // commandes
    makeCol('commandes', 'id'),
    makeCol('commandes', 'company_id'),
    makeCol('commandes', 'devise'),
    // factures
    makeCol('factures', 'id'),
    makeCol('factures', 'company_id'),
    makeCol('factures', 'devise'),
    // lignes
    makeCol('lignes', 'id'),
    makeCol('lignes', 'company_id'),
    makeCol('lignes', 'document_type'),
    makeCol('lignes', 'document_id'),
    makeCol('lignes', 'quantite', 'numeric', 'numeric'),
    makeCol('lignes', 'prix_unitaire', 'numeric', 'numeric'),
    makeCol('lignes', 'tva', 'numeric', 'numeric'),
    makeCol('lignes', 'remise', 'numeric', 'numeric'),
    // ordres_fabrication
    makeCol('ordres_fabrication', 'id'),
    makeCol('ordres_fabrication', 'company_id'),
    makeCol('ordres_fabrication', 'statut'),
    // ecritures
    makeCol('ecritures', 'id'),
    makeCol('ecritures', 'company_id'),
    makeCol('ecritures', 'devise'),
    makeCol('ecritures', 'debit', 'numeric', 'numeric'),
    makeCol('ecritures', 'credit', 'numeric', 'numeric'),
  ];

  const runQuery = async (
    text: string,
    params: unknown[] = []
  ): Promise<Array<Record<string, unknown>>> => {
    executedSql.push(text);
    assert.equal(
      /\b(CREATE|ALTER|DROP)\s+TABLE\b/i.test(text),
      false,
      `DDL forbidden: ${text}`
    );

    if (text.includes('information_schema.columns')) {
      return schemaRows;
    }

    // stock.inventaire
    if (text.includes('"stock"."inventaire"')) {
      if (options?.missingStockTables) {
        const err = new Error('relation "stock.inventaire" does not exist') as Error & { code: string };
        err.code = '42P01';
        throw err;
      }
      const companyId = String(params[0] ?? '');
      const rows = data['stock.inventaire'].filter((r) => r.company_id === companyId);

      if (text.includes('GROUP BY')) {
        const groups = new Map<string, { unite: string; articles_count: number; entrees: number; sorties: number; stock_final: number }>();
        for (const r of rows) {
          const u = String(r.unite || '').trim() || 'Sans unité';
          const cur = groups.get(u) || { unite: u, articles_count: 0, entrees: 0, sorties: 0, stock_final: 0 };
          cur.articles_count += 1;
          cur.entrees += Number(r.entrees || 0);
          cur.sorties += Number(r.sorties || 0);
          cur.stock_final += Number(r.stock_final || 0);
          groups.set(u, cur);
        }
        return Array.from(groups.values()).sort((a, b) => a.unite.localeCompare(b.unite));
      }

      const alertCount = rows.filter(
        (r) => Number(r.stock_final || 0) > 0 && Number(r.stock_final || 0) <= Number(r.seuil_alerte || 0)
      ).length;
      const ruptureCount = rows.filter((r) => Number(r.stock_final || 0) <= 0).length;
      return [{ total_articles: rows.length, alert_count: alertCount, rupture_count: ruptureCount }];
    }

    // stock.mouvements
    if (text.includes('"stock"."mouvements"')) {
      if (options?.missingStockTables) {
        const err = new Error('relation "stock.mouvements" does not exist') as Error & { code: string };
        err.code = '42P01';
        throw err;
      }
      const companyId = String(params[0] ?? '');
      const rows = data['stock.mouvements'].filter((r) => r.company_id === companyId);
      const entreesCount = rows.filter((r) => String(r.type || '').toLowerCase() === 'entree').length;
      const sortiesCount = rows.filter((r) => String(r.type || '').toLowerCase() === 'sortie').length;
      return [{ total_count: rows.length, entrees_count: entreesCount, sorties_count: sortiesCount }];
    }

    const erpMatch = text.match(/FROM\s+"erp"\."([a-z0-9_]+)"/i);
    const tableName = erpMatch?.[1] || '';
    const rows = data[tableName];
    if (!rows) return [];

    const companyId = String(params[0] ?? '');
    let filtered = rows.filter((r) => r.company_id === companyId);

    if (tableName === 'lignes' && params.length >= 2) {
      const docType = String(params[1] ?? '').trim().toLowerCase();
      filtered = filtered.filter((r) => String(r.document_type || '').trim().toLowerCase() === docType);
    }

    if (/SELECT\s+COUNT\(\*\)/i.test(text)) {
      return [{ total: filtered.length }];
    }

    return filtered.map((r) => ({ ...r }));
  };

  const adapter: ErpDbAdapter = {
    query: runQuery,
    transaction: async (specs: ErpQuerySpec[]) => {
      const results: Array<Array<Record<string, unknown>>> = [];
      for (const s of specs) {
        results.push(await runQuery(s.text, s.params));
      }
      return results;
    },
  };

  return { adapter, data, executedSql };
}

function registerUser(opts: {
  id: string;
  email: string;
  companyId: string;
  role: 'owner' | 'member';
  rbacRoleId: string;
}): SessionTokenPayload {
  saveMemoryUser({
    id: opts.id,
    email: opts.email,
    name: opts.email,
    passwordHash: 'hashed',
    role: opts.role,
    rbacRoleId: opts.rbacRoleId,
    workspaceId: `ws-${opts.companyId}`,
    companyId: opts.companyId,
    companyName: opts.companyId,
    actif: true,
    mustChangePassword: false,
    superAdmin: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  return {
    sub: opts.id,
    email: opts.email,
    name: opts.email,
    role: opts.role,
    rbacRoleId: opts.rbacRoleId,
    workspaceId: `ws-${opts.companyId}`,
    companyId: opts.companyId,
    companyName: opts.companyId,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
}

test('pure dashboard helpers handle aliases, units, and separate currencies', () => {
  assert.equal(resolveDashboardType('time-tracker'), 'time');
  assert.equal(resolveDashboardType('projets'), 'project');
  assert.equal(resolveDashboardType('rh'), 'hrm');
  assert.equal(resolveDashboardType('recrutement'), 'hiring');
  assert.equal(resolveDashboardType('employe'), 'employee');
  assert.equal(resolveDashboardType('analytique'), 'analytics');
  assert.equal(resolveDashboardType('unknown'), null);

  assert.equal(detectDurationUnit('duree_minutes'), 'minutes');
  assert.equal(detectDurationUnit('heures_travaillees'), 'hours');
  assert.equal(detectDurationUnit('temps_secondes'), 'seconds');
  assert.equal(detectDurationUnit('valeur'), 'unknown');

  const counts = countByColumn(
    [{ statut: 'Actif' }, { statut: 'Actif' }, { statut: '' }, { statut: 'Clos' }],
    'statut'
  );
  assert.deepEqual(counts, [
    { label: 'Actif', count: 2 },
    { label: 'Clos', count: 1 },
    { label: 'Non défini', count: 1 },
  ]);

  const currencies = sumByCurrency(
    [
      { devise: 'USD', montant: 100 },
      { devise: 'USD', montant: 50.5 },
      { devise: 'CDF', montant: 250000 },
      { devise: 'EUR', montant: 40 },
    ],
    'montant',
    'devise'
  );
  assert.equal(currencies.length, 3);
  assert.deepEqual(currencies[0], { currency: 'CDF', count: 1, totalAmount: 250000 });
  assert.deepEqual(currencies[1], { currency: 'EUR', count: 1, totalAmount: 40 });
  assert.deepEqual(currencies[2], { currency: 'USD', count: 2, totalAmount: 150.5 });

  const durations = sumDurationByGroup(
    [
      { projet: 'ERP', duree_minutes: 30 },
      { projet: 'ERP', duree_minutes: 45 },
      { projet: '', duree_minutes: 15 },
    ],
    'projet',
    'duree_minutes',
    'minutes'
  );
  assert.deepEqual(durations, [
    { label: 'ERP', entryCount: 2, totalValue: 75, unit: 'minutes' },
    { label: 'Non assigné', entryCount: 1, totalValue: 15, unit: 'minutes' },
  ]);

  const daily = buildDailyDurationSeries(
    [
      { date: '2026-03-02T09:00:00Z', duree_minutes: 60 },
      { date: '2026-03-01T10:00:00Z', duree_minutes: 20 },
      { date: '2026-03-02T14:00:00Z', duree_minutes: 30 },
    ],
    'date',
    'duree_minutes',
    'minutes'
  );
  assert.deepEqual(daily, [
    { date: '2026-03-01', entryCount: 1, totalValue: 20, unit: 'minutes' },
    { date: '2026-03-02', entryCount: 2, totalValue: 90, unit: 'minutes' },
  ]);
});

test('getErpDashboard returns 503 when DB is not configured and 400 for invalid type', async () => {
  clearErpSchemaCache();
  setErpDbAdapterForTests(null);
  const owner = registerUser({
    id: 'u-dash-nodb',
    email: 'nodb-dash@test.local',
    companyId: 'comp-nodb',
    role: 'owner',
    rbacRoleId: 'role_admin',
  });

  const invalid = await getErpDashboard(owner, 'foobar');
  assert.equal(invalid.ok, false);
  if (!invalid.ok) assert.equal(invalid.status, 400);

  const noDb = await getErpDashboard(owner, 'project');
  assert.equal(noDb.ok, false);
  if (!noDb.ok) {
    assert.equal(noDb.status, 503);
    assert.equal(noDb.code, 'DB_NOT_CONFIGURED');
  }
});

test('all 7 dashboards enforce company_id isolation, separate currencies/units, and zero DDL', async () => {
  const db = createFakeDashboardDb();
  clearErpSchemaCache();
  setErpDbAdapterForTests(db.adapter);

  const ownerA = registerUser({
    id: 'u-owner-a',
    email: 'owner-a@dash.local',
    companyId: 'comp-a',
    role: 'owner',
    rbacRoleId: 'role_admin',
  });
  const ownerEmpty = registerUser({
    id: 'u-owner-empty',
    email: 'owner-empty@dash.local',
    companyId: 'comp-empty',
    role: 'owner',
    rbacRoleId: 'role_admin',
  });

  // Seed company A
  db.data.projets.push(
    { id: 'p1', company_id: 'comp-a', nom: 'Alpha', statut: 'En cours' },
    { id: 'p2', company_id: 'comp-a', nom: 'Beta', statut: 'Terminé' },
    { id: 'p3', company_id: 'comp-b', nom: 'Leak', statut: 'En cours' }
  );
  db.data.taches.push(
    { id: 't1', company_id: 'comp-a', titre: 'T1', statut: 'À faire', priorite: 'Haute' },
    { id: 't2', company_id: 'comp-a', titre: 'T2', statut: 'Terminé', priorite: 'Basse' },
    { id: 't3', company_id: 'comp-b', titre: 'T3', statut: 'À faire', priorite: 'Critique' }
  );
  db.data.temps.push(
    { id: 'tm1', company_id: 'comp-a', duree_minutes: 90, projet: 'Alpha', utilisateur: 'Alice', date: '2026-04-01' },
    { id: 'tm2', company_id: 'comp-a', duree_minutes: 30, projet: 'Beta', utilisateur: 'Bob', date: '2026-04-02' },
    { id: 'tm3', company_id: 'comp-b', duree_minutes: 999, projet: 'Leak', utilisateur: 'Mallory', date: '2026-04-02' }
  );
  db.data.clients.push(
    { id: 'c1', company_id: 'comp-a', nom: 'Client A', statut: 'Actif' },
    { id: 'c2', company_id: 'comp-b', nom: 'Client B', statut: 'Actif' }
  );
  db.data.opportunites.push(
    { id: 'o1', company_id: 'comp-a', titre: 'Deal USD', etape: 'Proposition', montant: 1200, devise: 'USD' },
    { id: 'o2', company_id: 'comp-a', titre: 'Deal CDF', etape: 'Gagné', montant: 500000, devise: 'CDF' },
    { id: 'o3', company_id: 'comp-b', titre: 'Leak USD', etape: 'Gagné', montant: 999999, devise: 'USD' }
  );
  db.data.employes.push(
    { id: 'e1', company_id: 'comp-a', nom: 'Alice', statut: 'Actif', departement: 'IT', type_contrat: 'CDI', poste: 'Dev' },
    { id: 'e2', company_id: 'comp-a', nom: 'Bob', statut: 'Actif', departement: 'Ventes', type_contrat: 'CDD', poste: 'Commercial' },
    { id: 'e3', company_id: 'comp-b', nom: 'Eve', statut: 'Actif', departement: 'IT', type_contrat: 'CDI', poste: 'Spy' }
  );
  db.data.paies.push(
    { id: 'pay1', company_id: 'comp-a', statut: 'Payé', montant: 2000, devise: 'USD' },
    { id: 'pay2', company_id: 'comp-a', statut: 'En attente', montant: 800000, devise: 'CDF' },
    { id: 'pay3', company_id: 'comp-b', statut: 'Payé', montant: 99999, devise: 'USD' }
  );
  db.data.offres_emploi.push(
    { id: 'of1', company_id: 'comp-a', titre: 'Dev Senior', statut: 'Ouverte', departement: 'IT' },
    { id: 'of2', company_id: 'comp-b', titre: 'Leak Job', statut: 'Ouverte', departement: 'Ops' }
  );
  db.data.candidatures.push(
    { id: 'cd1', company_id: 'comp-a', statut: 'Entretien', offre: 'Dev Senior' },
    { id: 'cd2', company_id: 'comp-b', statut: 'Reçu', offre: 'Leak Job' }
  );
  db.data.fournisseurs.push({ id: 'f1', company_id: 'comp-a', nom: 'Fourn A' });
  db.data.bons_commande.push({ id: 'bc1', company_id: 'comp-a', devise: 'USD' });
  db.data.commandes.push({ id: 'cmd1', company_id: 'comp-a', devise: 'USD' });
  db.data.factures.push(
    { id: 'fac1', company_id: 'comp-a', devise: 'USD' },
    { id: 'fac2', company_id: 'comp-a', devise: 'EUR' }
  );
  db.data.lignes.push(
    { id: 'l1', company_id: 'comp-a', document_type: 'bon_commande', document_id: 'bc1', quantite: 2, prix_unitaire: 100, tva: 0, remise: 0 },
    { id: 'l2', company_id: 'comp-a', document_type: 'commande', document_id: 'cmd1', quantite: 3, prix_unitaire: 50, tva: 10, remise: 0 },
    { id: 'l3', company_id: 'comp-a', document_type: 'facture', document_id: 'fac1', quantite: 1, prix_unitaire: 400, tva: 0, remise: 0 },
    { id: 'l4', company_id: 'comp-a', document_type: 'facture', document_id: 'fac2', quantite: 2, prix_unitaire: 100, tva: 0, remise: 0 },
    { id: 'l5', company_id: 'comp-b', document_type: 'facture', document_id: 'fac1', quantite: 99, prix_unitaire: 999, tva: 0, remise: 0 }
  );
  db.data.ordres_fabrication.push({ id: 'ofab1', company_id: 'comp-a', statut: 'Planifié' });
  db.data.ecritures.push(
    { id: 'ec1', company_id: 'comp-a', devise: 'USD', debit: 500, credit: 0 },
    { id: 'ec2', company_id: 'comp-a', devise: 'USD', debit: 0, credit: 500 }
  );
  db.data['stock.inventaire'].push(
    { id: 's1', company_id: 'comp-a', unite: 'Pcs', entrees: 10, sorties: 2, stock_final: 8, seuil_alerte: 10 },
    { id: 's2', company_id: 'comp-a', unite: 'Kg', entrees: 5, sorties: 5, stock_final: 0, seuil_alerte: 2 },
    { id: 's3', company_id: 'comp-b', unite: 'Pcs', entrees: 500, sorties: 0, stock_final: 500, seuil_alerte: 1 }
  );
  db.data['stock.mouvements'].push(
    { id: 'm1', company_id: 'comp-a', type: 'entree' },
    { id: 'm2', company_id: 'comp-a', type: 'sortie' },
    { id: 'm3', company_id: 'comp-b', type: 'entree' }
  );

  // 1. Project
  const projectRes = await getErpDashboard(ownerA, 'project');
  assert.equal(projectRes.ok, true);
  if (projectRes.ok) {
    const d = projectRes.data as ProjectDashboardData;
    assert.equal(d.hasData, true);
    assert.deepEqual(d.totals, { projets: 2, taches: 2, tempsEntries: 2 });
    assert.equal(d.timeSummary?.unit, 'minutes');
    assert.equal(d.timeSummary?.totalValue, 120);
  }

  // 2. CRM
  const crmRes = await getErpDashboard(ownerA, 'crm');
  assert.equal(crmRes.ok, true);
  if (crmRes.ok) {
    const d = crmRes.data as CrmDashboardData;
    assert.equal(d.hasData, true);
    assert.deepEqual(d.totals, { clients: 1, opportunites: 2 });
    assert.deepEqual(d.pipelineByCurrency, [
      { currency: 'CDF', count: 1, totalAmount: 500000 },
      { currency: 'USD', count: 1, totalAmount: 1200 },
    ]);
  }

  // 3. HRM
  const hrmRes = await getErpDashboard(ownerA, 'hrm');
  assert.equal(hrmRes.ok, true);
  if (hrmRes.ok) {
    const d = hrmRes.data as HrDashboardData;
    assert.equal(d.hasData, true);
    assert.deepEqual(d.totals, { employes: 2, paies: 2 });
    assert.deepEqual(d.paiesByCurrency, [
      { currency: 'CDF', count: 1, totalAmount: 800000 },
      { currency: 'USD', count: 1, totalAmount: 2000 },
    ]);
  }

  // 4. Time
  const timeRes = await getErpDashboard(ownerA, 'time');
  assert.equal(timeRes.ok, true);
  if (timeRes.ok) {
    const d = timeRes.data as TimeDashboardData;
    assert.equal(d.hasData, true);
    assert.equal(d.totals.entries, 2);
    assert.equal(d.durationSummary?.totalValue, 120);
    assert.equal(d.durationSummary?.unit, 'minutes');
    assert.equal(d.dailySeries.length, 2);
  }

  // 5. Hiring
  const hiringRes = await getErpDashboard(ownerA, 'hiring');
  assert.equal(hiringRes.ok, true);
  if (hiringRes.ok) {
    const d = hiringRes.data as HiringDashboardData;
    assert.equal(d.hasData, true);
    assert.deepEqual(d.totals, { offres: 1, candidatures: 1 });
  }

  // 6. Employee
  const empRes = await getErpDashboard(ownerA, 'employee');
  assert.equal(empRes.ok, true);
  if (empRes.ok) {
    const d = empRes.data as EmployeeDashboardData;
    assert.equal(d.hasData, true);
    assert.equal(d.productionAllowed, true);
    assert.equal(d.totals.employes, 2);
    assert.equal(d.totals.taches, 2);
    assert.equal(d.timeSummary?.totalValue, 120);
  }

  // 7. Analytics
  const anaRes = await getErpDashboard(ownerA, 'analytics');
  assert.equal(anaRes.ok, true);
  if (anaRes.ok) {
    const d = anaRes.data as AnalyticsDashboardData;
    assert.equal(d.hasData, true);
    assert.equal(d.sections.stock.totalArticles, 2);
    assert.equal(d.sections.stock.alertCount, 1);
    assert.equal(d.sections.stock.ruptureCount, 1);
    assert.equal(d.sections.stock.byUnit.length, 2);
    assert.deepEqual(
      d.sections.stock.byUnit.map((u) => u.unite),
      ['Kg', 'Pcs']
    );
    assert.equal(d.sections.sales.commandesByCurrency[0].totalHt, 150);
    assert.equal(d.sections.sales.commandesByCurrency[0].taxAmount, 15);
    assert.equal(d.sections.sales.commandesByCurrency[0].totalTtc, 165);
    assert.equal(d.sections.sales.facturesByCurrency.length, 2);
    assert.equal(d.sections.accounting.balanceByCurrency[0].balanced, true);
    assert.equal(d.sections.hr.employesCount, 2);
  }

  // Empty company returns hasData: false and zero rows everywhere
  for (const type of ['project', 'crm', 'hrm', 'time', 'hiring', 'employee', 'analytics'] as const) {
    const emptyRes = await getErpDashboard(ownerEmpty, type);
    assert.equal(emptyRes.ok, true);
    if (emptyRes.ok) {
      assert.equal(emptyRes.data.hasData, false, `Expected hasData=false for empty ${type}`);
    }
  }
});

test('RBAC refusals block unauthorized dashboards and redact forbidden analytics/employee sections', async () => {
  const db = createFakeDashboardDb();
  clearErpSchemaCache();
  setErpDbAdapterForTests(db.adapter);

  // role_warehouse has dashboard + products + vendors + production:read (no hr, clients, analytics, accounting, sales)
  const warehouseMember = registerUser({
    id: 'u-warehouse-dash',
    email: 'warehouse-dash@dash.local',
    companyId: 'comp-a',
    role: 'member',
    rbacRoleId: 'role_warehouse',
  });

  // role_hr has dashboard + hr + analytics (no production, clients, products, sales, vendors, accounting)
  const hrMember = registerUser({
    id: 'u-hr-dash',
    email: 'hr-dash@dash.local',
    companyId: 'comp-a',
    role: 'member',
    rbacRoleId: 'role_hr',
  });

  // role_accountant has analytics + accounting + sales + vendors (no hr)
  const accountantMember = registerUser({
    id: 'u-accountant-dash',
    email: 'accountant-dash@dash.local',
    companyId: 'comp-a',
    role: 'member',
    rbacRoleId: 'role_accountant',
  });

  db.data.employes.push({ id: 'e1', company_id: 'comp-a', nom: 'Secret', statut: 'Actif' });
  db.data.paies.push({ id: 'p1', company_id: 'comp-a', statut: 'Payé', montant: 9999, devise: 'USD' });
  db.data.taches.push({ id: 't1', company_id: 'comp-a', titre: 'T1', statut: 'En cours' });
  db.data.ecritures.push(
    { id: 'ec1', company_id: 'comp-a', devise: 'USD', debit: 100, credit: 0 },
    { id: 'ec2', company_id: 'comp-a', devise: 'USD', debit: 0, credit: 100 }
  );

  for (const deniedType of ['hrm', 'hiring', 'employee', 'crm', 'analytics'] as const) {
    const res = await getErpDashboard(warehouseMember, deniedType);
    assert.equal(res.ok, false, `warehouseMember must be denied ${deniedType}`);
    if (!res.ok) assert.equal(res.status, 403);
  }

  for (const deniedType of ['project', 'time', 'crm'] as const) {
    const res = await getErpDashboard(hrMember, deniedType);
    assert.equal(res.ok, false, `hrMember must be denied ${deniedType}`);
    if (!res.ok) assert.equal(res.status, 403);
  }

  // role_hr employee dashboard hides production tasks/time
  const hrEmpRes = await getErpDashboard(hrMember, 'employee');
  assert.equal(hrEmpRes.ok, true);
  if (hrEmpRes.ok) {
    const d = hrEmpRes.data as EmployeeDashboardData;
    assert.equal(d.productionAllowed, false);
    assert.equal(d.totals.taches, null);
    assert.equal(d.totals.tempsEntries, null);
    assert.equal(d.tachesByStatus, null);
    assert.equal(d.timeSummary, null);
    assert.equal(d.totals.employes, 1);
  }

  // role_hr analytics shows only HR section
  const hrAnaRes = await getErpDashboard(hrMember, 'analytics');
  assert.equal(hrAnaRes.ok, true);
  if (hrAnaRes.ok) {
    const d = hrAnaRes.data as AnalyticsDashboardData;
    assert.equal(d.sections.hr.allowed, true);
    assert.equal(d.sections.hr.employesCount, 1);
    assert.equal(d.sections.stock.allowed, false);
    assert.equal(d.sections.sales.allowed, false);
    assert.equal(d.sections.purchases.allowed, false);
    assert.equal(d.sections.crm.allowed, false);
    assert.equal(d.sections.production.allowed, false);
    assert.equal(d.sections.accounting.allowed, false);
  }

  // role_accountant analytics hides HR section completely
  const anaRes = await getErpDashboard(accountantMember, 'analytics');
  if (anaRes.ok) {
    const d = anaRes.data as AnalyticsDashboardData;
    assert.equal(d.sections.accounting.allowed, true);
    assert.equal(d.sections.hr.allowed, false);
    assert.equal(d.sections.hr.employesCount, 0);
    assert.equal(d.sections.hr.paiesCount, 0);
  } else {
    assert.equal(anaRes.status, 403);
  }
});

test('analytics degrades stock section cleanly when stock tables are missing (42P01)', async () => {
  const db = createFakeDashboardDb({ missingStockTables: true });
  clearErpSchemaCache();
  setErpDbAdapterForTests(db.adapter);

  const owner = registerUser({
    id: 'u-owner-nostock',
    email: 'owner-nostock@dash.local',
    companyId: 'comp-ns',
    role: 'owner',
    rbacRoleId: 'role_admin',
  });
  db.data.clients.push({ id: 'c1', company_id: 'comp-ns', nom: 'Client NS', statut: 'Actif' });

  const res = await getErpDashboard(owner, 'analytics');
  assert.equal(res.ok, true);
  if (res.ok) {
    const d = res.data as AnalyticsDashboardData;
    assert.equal(d.sections.stock.allowed, true);
    assert.equal(d.sections.stock.available, false);
    assert.equal(d.sections.stock.totalArticles, 0);
    assert.equal(d.sections.crm.clientsCount, 1);
    assert.equal(d.hasData, true);
  }
});
