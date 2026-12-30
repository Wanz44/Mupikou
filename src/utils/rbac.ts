export type ErpModule =
  | 'dashboard'
  | 'products'
  | 'vendors'
  | 'sales'
  | 'support'
  | 'analytics'
  | 'clients'
  | 'marketplace'
  | 'admin'
  | 'production'
  | 'accounting'
  | 'hr';

export type ErpAction =
  | 'read'
  | 'create'
  | 'update'
  | 'delete'
  | 'adjust_stock'
  | 'export'
  | 'sync'
  | 'read_logs'
  | 'approve';

export interface ErpPermission {
  id: string; // e.g., 'sales:create'
  module: ErpModule;
  action: ErpAction;
  descriptionEn: string;
  descriptionFr: string;
  tier: 'core' | 'erp';
}

export interface ErpRole {
  id: string;
  name: string;
  descriptionEn: string;
  descriptionFr: string;
  isSystem?: boolean;
  permissionIds: string[];
}

export interface ErpEmployee {
  id: string;
  name: string;
  email: string;
  roleId: string;
  department: string;
  location: string;
  status: 'Active' | 'Suspended';
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  roleName: string;
  action: string;
  module: ErpModule;
  details: string;
}

export interface ManufacturingBomLine {
  materialSku: string;
  materialName: string;
  qtyPerUnit: number;
  unitCost: number;
  linkedProductId?: string;
}

export interface ManufacturingOrder {
  id: string;
  reference: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  completedQty: number;
  workcenter: string;
  warehouse: 'Kinshasa' | 'Lubumbashi' | 'Rotterdam';
  status: 'Planned' | 'In Progress' | 'QC Ready' | 'Completed';
  scheduledDate: string;
  supervisor: string;
  routingSteps: string[];
  currentStepIndex: number;
  bom: ManufacturingBomLine[];
}

export interface AccountingEntry {
  id: string;
  date: string;
  type: 'Income' | 'Expense' | 'Treasury Transfer';
  category: string;
  reference: string;
  description: string;
  amount: number;
  account: 'Rawbank Kinshasa' | 'Equity BCDC' | 'ING Rotterdam';
  reconciled: boolean;
  createdBy: string;
}

export const ERP_MODULES_META: Array<{
  id: ErpModule;
  labelEn: string;
  labelFr: string;
  tier: 'core' | 'erp';
}> = [
  { id: 'dashboard', labelEn: 'Dashboard', labelFr: 'Tableau de bord', tier: 'core' },
  { id: 'products', labelEn: 'Products & Stock', labelFr: 'Produits & Stocks', tier: 'core' },
  { id: 'vendors', labelEn: 'Vendors & Suppliers', labelFr: 'Fournisseurs', tier: 'core' },
  { id: 'sales', labelEn: 'Sales & Orders', labelFr: 'Ventes & Commandes', tier: 'core' },
  { id: 'support', labelEn: 'Customer Support', labelFr: 'Support Client', tier: 'core' },
  { id: 'analytics', labelEn: 'Analytics & Reports', labelFr: 'Analytique & Rapports', tier: 'core' },
  { id: 'clients', labelEn: 'Clients & CRM', labelFr: 'Clients & CRM', tier: 'core' },
  { id: 'marketplace', labelEn: 'Marketplace Sync', labelFr: 'Intégrations Marketplace', tier: 'core' },
  { id: 'admin', labelEn: 'System Admin & RBAC', labelFr: 'Administration Système', tier: 'core' },
  { id: 'production', labelEn: 'Manufacturing & OF', labelFr: 'Fabrication & Production', tier: 'erp' },
  { id: 'accounting', labelEn: 'Accounting & Finance', labelFr: 'Comptabilité & Finance', tier: 'erp' },
  { id: 'hr', labelEn: 'Human Resources', labelFr: 'Ressources Humaines', tier: 'erp' },
];

