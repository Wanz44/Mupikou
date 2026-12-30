import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Hash,
  Loader2,
  Lock,
  MessageSquare,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import {
  deleteMessageItem,
  fetchCompanyMembersDirectory,
  fetchMessagesList,
  sendMessageItem,
  updateMessageItem,
  type CompanyMemberDirectoryItem,
  type MessageColumnMapping,
} from '../../utils/erpApi';

function parseMemberIds(raw: unknown): string[] {
  if (raw === null || raw === undefined || raw === '') return [];
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim()).filter(Boolean);
  const str = String(raw).trim();
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
    } catch {
      // ignore
    }
  }
  if (str.startsWith('{') && str.endsWith('}')) {
    return str
      .slice(1, -1)
      .split(',')
      .map((s) => s.replace(/^"|"$/g, '').trim())
      .filter(Boolean);
  }
  return str
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function NeonChatPage() {
  const { authUser, getAuthToken, showToast } = useAurora();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [mapping, setMapping] = useState<MessageColumnMapping>({
    sender: null,
    recipient: null,
    members: null,
    channel: null,
    content: null,
    read: null,
  });
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [members, setMembers] = useState<CompanyMemberDirectoryItem[]>([]);
  const [membersError, setMembersError] = useState<string | null>(null);

  const [composeMode, setComposeMode] = useState<'direct' | 'channel'>('direct');
  const [recipientId, setRecipientId] = useState('');
  const [channelName, setChannelName] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);

  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(null);
  const [editContent, setEditContent] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Record<string, unknown> | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    setMembersError(null);
    const token = getAuthToken();
    const [msgRes, memRes] = await Promise.all([
      fetchMessagesList({ page: 1, pageSize: 100 }, token),
      fetchCompanyMembersDirectory(token),
    ]);

    if (!memRes.ok) {
      setMembersError(memRes.error);
      setMembers([]);
    } else {
      setMembers(Array.isArray(memRes.data.items) ? memRes.data.items : []);
    }

    if (!msgRes.ok) {
      setError(msgRes.error);
      setItems([]);
      setLoading(false);
      return;
    }

    setTableName(msgRes.data.table);
    setMapping(msgRes.data.columnMapping);
    setItems(Array.isArray(msgRes.data.items) ? msgRes.data.items : []);
    setLoading(false);
  }, [getAuthToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const membersById = useMemo(() => {
    const map = new Map<string, CompanyMemberDirectoryItem>();
    for (const m of members) {
      map.set(m.id, m);
      map.set(m.email.toLowerCase(), m);
    }
    return map;
  }, [members]);

  const formatUserLabel = (rawId: unknown): string => {
    const s = rawId === null || rawId === undefined ? '' : String(rawId).trim();
    if (!s) return '—';
    const hit = membersById.get(s) || membersById.get(s.toLowerCase());
    if (hit) return hit.name;
    return s;
  };

  const isOwnMessage = (row: Record<string, unknown>): boolean => {
    if (!mapping.sender || !authUser) return false;
    const sender = String(row[mapping.sender] ?? '').trim();
    if (!sender) return false;
    return sender === authUser.id || sender.toLowerCase() === authUser.email.toLowerCase();
  };

  const toggleChannelMember = (id: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const text = content.trim();
    if (!text) {
      showToast('Veuillez saisir un message avant de l’envoyer.', 'error');
      return;
    }

    const payload: Record<string, unknown> = {};
    if (mapping.content) {
      payload[mapping.content] = text;
    } else {
      payload.contenu = text;
    }

    if (composeMode === 'direct') {
      if (!recipientId.trim()) {
        showToast('Veuillez choisir un destinataire.', 'error');
        return;
      }
      if (mapping.recipient) {
        payload[mapping.recipient] = recipientId.trim();
      } else {
        payload.destinataire_id = recipientId.trim();
      }
    } else {
      if (!channelName.trim()) {
        showToast('Veuillez indiquer le nom du canal.', 'error');
        return;
      }
      if (selectedMemberIds.length === 0) {
        showToast('Veuillez sélectionner au moins un membre du canal.', 'error');
        return;
      }
      if (mapping.channel) {
        payload[mapping.channel] = channelName.trim();
      }
      if (mapping.members) {
        payload[mapping.members] = selectedMemberIds;
      }
    }

    setSending(true);
    try {
      const res = await sendMessageItem(payload, getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      setContent('');
      showToast('Message envoyé et enregistré dans Neon.', 'success');
      await loadAll();
    } finally {
      setSending(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow || editingRow.id === undefined || savingEdit) return;
    const contentCol = mapping.content;
    if (!contentCol) return;
    const nextText = editContent.trim();
    if (!nextText) {
      showToast('Le message ne peut pas être vide.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      const res = await updateMessageItem(
        editingRow.id as string | number,
        { [contentCol]: nextText },
        getAuthToken()
      );
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast('Message modifié avec succès.', 'success');
      setEditingRow(null);
      await loadAll();
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.id === undefined || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteMessageItem(deleteTarget.id as string | number, getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast('Message supprimé.', 'success');
      setDeleteTarget(null);
      await loadAll();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Chat & Messages
            </h1>
            {tableName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                <Database className="w-3 h-3" /> erp.{tableName}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Messagerie interne reliée à Neon et aux membres de votre entreprise (mupikou_users).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-900/20 px-4 py-3 flex items-center gap-2.5 text-xs text-sky-800 dark:text-sky-200">
        <Lock className="w-4 h-4 shrink-0" />
        <span>
          Confidentialité stricte : un message n&apos;est lisible que par son expéditeur, son destinataire ou les membres du canal.
        </span>
      </div>

      {membersError && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          Annuaire des membres indisponible : {membersError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="lg:col-span-4 rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 space-y-4 h-fit"
        >
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            Nouveau message
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setComposeMode('direct')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                composeMode === 'direct'
                  ? 'bg-[var(--aurora-primary)] border-[var(--aurora-primary)] text-white'
                  : 'border-[var(--aurora-border)] text-slate-600 dark:text-slate-300'
              }`}
            >
              <User className="w-3.5 h-3.5" /> Direct
            </button>
            <button
              type="button"
              onClick={() => setComposeMode('channel')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                composeMode === 'channel'
                  ? 'bg-[var(--aurora-primary)] border-[var(--aurora-primary)] text-white'
                  : 'border-[var(--aurora-border)] text-slate-600 dark:text-slate-300'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Canal
            </button>
          </div>

          {composeMode === 'direct' ? (
            <div>
              <label htmlFor="chat-recipient" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Destinataire *
              </label>
              <select
                id="chat-recipient"
                value={recipientId}
                onChange={(e) => setRecipientId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
              >
                <option value="">Choisir un membre...</option>
                {members
                  .filter((m) => m.id !== authUser?.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.email})
                    </option>
                  ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="chat-channel" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Nom du canal *
                </label>
                <input
                  id="chat-channel"
                  type="text"
                  value={channelName}
                  onChange={(e) => setChannelName(e.target.value)}
                  placeholder="ex. equipe-operations"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
                />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                  Membres autorisés du canal *
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1.5 p-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                  {members.filter((m) => m.id !== authUser?.id).length === 0 ? (
                    <p className="text-[11px] text-slate-500">Aucun autre membre disponible.</p>
                  ) : (
                    members
                      .filter((m) => m.id !== authUser?.id)
                      .map((m) => (
                        <label
                          key={m.id}
                          className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={selectedMemberIds.includes(m.id)}
                            onChange={() => toggleChannelMember(m.id)}
                            className="rounded border-slate-300 text-[var(--aurora-primary)]"
                          />
                          <span className="truncate">{m.name}</span>
                        </label>
                      ))
                  )}
                </div>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="chat-content" className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Message *
            </label>
            <textarea
              id="chat-content"
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Écrivez votre message..."
              className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
            />
          </div>

          <button
            type="submit"
            disabled={sending || Boolean(error)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {sending ? 'Envoi...' : 'Envoyer le message'}
          </button>
        </form>

        {/* Thread list */}
        <div className="lg:col-span-8 rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center justify-between">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Mes messages accessibles
            </div>
            <span className="text-xs font-mono-num text-slate-500">
              {items.length} {items.length > 1 ? 'messages' : 'message'}
            </span>
          </div>

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
              <span className="text-xs font-medium">Chargement des messages depuis Neon...</span>
            </div>
          ) : error ? (
            <div className="py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Impossible de charger les messages
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">{error}</p>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Réessayer
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 px-6 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Aucune donnée</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                Aucun message ne vous est adressé pour le moment. Utilisez le formulaire ci-contre pour démarrer une discussion.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--aurora-border)]">
              {items.map((row) => {
                const own = isOwnMessage(row);
                const msgText = mapping.content ? String(row[mapping.content] ?? '') : '';
                const channelVal = mapping.channel && row[mapping.channel] ? String(row[mapping.channel]) : '';
                const recipientVal = mapping.recipient && row[mapping.recipient] ? row[mapping.recipient] : null;
                const memberIds = mapping.members ? parseMemberIds(row[mapping.members]) : [];
                const createdAt = row.created_at ? new Date(String(row.created_at)) : null;

                return (
                  <div key={String(row.id)} className="p-4 sm:px-5 space-y-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {mapping.sender ? formatUserLabel(row[mapping.sender]) : 'Expéditeur'}
                          {own ? ' (Vous)' : ''}
                        </span>
                        {channelVal ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                            <Hash className="w-3 h-3" /> {channelVal}
                          </span>
                        ) : recipientVal ? (
                          <span className="text-slate-500 text-[11px]">
                            → {formatUserLabel(recipientVal)}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        {createdAt && !Number.isNaN(createdAt.getTime()) && (
                          <span className="text-[11px] font-mono-num text-slate-400">
                            {createdAt.toLocaleString('fr-FR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                        {own && (
                          <div className="inline-flex items-center gap-1">
                            {mapping.content && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRow(row);
                                  setEditContent(msgText);
                                }}
                                aria-label="Modifier"
                                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              aria-label="Supprimer"
                              className="p-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {msgText || '—'}
                    </p>

                    {memberIds.length > 0 && (
                      <div className="text-[11px] text-slate-400">
                        Membres : {memberIds.map((id) => formatUserLabel(id)).join(', ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Edit Message Modal */}
      {editingRow && (
        <div
          className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !savingEdit && setEditingRow(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--aurora-border)]">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Modifier le message</h2>
              <button
                type="button"
                onClick={() => !savingEdit && setEditingRow(null)}
                aria-label="Fermer"
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-5 space-y-4">
              <textarea
                rows={4}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Supprimer ce message ?
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Cette action est définitive et sera tracée dans le journal d&apos;audit.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
