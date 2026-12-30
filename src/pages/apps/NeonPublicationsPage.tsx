import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Loader2,
  Newspaper,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { fetchErpList, type ErpColumnInfo } from '../../utils/erpApi';
import { NeonErpResourcePage } from './NeonErpResourcePage';

export type PublicationsTab = 'social' | 'contenu';

interface NeonPublicationsPageProps {
  defaultTab?: PublicationsTab;
}

function pickCol(columns: ErpColumnInfo[], candidates: string[]): string | null {
  for (const name of candidates) {
    if (columns.some((c) => c.name === name)) return name;
  }
  return null;
}

export function NeonPublicationsPage({ defaultTab = 'social' }: NeonPublicationsPageProps) {
  const { getAuthToken, navigate } = useAurora();
  const [activeTab, setActiveTab] = useState<PublicationsTab>(defaultTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [columns, setColumns] = useState<ErpColumnInfo[]>([]);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchErpList('publications', { page: 1, pageSize: 50 }, getAuthToken());
    if (!res.ok) {
      setError(res.error);
      setItems([]);
      setLoading(false);
      return;
    }
    setTableName(res.data.table);
    setColumns(Array.isArray(res.data.columns) ? res.data.columns : []);
    setItems(Array.isArray(res.data.items) ? res.data.items : []);
    setLoading(false);
  }, [getAuthToken]);

  useEffect(() => {
    if (activeTab === 'social') {
      void loadFeed();
    }
  }, [activeTab, loadFeed]);

  const mapping = useMemo(
    () => ({
      title: pickCol(columns, ['titre', 'title', 'sujet', 'nom']),
      content: pickCol(columns, ['contenu', 'content', 'texte', 'corps', 'description', 'body']),
      author: pickCol(columns, ['auteur', 'author', 'auteur_id', 'user_name', 'user_id']),
      status: pickCol(columns, ['statut', 'status', 'etat']),
      type: pickCol(columns, ['type', 'categorie', 'category', 'canal']),
    }),
    [columns]
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Social & Contenu
            </h1>
            {tableName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                <Database className="w-3 h-3" /> erp.{tableName}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Fil interne et gestion des publications enregistrées dans Neon (erp.publications).
          </p>
        </div>

        {activeTab === 'social' && (
          <button
            type="button"
            onClick={() => void loadFeed()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--aurora-border)] pb-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('social');
            navigate('/apps/social');
          }}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
            activeTab === 'social'
              ? 'bg-[var(--aurora-primary)] text-white'
              : 'border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Share2 className="w-3.5 h-3.5" />
          Fil Social
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('contenu');
            navigate('/apps/content');
          }}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
            activeTab === 'contenu'
              ? 'bg-[var(--aurora-primary)] text-white'
              : 'border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Newspaper className="w-3.5 h-3.5" />
          Gestion du contenu
        </button>
      </div>

      {activeTab === 'contenu' ? (
        <NeonErpResourcePage
          resource="publications"
          title="Contenu & Publications"
          subtitle="Création, modification et suppression dans erp.publications."
          module="dashboard"
          embedded
        />
      ) : loading ? (
        <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
          <span className="text-xs font-medium">Chargement des publications depuis Neon...</span>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            Impossible de charger les publications
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">{error}</p>
          <button
            type="button"
            onClick={() => void loadFeed()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Réessayer
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] py-16 px-6 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
            <Share2 className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-white">Aucune donnée</div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
            Aucune publication n&apos;existe encore dans erp.publications pour votre entreprise.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveTab('contenu');
              navigate('/apps/content');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
          >
            Créer une publication
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((row) => {
            const title = mapping.title ? String(row[mapping.title] ?? 'Publication') : `Publication #${String(row.id ?? '')}`;
            const body = mapping.content ? String(row[mapping.content] ?? '') : '';
            const author = mapping.author && row[mapping.author] ? String(row[mapping.author]) : '';
            const status = mapping.status && row[mapping.status] ? String(row[mapping.status]) : '';
            const type = mapping.type && row[mapping.type] ? String(row[mapping.type]) : '';
            const created = row.created_at ? new Date(String(row.created_at)) : null;

            return (
              <article
                key={String(row.id)}
                className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">{title}</h2>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      {author && <span>{author}</span>}
                      {created && !Number.isNaN(created.getTime()) && (
                        <span className="font-mono-num">
                          {created.toLocaleDateString('fr-FR', {
                            year: 'numeric',
                            month: 'short',
                            day: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {type && (
                      <span className="px-2 py-0.5 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        {type}
                      </span>
                    )}
                    {status && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                        {status}
                      </span>
                    )}
                  </div>
                </div>
                {body && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {body}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