export const ERP_PERMISSIONS: ErpPermission[] = [
  // 1. Dashboard (1)
  { id: 'dashboard:read', module: 'dashboard', action: 'read', descriptionEn: 'View executive & operational dashboard', descriptionFr: 'Consulter le tableau de bord', tier: 'core' },
  // 2. Products & Stock (5)
  { id: 'products:read', module: 'products', action: 'read', descriptionEn: 'View catalog SKUs & warehouse stock', descriptionFr: 'Consulter les produits et niveaux de stock', tier: 'core' },
  { id: 'products:create', module: 'products', action: 'create', descriptionEn: 'Publish new catalog products', descriptionFr: 'Créer de nouveaux produits', tier: 'core' },
  { id: 'products:update', module: 'products', action: 'update', descriptionEn: 'Edit pricing, metadata & thresholds', descriptionFr: 'Modifier fiches, tarifs et seuils', tier: 'core' },
  { id: 'products:delete', module: 'products', action: 'delete', descriptionEn: 'Archive or delete catalog products', descriptionFr: 'Supprimer des produits du catalogue', tier: 'core' },
  { id: 'products:adjust_stock', module: 'products', action: 'adjust_stock', descriptionEn: 'Adjust stock, transfer hubs & import CSV', descriptionFr: 'Ajuster les stocks, transférer et importer CSV', tier: 'core' },
  // 3. Vendors (4)
  { id: 'vendors:read', module: 'vendors', action: 'read', descriptionEn: 'View suppliers & purchase orders', descriptionFr: 'Consulter les fournisseurs et bons de commande', tier: 'core' },
  { id: 'vendors:create', module: 'vendors', action: 'create', descriptionEn: 'Issue supplier purchase orders', descriptionFr: 'Créer des bons de commande fournisseurs', tier: 'core' },
  { id: 'vendors:update', module: 'vendors', action: 'update', descriptionEn: 'Receive shipments & update vendors', descriptionFr: 'Réceptionner les livraisons fournisseurs', tier: 'core' },
  { id: 'vendors:delete', module: 'vendors', action: 'delete', descriptionEn: 'Remove vendor records', descriptionFr: 'Supprimer des fournisseurs', tier: 'core' },
  // 4. Sales & Orders (5)
  { id: 'sales:read', module: 'sales', action: 'read', descriptionEn: 'View customer orders, quotes & invoices', descriptionFr: 'Consulter les commandes, devis et factures', tier: 'core' },
  { id: 'sales:create', module: 'sales', action: 'create', descriptionEn: 'Create manual orders & invoices', descriptionFr: 'Créer des commandes et factures', tier: 'core' },
  { id: 'sales:update', module: 'sales', action: 'update', descriptionEn: 'Update fulfillment statuses & refunds', descriptionFr: 'Mettre à jour les statuts et remboursements', tier: 'core' },
  { id: 'sales:delete', module: 'sales', action: 'delete', descriptionEn: 'Cancel or remove orders', descriptionFr: 'Annuler ou supprimer des commandes', tier: 'core' },
  { id: 'sales:export', module: 'sales', action: 'export', descriptionEn: 'Export sales & invoice reports', descriptionFr: 'Exporter les rapports de ventes', tier: 'core' },
  // 5. Support (4)
  { id: 'support:read', module: 'support', action: 'read', descriptionEn: 'View customer tickets, chat & inbox', descriptionFr: 'Consulter les messages et tickets support', tier: 'core' },
  { id: 'support:create', module: 'support', action: 'create', descriptionEn: 'Send replies & open support threads', descriptionFr: 'Répondre aux clients et ouvrir des tickets', tier: 'core' },
  { id: 'support:update', module: 'support', action: 'update', descriptionEn: 'Resolve or escalate support cases', descriptionFr: 'Mettre à jour et clôturer les tickets', tier: 'core' },
  { id: 'support:delete', module: 'support', action: 'delete', descriptionEn: 'Delete archived support threads', descriptionFr: 'Supprimer des fils de support', tier: 'core' },
  // 6. Analytics (2)
  { id: 'analytics:read', module: 'analytics', action: 'read', descriptionEn: 'Access KPIs, margin & revenue charts', descriptionFr: 'Consulter les analyses et graphiques', tier: 'core' },
  { id: 'analytics:export', module: 'analytics', action: 'export', descriptionEn: 'Export analytics datasets', descriptionFr: 'Exporter les jeux de données analytiques', tier: 'core' },
  // 7. Clients / CRM (4)
  { id: 'clients:read', module: 'clients', action: 'read', descriptionEn: 'View CRM pipeline, leads & accounts', descriptionFr: 'Consulter le pipeline CRM et les clients', tier: 'core' },
  { id: 'clients:create', module: 'clients', action: 'create', descriptionEn: 'Create new CRM contacts & deals', descriptionFr: 'Créer des contacts et opportunités CRM', tier: 'core' },
  { id: 'clients:update', module: 'clients', action: 'update', descriptionEn: 'Advance deal stages & update accounts', descriptionFr: 'Faire évoluer les opportunités commerciales', tier: 'core' },
  { id: 'clients:delete', module: 'clients', action: 'delete', descriptionEn: 'Remove CRM leads or contacts', descriptionFr: 'Supprimer des contacts CRM', tier: 'core' },
  // 8. Marketplace (2)
  { id: 'marketplace:read', module: 'marketplace', action: 'read', descriptionEn: 'View storefront & external channel status', descriptionFr: 'Consulter la boutique et canaux externes', tier: 'core' },
  { id: 'marketplace:sync', module: 'marketplace', action: 'sync', descriptionEn: 'Synchronize marketplace listings & catalog', descriptionFr: 'Synchroniser les catalogues marketplace', tier: 'core' },
  // 9. Admin & RBAC (5 -> total 32 core permissions)
  { id: 'admin:read', module: 'admin', action: 'read', descriptionEn: 'Access users, roles & security settings', descriptionFr: 'Accéder à la console utilisateurs & rôles', tier: 'core' },
  { id: 'admin:create', module: 'admin', action: 'create', descriptionEn: 'Create employee accounts & custom roles', descriptionFr: 'Créer des employés et des rôles personnalisés', tier: 'core' },
  { id: 'admin:update', module: 'admin', action: 'update', descriptionEn: 'Modify role permissions & assign employees', descriptionFr: 'Modifier les permissions et affecter les rôles', tier: 'core' },
  { id: 'admin:delete', module: 'admin', action: 'delete', descriptionEn: 'Suspend employees or delete custom roles', descriptionFr: 'Suspendre des comptes ou supprimer des rôles', tier: 'core' },
  { id: 'admin:read_logs', module: 'admin', action: 'read_logs', descriptionEn: 'Inspect immutable ERP audit logs', descriptionFr: 'Consulter les journaux d’audit système', tier: 'core' },
  // 10. Production / Fabrication (5)
  { id: 'production:read', module: 'production', action: 'read', descriptionEn: 'View manufacturing orders & BOMs', descriptionFr: 'Consulter les ordres de fabrication (OF) et gammes', tier: 'erp' },
  { id: 'production:create', module: 'production', action: 'create', descriptionEn: 'Schedule new manufacturing orders', descriptionFr: 'Créer de nouveaux ordres de fabrication', tier: 'erp' },
  { id: 'production:update', module: 'production', action: 'update', descriptionEn: 'Advance workshop routing & progress', descriptionFr: 'Mettre à jour l’avancement des ateliers', tier: 'erp' },
  { id: 'production:approve', module: 'production', action: 'approve', descriptionEn: 'Approve QC & convert OF to finished stock', descriptionFr: 'Valider la qualité et entrer les produits finis', tier: 'erp' },
  { id: 'production:delete', module: 'production', action: 'delete', descriptionEn: 'Cancel or remove manufacturing orders', descriptionFr: 'Annuler ou supprimer des OF', tier: 'erp' },
  // 11. Accounting / Finance (4)
  { id: 'accounting:read', module: 'accounting', action: 'read', descriptionEn: 'View treasury, expenses & margin ledger', descriptionFr: 'Consulter la trésorerie, les frais et marges', tier: 'erp' },
  { id: 'accounting:create', module: 'accounting', action: 'create', descriptionEn: 'Record expense reports & cash entries', descriptionFr: 'Saisir des notes de frais et écritures', tier: 'erp' },
  { id: 'accounting:update', module: 'accounting', action: 'update', descriptionEn: 'Reconcile bank statements & entries', descriptionFr: 'Effectuer le rapprochement bancaire', tier: 'erp' },
  { id: 'accounting:export', module: 'accounting', action: 'export', descriptionEn: 'Export financial & margin statements', descriptionFr: 'Exporter les bilans et écritures comptables', tier: 'erp' },
  // 12. HR (4)
  { id: 'hr:read', module: 'hr', action: 'read', descriptionEn: 'View employee records, time & payroll', descriptionFr: 'Consulter les fiches employés, pointage et paie', tier: 'erp' },
  { id: 'hr:create', module: 'hr', action: 'create', descriptionEn: 'Create hiring openings & HR goals', descriptionFr: 'Créer des offres d’emploi et objectifs RH', tier: 'erp' },
  { id: 'hr:update', module: 'hr', action: 'update', descriptionEn: 'Approve leave & disburse payroll runs', descriptionFr: 'Valider les congés et lancer la paie', tier: 'erp' },
  { id: 'hr:delete', module: 'hr', action: 'delete', descriptionEn: 'Remove obsolete HR records', descriptionFr: 'Supprimer des dossiers RH obsolètes', tier: 'erp' },
];

export const ALL_PERMISSION_IDS = ERP_PERMISSIONS.map((p) => p.id);
export const VALID_PERMISSION_ID_SET = new Set<string>(ALL_PERMISSION_IDS);

export function isValidPermissionId(raw: unknown): raw is string {
  return typeof raw === 'string' && VALID_PERMISSION_ID_SET.has(raw);
}

/**
 * Single unified permission check used across APIs, sidebar navigation, and UI buttons.
 * An empty permission set always returns false (no fallback to defaults).
 */
export function hasPermissionId(
  permissionIds: readonly string[] | ReadonlySet<string> | null | undefined,
  permissionId: string
): boolean {
  if (!permissionIds || !permissionId) return false;
  if (permissionIds instanceof Set) {
    return permissionIds.has(permissionId);
  }
  return Array.isArray(permissionIds) && permissionIds.includes(permissionId);
}

export const INITIAL_ERP_ROLES: ErpRole[] = [
  {
    id: 'role_admin',
    name: 'Administrateur',
    descriptionEn: 'Full executive control across Sales, Stock, Production, Finance, HR & RBAC.',
    descriptionFr: 'Accès total sur Ventes, Stock, Production, Comptabilité, RH et Administration.',
    isSystem: true,
    permissionIds: [...ALL_PERMISSION_IDS],
  },
  {
    id: 'role_production',
    name: 'Responsable Production',
    descriptionEn: 'Manages manufacturing orders, routing, raw material consumption & QC approval.',
    descriptionFr: 'Pilote les ordres de fabrication, gammes opératoires, consommation matière et qualité.',
    isSystem: true,
    permissionIds: [
      'dashboard:read',
      'production:read',
      'production:create',
      'production:update',
      'production:approve',
      'production:delete',
      'products:read',
      'products:update',
      'products:adjust_stock',
      'vendors:read',
      'sales:read',
    ],
  },
  {
    id: 'role_warehouse',
    name: 'Magasinier',
    descriptionEn: 'Executes stock receipts, inter-warehouse transfers, CSV audits & monitors OF needs.',
    descriptionFr: 'Gère les entrées/sorties de stock, transferts entrepôts, réceptions et besoins OF.',
    isSystem: true,
    permissionIds: [
      'dashboard:read',
      'products:read',
      'products:create',
      'products:update',
      'products:adjust_stock',
      'vendors:read',
      'vendors:create',
      'vendors:update',
      'production:read',
    ],
  },
  {
    id: 'role_sales',
    name: 'Commercial',
    descriptionEn: 'Handles CRM pipeline, quotes, customer orders, invoices & checks stock availability.',
    descriptionFr: 'Gère le CRM, devis, commandes clients, facturation et consulte la disponibilité stock.',
    isSystem: true,
    permissionIds: [
      'dashboard:read',
      'sales:read',
      'sales:create',
      'sales:update',
      'sales:export',
      'clients:read',
      'clients:create',
      'clients:update',
      'support:read',
      'support:create',
      'support:update',
      'marketplace:read',
      'marketplace:sync',
      'products:read',
      'accounting:read',
      'analytics:read',
    ],
  },
  {
    id: 'role_accounting',
    name: 'Comptable',
    descriptionEn: 'Controls treasury, expenses, bank reconciliation, margins & reads sales/payroll.',
    descriptionFr: 'Pilote la trésorerie, notes de frais, rapprochement bancaire et marges.',
    isSystem: true,
    permissionIds: [
      'dashboard:read',
      'accounting:read',
      'accounting:create',
      'accounting:update',
      'accounting:export',
      'sales:read',
      'sales:export',
      'products:read',
      'vendors:read',
      'hr:read',
      'analytics:read',
      'analytics:export',
    ],
  },
  {
    id: 'role_hr',
    name: 'RH',
    descriptionEn: 'Manages employee records, attendance, hiring pipeline & payroll disbursement.',
    descriptionFr: 'Gère les fiches employés, recrutement, congés, pointage et bulletins de paie.',
    isSystem: true,
    permissionIds: [
      'dashboard:read',
      'hr:read',
      'hr:create',
      'hr:update',
      'hr:delete',
      'analytics:read',
    ],
  },
];

export const INITIAL_ERP_EMPLOYEES: ErpEmployee[] = [
  {
    id: 'emp_01',
    name: 'Captain Wanz (DG)',
    email: 'captain@mupikou.io',
    roleId: 'role_admin',
    department: 'Direction Générale',
    location: 'Kinshasa',
    status: 'Active',
  },
  {
    id: 'emp_02',
    name: 'Marie Kabila',
    email: 'm.kabila@mupikou.io',
    roleId: 'role_production',
    department: 'Atelier & Production',
    location: 'Kinshasa',
    status: 'Active',
  },
  {
    id: 'emp_03',
    name: 'Patrick Mukendi',
    email: 'p.mukendi@mupikou.io',
    roleId: 'role_warehouse',
    department: 'Logistique & Entrepôts',
    location: 'Lubumbashi',
    status: 'Active',
  },
  {
    id: 'emp_04',
    name: 'Claire Mbombo',
    email: 'c.mbombo@mupikou.io',
    roleId: 'role_sales',
    department: 'Ventes & CRM',
    location: 'Kinshasa',
    status: 'Active',
  },
  {
    id: 'emp_05',
    name: 'David Nzita',
    email: 'd.nzita@mupikou.io',
    roleId: 'role_accounting',
    department: 'Comptabilité & Finance',
    location: 'Rotterdam',
    status: 'Active',
  },
  {
    id: 'emp_06',
    name: 'Sarah Banza',
    email: 's.banza@mupikou.io',
    roleId: 'role_hr',
    department: 'Ressources Humaines',
    location: 'Kinshasa',
    status: 'Active',
  },
];

export const INITIAL_MANUFACTURING_ORDERS: ManufacturingOrder[] = [
  {
    id: 'OF-2026-101',
    reference: 'LOT-SHANTY-Q4',
    productId: '1',
    productName: 'Shanty Cotton Seat',
    sku: 'AUR-SC-01',
    quantity: 12,
    completedQty: 8,
    workcenter: 'Ligne Sellerie Kinshasa-A',
    warehouse: 'Kinshasa',
    status: 'In Progress',
    scheduledDate: 'Dec 18, 2026',
    supervisor: 'Marie Kabila',
    routingSteps: ['Découpe structure bois', 'Soudure piètement acier', 'Rembourrage & couture coton', 'Contrôle qualité final'],
    currentStepIndex: 2,
    bom: [
      { materialSku: 'MAT-WOOD-OAK', materialName: 'Chêne massif séché (m³)', qtyPerUnit: 0.45, unitCost: 140 },
      { materialSku: 'MAT-COT-CHAR', materialName: 'Tissu coton épais Charbon (m²)', qtyPerUnit: 4.5, unitCost: 22 },
      { materialSku: 'MAT-STL-LEG', materialName: 'Kit pieds acier mat (jeu de 4)', qtyPerUnit: 1, unitCost: 48 },
    ],
  },
  {
    id: 'OF-2026-102',
    reference: 'LOT-RUSTIC-REFILL',
    productId: '3',
    productName: 'Rustic Rubber Chair',
    sku: 'AUR-RR-03',
    quantity: 20,
    completedQty: 20,
    workcenter: 'Atelier Menuiserie Kinshasa-B',
    warehouse: 'Kinshasa',
    status: 'QC Ready',
    scheduledDate: 'Dec 16, 2026',
    supervisor: 'Marie Kabila',
    routingSteps: ['Tournage pieds chêne', 'Moulage assise ergonomique', 'Vernis & finition ocre', 'Contrôle qualité final'],
    currentStepIndex: 3,
    bom: [
      { materialSku: 'MAT-OAK-LEG', materialName: 'Pieds chêne scandinave (set)', qtyPerUnit: 1, unitCost: 54 },
      { materialSku: 'MAT-WEAVE-OCH', materialName: 'Toile tissée ocre haute densité', qtyPerUnit: 2.2, unitCost: 34 },
    ],
  },
  {
    id: 'OF-2026-103',
    reference: 'LOT-SOFT-COUCH',
    productId: '2',
    productName: 'Practical Soft Couch',
    sku: 'AUR-PS-02',
    quantity: 15,
    completedQty: 0,
    workcenter: 'Ligne Capitonnage Lubumbashi',
    warehouse: 'Lubumbashi',
    status: 'Planned',
    scheduledDate: 'Dec 22, 2026',
    supervisor: 'Marie Kabila',
    routingSteps: ['Assemblage châssis noyer', 'Pose sangles élastiques', 'Capitonnage velours', 'Contrôle qualité final'],
    currentStepIndex: 0,
    bom: [
      { materialSku: 'MAT-WALNUT-FRM', materialName: 'Cadre noyer assemblé', qtyPerUnit: 1, unitCost: 42 },
      { materialSku: 'MAT-VEL-EMR', materialName: 'Velours émeraude capitonné (m²)', qtyPerUnit: 3.8, unitCost: 14 },
    ],
  },
  {
    id: 'OF-2026-104',
    reference: 'LOT-METAL-SOFA-DONE',
    productId: '5',
    productName: 'Unbranded Metal Sofa',
    sku: 'AUR-UM-05',
    quantity: 10,
    completedQty: 10,
    workcenter: 'Atelier Métal Kinshasa-C',
    warehouse: 'Kinshasa',
    status: 'Completed',
    scheduledDate: 'Dec 10, 2026',
    supervisor: 'Marie Kabila',
    routingSteps: ['Cintrage tube acier', 'Thermolaquage mat', 'Montage coussin taupe', 'Contrôle qualité final'],
    currentStepIndex: 3,
    bom: [
      { materialSku: 'MAT-TUBE-STL', materialName: 'Acier tubulaire thermolaqué (m)', qtyPerUnit: 6, unitCost: 5.5 },
      { materialSku: 'MAT-FOAM-HR', materialName: 'Mousse haute résilience', qtyPerUnit: 2, unitCost: 12 },
    ],
  },
];

export const INITIAL_ACCOUNTING_ENTRIES: AccountingEntry[] = [
  {
    id: 'ACC-2026-401',
    date: 'Dec 13, 2026',
    type: 'Income',
    category: 'Ventes B2B & Boutique',
    reference: 'INV-2026-089',
    description: 'Règlement facture Northstar Labs Inc.',
    amount: 12966,
    account: 'ING Rotterdam',
    reconciled: true,
    createdBy: 'David Nzita',
  },
  {
    id: 'ACC-2026-402',
    date: 'Dec 12, 2026',
    type: 'Expense',
    category: 'Matières premières & Approvisionnement',
    reference: 'PO-2026-118',
    description: 'Achat lots bois chêne & tissus — Wanz Timber Congo',
    amount: 4850,
    account: 'Rawbank Kinshasa',
    reconciled: true,
    createdBy: 'David Nzita',
  },
  {
    id: 'ACC-2026-403',
    date: 'Dec 11, 2026',
    type: 'Expense',
    category: 'Frais de production & Énergie',
    reference: 'OF-2026-101',
    description: 'Consommation atelier & maintenance machines Kinshasa-A',
    amount: 1420,
    account: 'Rawbank Kinshasa',
    reconciled: false,
    createdBy: 'Marie Kabila',
  },
  {
    id: 'ACC-2026-404',
    date: 'Dec 10, 2026',
    type: 'Income',
    category: 'Commandes Clients',
    reference: '#AUR-4821',
    description: 'Encaissement commande mobiliers Koto Hospitality',
    amount: 7450,
    account: 'Equity BCDC',
    reconciled: false,
    createdBy: 'Claire Mbombo',
  },
  {
    id: 'ACC-2026-405',
    date: 'Dec 08, 2026',
    type: 'Expense',
    category: 'Logistique & Fret International',
    reference: 'TR-KIN-LUB',
    description: 'Transport sécurisé inter-entrepôts Kinshasa ↔ Lubumbashi',
    amount: 960,
    account: 'Equity BCDC',
    reconciled: true,
    createdBy: 'Patrick Mukendi',
  },
];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'AUD-1001',
    timestamp: 'Dec 13, 2026 · 09:45',
    userId: 'emp_01',
    userName: 'Captain Wanz (DG)',
    roleName: 'Administrateur',
    action: 'rbac:bootstrap',
    module: 'admin',
    details: 'Initialisation de la matrice RBAC 3 niveaux (6 rôles, 45 permissions ERP)',
  },
  {
    id: 'AUD-1002',
    timestamp: 'Dec 13, 2026 · 09:12',
    userId: 'emp_02',
    userName: 'Marie Kabila',
    roleName: 'Responsable Production',
    action: 'production:update',
    module: 'production',
    details: 'OF-2026-102 (Rustic Rubber Chair) passé en contrôle qualité (20/20 unités)',
  },
  {
    id: 'AUD-1003',
    timestamp: 'Dec 12, 2026 · 16:30',
    userId: 'emp_03',
    userName: 'Patrick Mukendi',
    roleName: 'Magasinier',
    action: 'products:adjust_stock',
    module: 'products',
    details: 'Réception PO-2026-118 : +15 unités Shanty Cotton Seat (Entrepôt Kinshasa)',
  },
  {
    id: 'AUD-1004',
    timestamp: 'Dec 12, 2026 · 14:15',
    userId: 'emp_05',
    userName: 'David Nzita',
    roleName: 'Comptable',
    action: 'accounting:update',
    module: 'accounting',
    details: 'Rapprochement bancaire validé sur ING Rotterdam (INV-2026-089 · $12,966)',
  },
];

export function hasPermission(
  role: ErpRole | null | undefined,
  action: ErpAction,
  module: ErpModule
): boolean {
  if (!role) return false;
  return hasPermissionId(role.permissionIds, `${module}:${action}`);
}

export function canReadModule(
  role: ErpRole | null | undefined,
  module: ErpModule
): boolean {
  return hasPermission(role, 'read', module);
}

export function getRequiredModuleForPath(path: string): ErpModule | null {
  if (path === '/' || path === '/dashboard/ecommerce' || path === '/dashboard/stock') return 'dashboard';
  if (path === '/dashboard/analytics') return 'analytics';
  if (
    path === '/dashboard/crm' ||
    path.startsWith('/apps/crm') ||
    path.startsWith('/ventes/clients') ||
    path.startsWith('/ventes/opportunites')
  ) {
    return 'clients';
  }
  if (
    path === '/dashboard/project' ||
    path === '/dashboard/time-tracker' ||
    path.startsWith('/apps/project') ||
    path.startsWith('/apps/kanban') ||
    path.startsWith('/apps/time-tracker')
  ) {
    return 'production';
  }
  if (
    path === '/dashboard/hrm' ||
    path === '/dashboard/hiring' ||
    path === '/dashboard/employee' ||
    path.startsWith('/apps/hrm') ||
    path.startsWith('/apps/hiring')
  ) {
    return 'hr';
  }
  if (path.startsWith('/apps/production')) return 'production';
  if (path.startsWith('/apps/accounting')) return 'accounting';
  if (path.startsWith('/apps/admin')) return 'admin';
  if (path.startsWith('/apps/invoice') || path.startsWith('/ventes/')) return 'sales';
  if (
    path.startsWith('/stock/') ||
    path.startsWith('/apps/ecommerce/admin/product-list') ||
    path.startsWith('/apps/ecommerce/admin/product-listing') ||
    path.startsWith('/apps/ecommerce/admin/stock-movements') ||
    path.startsWith('/apps/ecommerce/admin/warehouses')
  ) {
    return 'products';
  }
  if (path.startsWith('/achats/') || path.startsWith('/apps/ecommerce/admin/purchase-orders')) {
    return 'vendors';
  }
  if (path.startsWith('/apps/ecommerce/admin/')) {
    return 'sales';
  }
  if (path.startsWith('/apps/ecommerce/customer/')) {
    return 'marketplace';
  }
  if (
    path.startsWith('/apps/members') ||
    path.startsWith('/apps/chat') ||
    path.startsWith('/apps/calendar') ||
    path.startsWith('/apps/scheduler') ||
    path.startsWith('/apps/events') ||
    path.startsWith('/apps/social') ||
    path.startsWith('/apps/content') ||
    path === '/pages/notifications'
  ) {
    return 'dashboard';
  }
  if (path.startsWith('/apps/email')) {
    return 'support';
  }
  return null;
}

const AUTHORIZED_LANDING_CANDIDATES: ReadonlyArray<{ permissionId: string; path: string }> = [
  { permissionId: 'dashboard:read', path: '/dashboard/stock' },
  { permissionId: 'products:read', path: '/stock/articles' },
  { permissionId: 'vendors:read', path: '/achats/bons-de-commande' },
  { permissionId: 'sales:read', path: '/ventes/commandes' },
  { permissionId: 'clients:read', path: '/ventes/opportunites' },
  { permissionId: 'production:read', path: '/apps/production/orders' },
  { permissionId: 'accounting:read', path: '/apps/accounting/treasury' },
  { permissionId: 'hr:read', path: '/apps/hrm/payroll' },
  { permissionId: 'analytics:read', path: '/dashboard/analytics' },
  { permissionId: 'support:read', path: '/apps/email/inbox' },
  { permissionId: 'admin:read', path: '/apps/admin/users' },
];

/**
 * Returns the first workspace route authorized by the role's permission set,
 * or null if the user has no module access at all.
 */
export function getFirstAuthorizedPath(
  permissionIds: readonly string[] | ReadonlySet<string> | null | undefined
): string | null {
  for (const candidate of AUTHORIZED_LANDING_CANDIDATES) {
    if (hasPermissionId(permissionIds, candidate.permissionId)) {
      return candidate.path;
    }
  }
  return null;
}

export function computeManufacturingMetrics(orders: ManufacturingOrder[]) {
  let totalPlanned = 0;
  let totalCompleted = 0;
  let inProgressCount = 0;
  let qcReadyCount = 0;
  let completedCount = 0;
  let estimatedBomCost = 0;

  for (const ofItem of orders) {
    totalPlanned += ofItem.quantity;
    totalCompleted += ofItem.completedQty;
    if (ofItem.status === 'In Progress') inProgressCount += 1;
    if (ofItem.status === 'QC Ready') qcReadyCount += 1;
    if (ofItem.status === 'Completed') completedCount += 1;
    const unitCost = ofItem.bom.reduce((s, line) => s + line.qtyPerUnit * line.unitCost, 0);
    estimatedBomCost += unitCost * ofItem.quantity;
  }

  const efficiencyPct = totalPlanned > 0 ? Math.round((totalCompleted / totalPlanned) * 100) : 0;
  return {
    totalOrders: orders.length,
    inProgressCount,
    qcReadyCount,
    completedCount,
    totalPlanned,
    totalCompleted,
    efficiencyPct,
    estimatedBomCost: Number(estimatedBomCost.toFixed(2)),
  };
}

export function computeAccountingSummary(entries: AccountingEntry[]) {
  let totalIncome = 0;
  let totalExpenses = 0;
  let reconciledCount = 0;

  for (const e of entries) {
    if (e.type === 'Income') totalIncome += e.amount;
    if (e.type === 'Expense') totalExpenses += e.amount;
    if (e.reconciled) reconciledCount += 1;
  }

  const netCashflow = totalIncome - totalExpenses;
  const marginPct = totalIncome > 0 ? Number((((totalIncome - totalExpenses) / totalIncome) * 100).toFixed(1)) : 0;
  const unreconciledCount = entries.length - reconciledCount;

  return {
    totalIncome,
    totalExpenses,
    netCashflow,
    marginPct,
    reconciledCount,
    unreconciledCount,
  };
}
