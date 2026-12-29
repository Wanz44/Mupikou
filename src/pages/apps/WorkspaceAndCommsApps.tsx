import React, { useState } from 'react';
import {
  Star,
  Send,
  Plus,
  Folder,
  FileText,
  Calendar as CalIcon,
  Heart,
  Clock,
  Upload,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { ASSETS } from '../../data/seedData';
import { formatDurationSeconds } from '../../utils/platformLogic';
import { translateToken } from '../../utils/i18n';

export function EmailApp({ label = 'inbox' }: { label?: string }) {
  const { emails, toggleStarEmail, markEmailRead, sendEmail, navigate, showToast, tr } = useAurora();
  const [selectedId, setSelectedId] = useState(emails[0]?.id || 'EM-1');
  const [composeOpen, setComposeOpen] = useState(false);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const filtered = emails.filter((e) => {
    if (label === 'starred') return e.starred;
    if (label === 'sent') return e.folder === 'sent';
    if (label === 'drafts') return false;
    return e.folder === 'inbox';
  });

  const activeEmail = filtered.find((e) => e.id === selectedId) || filtered[0];

  const folders = [
    { id: 'inbox', label: tr('Inbox', 'Boîte de réception', 'Bandeja', 'Posteingang') },
    { id: 'starred', label: tr('Starred', 'Favoris', 'Destacados', 'Markiert') },
    { id: 'sent', label: tr('Sent', 'Envoyés', 'Enviados', 'Gesendet') },
    { id: 'drafts', label: tr('Drafts', 'Brouillons', 'Borradores', 'Entwürfe') },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[75vh] bg-[var(--aurora-surface)]">
      {/* Folders */}
      <div className="lg:col-span-2 border-b lg:border-b-0 lg:border-r border-[var(--aurora-border)] p-4 space-y-3">
        <button
          type="button"
          onClick={() => setComposeOpen(true)}
          className="w-full py-2 px-3 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
        >
          {tr('Compose Mail', 'Nouveau message', 'Redactar', 'Verfassen')}
        </button>
        <div className="space-y-1">
          {folders.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => navigate(`/apps/email/${f.id}`)}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold ${
                label === f.id ? 'bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Message List */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--aurora-border)] divide-y divide-[var(--aurora-border)]">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {tr('No messages in this folder.', 'Aucun message dans ce dossier.', 'No hay mensajes en esta carpeta.', 'Keine Nachrichten in diesem Ordner.')}
          </div>
        ) : (
          filtered.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setSelectedId(m.id);
                markEmailRead(m.id);
              }}
              className={`w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                activeEmail?.id === m.id ? 'bg-slate-50 dark:bg-slate-800/60' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs ${m.unread ? 'font-bold text-slate-900 dark:text-white' : 'font-medium text-slate-600'}`}>
                  {m.from}
                </span>
                <span className="text-[11px] text-slate-400">{m.time}</span>
              </div>
              <div className="text-xs font-semibold mt-1 truncate">{m.subject}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{m.preview}</div>
            </button>
          ))
        )}
      </div>

      {/* Reading Pane */}
      <div className="lg:col-span-6 p-6">
        {activeEmail ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--aurora-border)] pb-4">
              <div>
                <h1 className="text-lg font-bold">{activeEmail.subject}</h1>
                <div className="text-xs text-slate-500 mt-1">
                  {tr('From', 'De', 'De', 'Von')} <strong>{activeEmail.from}</strong> ({activeEmail.email}) · {activeEmail.time}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleStarEmail(activeEmail.id)}
                aria-label={tr('Star email', 'Marquer comme favori', 'Destacar correo', 'E-Mail markieren')}
                className="p-2 rounded-lg hover:bg-slate-100"
              >
                <Star className={`w-4 h-4 ${activeEmail.starred ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {activeEmail.body}
            </pre>
          </div>
        ) : (
          <div className="text-xs text-slate-500">{tr('Select an email to read.', 'Sélectionnez un e-mail à lire.', 'Selecciona un correo.', 'Wählen Sie eine E-Mail aus.')}</div>
        )}
      </div>

      {composeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setComposeOpen(false)} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendEmail(to, subject, body);
              setComposeOpen(false);
              setTo('');
              setSubject('');
              setBody('');
              showToast(
                tr(
                  'Email recorded locally only (no SMTP server connected).',
                  'Action simulée : e-mail enregistré localement (aucun serveur SMTP connecté).',
                  'Simulación: correo guardado solo localmente.',
                  'Simulation: E-Mail nur lokal gespeichert.'
                ),
                'warning'
              );
            }}
            className="relative z-10 w-full max-w-lg rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-6 space-y-4 shadow-xl"
          >
            <h2 className="text-base font-bold">{tr('New Message', 'Nouveau message', 'Nuevo mensaje', 'Neue Nachricht')}</h2>
            <input required type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder={tr('Recipient email', 'E-mail du destinataire', 'Correo destinatario', 'Empfänger-E-Mail')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            <input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tr('Subject', 'Objet', 'Asunto', 'Betreff')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            <textarea required rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder={tr('Write your message...', 'Rédigez votre message...', 'Escribe tu mensaje...', 'Nachricht schreiben...')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setComposeOpen(false)} className="px-4 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold">{tr('Cancel', 'Annuler', 'Cancelar', 'Abbrechen')}</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">{tr('Send', 'Envoyer', 'Enviar', 'Senden')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function ChatApp() {
  const { tr } = useAurora();
  const [threads, setThreads] = useState([
    {
      id: 'C-1',
      name: 'Elena Brooks',
      role: 'Design Lead',
      messages: [
        { id: 'm1', sender: 'them', text: 'Hey Captain! Updated the furniture catalog hero shots.', time: '10:14 AM' },
        { id: 'm2', sender: 'me', text: 'Looks crisp! Pushing them to the Ecommerce dashboard now.', time: '10:16 AM' },
      ],
    },
    {
      id: 'C-2',
      name: 'Marcus Shaw',
      role: 'Fulfillment Ops',
      messages: [
        { id: 'm3', sender: 'them', text: 'Rotterdam warehouse synced 1,124 orders cleanly.', time: '9:40 AM' },
      ],
    },
  ]);
  const [activeId, setActiveId] = useState('C-1');
  const [draft, setDraft] = useState('');
  const activeThread = threads.find((t) => t.id === activeId) || threads[0];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              messages: [...t.messages, { id: String(Date.now()), sender: 'me', text: draft.trim(), time: tr('Just now', 'À l’instant', 'Ahora', 'Gerade eben') }],
            }
          : t
      )
    );
    setDraft('');
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 min-h-[75vh] bg-[var(--aurora-surface)]">
      <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[var(--aurora-border)] divide-y divide-[var(--aurora-border)]">
        <div className="p-4 font-bold text-sm">{tr('Team Conversations', 'Conversations d’équipe', 'Conversaciones del equipo', 'Team-Gespräche')}</div>
        {threads.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveId(t.id)}
            className={`w-full text-left p-4 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
              t.id === activeThread.id ? 'bg-[var(--aurora-primary-soft)]/50' : ''
            }`}
          >
            <div className="w-9 h-9 rounded-full bg-[var(--aurora-primary)] text-white text-xs font-bold flex items-center justify-center">
              {t.name.split(' ').map((n) => n[0]).join('')}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold">{t.name}</div>
              <div className="text-[11px] text-slate-500 truncate">{t.messages[t.messages.length - 1]?.text}</div>
            </div>
          </button>
        ))}
      </div>

      <div className="md:col-span-8 flex flex-col justify-between">
        <div className="p-4 border-b border-[var(--aurora-border)] flex items-center justify-between">
          <div>
            <div className="text-sm font-bold">{activeThread.name}</div>
            <div className="text-xs text-slate-500">{activeThread.role}</div>
          </div>
        </div>
        <div className="flex-1 p-5 space-y-3 overflow-y-auto">
          {activeThread.messages.map((m) => (
            <div key={m.id} className={`flex ${m.sender === 'me' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-md px-4 py-2.5 rounded-2xl text-xs ${
                  m.sender === 'me'
                    ? 'bg-[var(--aurora-primary)] text-white'
                    : 'bg-[var(--aurora-surface-subtle)] border border-[var(--aurora-border)]'
                }`}
              >
                <div>{m.text}</div>
                <div className="text-[10px] opacity-70 mt-1">{m.time}</div>
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={handleSend} className="p-4 border-t border-[var(--aurora-border)] flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={tr('Write a message...', 'Écrire un message...', 'Escribe un mensaje...', 'Nachricht schreiben...')}
            aria-label={tr('Chat message input', 'Champ de message', 'Campo de mensaje', 'Chat-Eingabe')}
            className="flex-1 px-4 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none"
          />
          <button type="submit" aria-label={tr('Send chat message', 'Envoyer le message', 'Enviar mensaje', 'Nachricht senden')} className="px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5">
            <Send className="w-3.5 h-3.5" /> {tr('Send', 'Envoyer', 'Enviar', 'Senden')}
          </button>
        </form>
      </div>
    </div>
  );
}

export function CalendarAndSchedulerApp({ mode }: { mode: 'calendar' | 'scheduler' }) {
  const { calendarEvents, addCalendarEvent, showToast, settings, tr } = useAurora();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('2026-12-16');

  const days = Array.from({ length: 31 }, (_, i) => {
    const dayNum = i + 1;
    const dateStr = `2026-12-${String(dayNum).padStart(2, '0')}`;
    return { dayNum, dateStr, events: calendarEvents.filter((e) => e.date === dateStr) };
  });

  const weekdays =
    settings.language === 'FR'
      ? ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
      : settings.language === 'ES'
      ? ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
      : settings.language === 'DE'
      ? ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="p-6 bg-[var(--aurora-surface)] space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">
            {mode === 'scheduler'
              ? tr('Team Resource Scheduler', 'Planificateur des ressources d’équipe', 'Planificador de recursos', 'Team-Ressourcenplaner')
              : tr('December 2026 Calendar', 'Calendrier — Décembre 2026', 'Calendario — Diciembre 2026', 'Kalender — Dezember 2026')}
          </h1>
          <p className="text-xs text-slate-500">{tr('Schedule launches, team syncs, and operational milestones', 'Planifiez les lancements, réunions d’équipe et jalons opérationnels', 'Programa lanzamientos, reuniones e hitos', 'Launches, Team-Syncs und Meilensteine planen')}</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            addCalendarEvent({ title: title.trim(), date, time: '11:00', category: 'Meeting' });
            setTitle('');
            showToast(
              tr(
                'Event added locally (pending synchronization).',
                'Événement ajouté localement (en attente de synchronisation).',
                'Evento añadido localmente.',
                'Termin lokal hinzugefügt.'
              ),
              'warning'
            );
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={tr('Event title...', 'Titre de l’événement...', 'Título del evento...', 'Termintitel...')}
            aria-label={tr('New event title', 'Titre du nouvel événement', 'Título del nuevo evento', 'Neuer Termintitel')}
            className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label={tr('Event date', 'Date de l’événement', 'Fecha del evento', 'Termindatum')}
            className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
          />
          <button type="submit" className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
            <Plus className="w-3.5 h-3.5" /> {tr('Add Event', 'Ajouter', 'Añadir evento', 'Termin hinzufügen')}
          </button>
        </form>
      </div>

      {mode === 'scheduler' ? (
        <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
          {['Elena Brooks', 'Marcus Shaw', 'Nadia Patel', 'Samira Khan'].map((member, idx) => (
            <div key={member} className="p-4 grid grid-cols-12 items-center gap-4">
              <div className="col-span-3 text-xs font-bold">{member}</div>
              <div className="col-span-9 h-7 rounded-lg bg-[var(--aurora-surface-subtle)] relative overflow-hidden">
                <div
                  className="absolute top-1 bottom-1 rounded bg-[var(--aurora-primary)] text-[10px] text-white px-2 flex items-center"
                  style={{ left: `${idx * 15 + 5}%`, width: '40%' }}
                >
                  {calendarEvents[idx % calendarEvents.length]?.title || 'Sprint Focus'}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-7 border-t border-l border-[var(--aurora-border)] rounded-xl overflow-hidden">
          {weekdays.map((d) => (
            <div key={d} className="py-2 px-3 border-r border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
              {d}
            </div>
          ))}
          {days.map((d) => (
            <div key={d.dateStr} className="min-h-[92px] p-2 border-r border-b border-[var(--aurora-border)] space-y-1">
              <div className="text-xs font-semibold tabular-nums text-slate-500">{d.dayNum}</div>
              {d.events.map((ev) => (
                <div key={ev.id} className="px-2 py-1 rounded bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)] text-[10px] font-semibold truncate">
                  {ev.title}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FileManagerApp() {
  const { showToast, tr } = useAurora();
  const [files, setFiles] = useState([
    { name: 'Q4-Ecommerce-Forecast.xlsx', size: '2.4 MB', updated: '2h ago', folder: 'Finance' },
    { name: 'Mupikou-Brand-Guidelines-v2.pdf', size: '14.8 MB', updated: 'Yesterday', folder: 'Design' },
    { name: 'Warehouse-Inventory-Sync.csv', size: '840 KB', updated: 'Dec 11', folder: 'Operations' },
    { name: 'Enterprise-MSA-Template.docx', size: '512 KB', updated: 'Dec 09', folder: 'Legal' },
  ]);

  return (
    <div className="p-6 bg-[var(--aurora-surface)] space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">{tr('File Manager', 'Gestionnaire de fichiers', 'Gestor de archivos', 'Dateimanager')}</h1>
          <p className="text-xs text-slate-500">{tr('Shared workspace drives, recent uploads, and asset folders', 'Dossiers partagés, imports récents et ressources', 'Carpetas compartidas y archivos recientes', 'Geteilte Laufwerke, Uploads und Ordner')}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFiles((f) => [{ name: `Report-${Date.now().toString().slice(-3)}.pdf`, size: '1.2 MB', updated: tr('Just now', 'À l’instant', 'Ahora', 'Gerade eben'), folder: tr('Shared', 'Partagé', 'Compartido', 'Geteilt') }, ...f]);
            showToast(
              tr(
                'Simulation only: no real file was uploaded to the server.',
                'Action simulée : aucun fichier réel n’a été téléversé sur le serveur.',
                'Simulación: no se subió ningún archivo al servidor.',
                'Simulation: Keine Datei wurde auf den Server hochgeladen.'
              ),
              'warning'
            );
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
        >
          <Upload className="w-3.5 h-3.5" /> {tr('Upload File', 'Importer un fichier', 'Subir archivo', 'Datei hochladen')}
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          tr('Design Assets', 'Ressources Design', 'Recursos de diseño', 'Design-Assets'),
          tr('Finance & Tax', 'Finance & Fiscalité', 'Finanzas e impuestos', 'Finanzen & Steuern'),
          tr('Supplier Contracts', 'Contrats fournisseurs', 'Contratos de proveedores', 'Lieferantenverträge'),
          tr('Product Catalog', 'Catalogue produits', 'Catálogo de productos', 'Produktkatalog'),
        ].map((folder) => (
          <div key={folder} className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center gap-3">
            <Folder className="w-6 h-6 text-[var(--aurora-primary)] shrink-0" />
            <div>
              <div className="text-xs font-bold">{folder}</div>
              <div className="text-[11px] text-slate-500">18 {tr('files', 'fichiers', 'archivos', 'Dateien')}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
        {files.map((f) => (
          <div key={f.name} className="p-3.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-3">
              <FileText className="w-4 h-4 text-slate-400" />
              <span className="font-semibold">{f.name}</span>
            </div>
            <div className="flex items-center gap-6 text-slate-500 tabular-nums">
              <span>{f.folder}</span>
              <span>{f.size}</span>
              <span>{f.updated}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SocialAndContentApps({ mode, subRoute }: { mode: 'social' | 'content' | 'events' | 'members' | 'time-tracker'; subRoute: string }) {
  const { timerSeconds, calendarEvents, addCalendarEvent, showToast, navigate, settings, tr } = useAurora();
  const lang = settings.language;
  const [posts, setPosts] = useState([
    { id: 'P-1', author: 'Captain', role: 'Product Director', text: 'Just shipped Mupikou v2.4.1 with multi-warehouse routing and live inventory telemetry.', likes: 42, liked: false },
    { id: 'P-2', author: 'Elena Brooks', role: 'Design Lead', text: 'New velvet upholstery photography is live across the Storefront catalog.', likes: 28, liked: true },
  ]);
  const [postDraft, setPostDraft] = useState('');

  // Events state
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('2026-12-22');
  const [eventTime, setEventTime] = useState('10:00 AM');
  const [rsvpIds, setRsvpIds] = useState<string[]>(['EV-1']);

  // Members state
  const [members, setMembers] = useState([
    { id: 'M-1', name: 'Captain', role: 'Workspace Owner', email: 'captain@mupikou.io', dept: 'Executive', location: 'San Francisco' },
    { id: 'M-2', name: 'Elena Brooks', role: 'Product Design Lead', email: 'elena@mupikou.io', dept: 'Design', location: 'London' },
    { id: 'M-3', name: 'Marcus Shaw', role: 'VP Operations', email: 'marcus@mupikou.io', dept: 'Logistics', location: 'Rotterdam' },
  ]);
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState('Operations Specialist');
  const [memberEmail, setMemberEmail] = useState('');

  // Content Hub state
  const [articles, setArticles] = useState([
    { id: '1', title: 'Designing Ergonomic Workspaces for Hybrid Teams', type: 'Blog', read: '5 min read', route: '/apps/content/blog/1', summary: 'How studio seating geometry, acoustic fabrics, and modular desks improve deep-work comfort across distributed teams.' },
    { id: '2', title: 'Inside Mupikou: Multi-Warehouse Inventory Architecture', type: 'Video', read: '12:40', route: '/apps/content/video/1', summary: 'Engineering walkthrough of regional fulfillment routing, live order tracking, and stock threshold alerts.' },
    { id: '3', title: 'Future of Sustainable Furniture Manufacturing', type: 'Podcast', read: '28:15', route: '/apps/content/podcast/1', summary: 'Conversations with Nordic timber and recycled textile suppliers about circular commercial furnishings.' },
  ]);
  const [articleTitle, setArticleTitle] = useState('');
  const [articleType, setArticleType] = useState<'Blog' | 'Video' | 'Podcast'>('Blog');
  const [articleSummary, setArticleSummary] = useState('');

  if (mode === 'social') {
    return (
      <div className="p-6 max-w-3xl mx-auto space-y-5 bg-[var(--aurora-surface)]">
        <h1 className="text-xl font-bold">{tr('Internal Social Feed', 'Fil social interne', 'Feed social interno', 'Interner Social-Feed')}</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!postDraft.trim()) return;
            setPosts((p) => [{ id: String(Date.now()), author: 'Captain', role: 'Product Director', text: postDraft.trim(), likes: 0, liked: false }, ...p]);
            setPostDraft('');
            showToast(
              tr(
                'Simulation only: post is not saved to the server.',
                'Action simulée : publication affichée localement, non enregistrée sur le serveur.',
                'Simulación: publicación no guardada en el servidor.',
                'Simulation: Beitrag nicht auf dem Server gespeichert.'
              ),
              'warning'
            );
          }}
          className="p-4 rounded-xl border border-[var(--aurora-border)] space-y-3"
        >
          <textarea value={postDraft} onChange={(e) => setPostDraft(e.target.value)} rows={2} placeholder={tr('Share a team update...', 'Partagez une actualité avec l’équipe...', 'Comparte una novedad...', 'Team-Update teilen...')} className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none" />
          <div className="flex justify-end">
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">{tr('Post Update', 'Publier', 'Publicar', 'Veröffentlichen')}</button>
          </div>
        </form>

        {posts.map((p) => (
          <div key={p.id} className="p-5 rounded-xl border border-[var(--aurora-border)] space-y-3">
            <div className="flex items-center gap-3">
              <img src={ASSETS.avatarCaptain} alt={p.author} referrerPolicy="no-referrer" className="w-9 h-9 rounded-full object-cover" />
              <div>
                <div className="text-xs font-bold">{p.author}</div>
                <div className="text-[11px] text-slate-500">{p.role}</div>
              </div>
            </div>
            <p className="text-sm text-slate-700 dark:text-slate-200">{p.text}</p>
            <button
              type="button"
              onClick={() =>
                setPosts((prev) =>
                  prev.map((x) => (x.id === p.id ? { ...x, liked: !x.liked, likes: x.liked ? x.likes - 1 : x.likes + 1 } : x))
                )
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              <Heart className={`w-3.5 h-3.5 ${p.liked ? 'fill-rose-500 text-rose-500' : ''}`} /> {p.likes} {tr('Likes', 'J’aime', 'Me gusta', 'Likes')}
            </button>
          </div>
        ))}
      </div>
    );
  }

  if (mode === 'events') {
    return (
      <div className="p-6 max-w-4xl space-y-5 bg-[var(--aurora-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold">
            {subRoute === 'create'
              ? tr('Create Company Event', 'Créer un événement d’entreprise', 'Crear evento corporativo', 'Unternehmensevent erstellen')
              : tr('Mupikou Events & Product Summits', 'Événements Mupikou & Sommets Produit', 'Eventos y Cumbres Mupikou', 'Mupikou Events & Produktgipfel')}
          </h1>
          <button
            type="button"
            onClick={() => navigate(subRoute === 'create' ? '/apps/events' : '/apps/events/create')}
            className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
          >
            {subRoute === 'create' ? tr('Back to Events', 'Retour aux événements', 'Volver a eventos', 'Zurück zu Events') : tr('Create Event', 'Créer un événement', 'Crear evento', 'Event erstellen')}
          </button>
        </div>

        {subRoute === 'create' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!eventTitle.trim()) return;
              addCalendarEvent({ title: eventTitle.trim(), date: eventDate, time: eventTime, category: 'Meeting' });
              setEventTitle('');
              showToast(
                tr(
                  'Event added locally (pending synchronization).',
                  'Événement ajouté localement (en attente de synchronisation).',
                  'Evento añadido localmente.',
                  'Termin lokal hinzugefügt.'
                ),
                'warning'
              );
              navigate('/apps/events');
            }}
            className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4 max-w-xl"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Event Title', 'Titre de l’événement', 'Título del evento', 'Eventtitel')}</label>
              <input required value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder={tr('e.g. Spring 2027 Showroom Preview', 'ex. Avant-première Showroom Printemps 2027', 'ej. Presentación Showroom 2027', 'z. B. Frühjahr 2027 Showroom')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Date', 'Date', 'Fecha', 'Datum')}</label>
                <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Time', 'Heure', 'Hora', 'Uhrzeit')}</label>
                <input value={eventTime} onChange={(e) => setEventTime(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              </div>
            </div>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
              {tr('Publish Event', 'Publier l’événement', 'Publicar evento', 'Event veröffentlichen')}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4 bg-[var(--aurora-surface-subtle)]">
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <CalIcon className="w-4 h-4 text-[var(--aurora-primary)]" />
                <span>{tr('Dec 19, 2026 · 09:30 AM PST · San Francisco & Livestream', '19 déc. 2026 · 09h30 PST · San Francisco & Direct', '19 dic. 2026 · 09:30 PST · San Francisco y Streaming', '19. Dez. 2026 · 09:30 PST · San Francisco & Livestream')}</span>
              </div>
              <h2 className="text-base font-bold">{tr('Mupikou Annual Product Summit 2026', 'Sommet annuel produit Mupikou 2026', 'Cumbre anual de producto Mupikou 2026', 'Mupikou Jährlicher Produktgipfel 2026')}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {tr('Join product, logistics, and design teams to unveil the 2027 furniture catalog and automated global fulfillment tools.', 'Rejoignez les équipes produit, logistique et design pour découvrir le catalogue mobilier 2027 et les outils d’expédition automatisée.', 'Únete a los equipos de producto, logística y diseño para presentar el catálogo 2027.', 'Begleiten Sie Produkt-, Logistik- und Designteams bei der Vorstellung des Katalogs 2027.')}
              </p>
              <button type="button" onClick={() => showToast(tr('Simulation only: RSVP is not saved to the server.', 'Action simulée : confirmation de présence non enregistrée sur le serveur.', 'Simulación: asistencia no guardada en el servidor.', 'Simulation: Zusage nicht auf dem Server gespeichert.'), 'warning')} className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                {tr('Confirm Attendance (RSVP)', 'Confirmer ma présence (RSVP)', 'Confirmar asistencia (RSVP)', 'Teilnahme bestätigen (RSVP)')}
              </button>
            </div>

            <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
              {calendarEvents.map((ev) => {
                const joined = rsvpIds.includes(ev.id);
                return (
                  <div key={ev.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-bold text-sm">{ev.title}</div>
                      <div className="text-slate-500 mt-0.5">{ev.date} · {ev.time} · {translateToken(ev.category, lang)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRsvpIds((prev) => (joined ? prev.filter((x) => x !== ev.id) : [...prev, ev.id]));
                        showToast(
                          joined
                            ? tr('Simulation only: RSVP cancellation is local only.', 'Action simulée : annulation locale uniquement.', 'Simulación: cancelación solo local.', 'Simulation: Stornierung nur lokal.')
                            : tr('Simulation only: RSVP is local only (not saved to the server).', 'Action simulée : présence enregistrée localement uniquement.', 'Simulación: asistencia solo local.', 'Simulation: Zusage nur lokal.'),
                          'warning'
                        );
                      }}
                      className={`px-3 py-1.5 rounded-lg font-semibold ${
                        joined ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'border border-[var(--aurora-border)]'
                      }`}
                    >
                      {joined ? tr('Going ✓', 'Inscrit ✓', 'Asistiré ✓', 'Zugesagt ✓') : tr('RSVP', 'Participer', 'Confirmar', 'Zusagen')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'members') {
    return (
      <div className="p-6 space-y-5 bg-[var(--aurora-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold">
            {subRoute === 'new'
              ? tr('Invite Team Member', 'Inviter un membre', 'Invitar miembro', 'Teammitglied einladen')
              : subRoute === 'profile'
              ? tr('Member Profile: Elena Brooks', 'Profil du membre : Elena Brooks', 'Perfil del miembro: Elena Brooks', 'Mitgliederprofil: Elena Brooks')
              : tr('Workspace Members', 'Membres de l’espace', 'Miembros del espacio', 'Workspace-Mitglieder')}
          </h1>
          <div className="flex gap-2">
            {subRoute && (
              <button type="button" onClick={() => navigate('/apps/members')} className="px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold">
                {tr('All Members', 'Tous les membres', 'Todos los miembros', 'Alle Mitglieder')}
              </button>
            )}
            <button type="button" onClick={() => navigate('/apps/members/new')} className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
              {tr('Invite Member', 'Inviter un membre', 'Invitar miembro', 'Mitglied einladen')}
            </button>
          </div>
        </div>

        {subRoute === 'new' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!memberName.trim() || !memberEmail.trim()) return;
              setMembers((prev) => [
                ...prev,
                { id: `M-${Date.now()}`, name: memberName.trim(), role: memberRole.trim(), email: memberEmail.trim(), dept: 'Operations', location: 'Remote' },
              ]);
              setMemberName('');
              setMemberEmail('');
              showToast(
                tr(
                  'Simulation only: no invitation email was sent. Use Admin > Users to create real accounts.',
                  'Action simulée : aucune invitation envoyée. Utilisez Administration > Utilisateurs pour créer un vrai compte.',
                  'Simulación: no se envió ninguna invitación.',
                  'Simulation: Keine Einladung gesendet.'
                ),
                'warning'
              );
              navigate('/apps/members');
            }}
            className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4 max-w-xl"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Full Name', 'Nom complet', 'Nombre completo', 'Vollständiger Name')}</label>
              <input required value={memberName} onChange={(e) => setMemberName(e.target.value)} placeholder="Samira Khan" className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Role', 'Rôle', 'Rol', 'Rolle')}</label>
              <input required value={memberRole} onChange={(e) => setMemberRole(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Email', 'E-mail', 'Correo', 'E-Mail')}</label>
              <input required type="email" value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)} placeholder="samira@mupikou.io" className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
              {tr('Send Invitation', 'Envoyer l’invitation', 'Enviar invitación', 'Einladung senden')}
            </button>
          </form>
        ) : subRoute === 'profile' ? (
          <div className="p-6 rounded-xl border border-[var(--aurora-border)] max-w-2xl space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-[var(--aurora-primary)] text-white font-bold flex items-center justify-center">EB</div>
              <div>
                <div className="text-base font-bold">Elena Brooks</div>
                <div className="text-xs text-[var(--aurora-primary)] font-semibold">Product Design Lead · London Hub</div>
                <div className="text-xs text-slate-500">elena@mupikou.io</div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 pt-2 text-xs">
              <div className="p-3 rounded-lg bg-[var(--aurora-surface-subtle)]"><div className="text-slate-500">{tr('Active Projects', 'Projets actifs', 'Proyectos activos', 'Aktive Projekte')}</div><div className="font-bold text-sm mt-0.5">4</div></div>
              <div className="p-3 rounded-lg bg-[var(--aurora-surface-subtle)]"><div className="text-slate-500">{tr('Tasks Completed', 'Tâches terminées', 'Tareas completadas', 'Erledigte Aufgaben')}</div><div className="font-bold text-sm mt-0.5">128</div></div>
              <div className="p-3 rounded-lg bg-[var(--aurora-surface-subtle)]"><div className="text-slate-500">{tr('Role Access', 'Niveau d’accès', 'Nivel de acceso', 'Zugriffsrolle')}</div><div className="font-bold text-sm mt-0.5">{tr('Admin', 'Administrateur', 'Admin', 'Admin')}</div></div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => navigate('/apps/members/profile')}
                className="text-left p-5 rounded-xl border border-[var(--aurora-border)] hover:border-[var(--aurora-primary)] space-y-1.5 transition-colors"
              >
                <div className="text-sm font-bold">{m.name}</div>
                <div className="text-xs text-[var(--aurora-primary)] font-medium">{m.role}</div>
                <div className="text-xs text-slate-500">{m.email} · {m.location}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'time-tracker') {
    const ttTabs = [
      { label: tr('Time Sheets', 'Feuilles de temps', 'Hojas de tiempo', 'Stundenzettel'), path: '/apps/time-tracker/timesheets', id: 'timesheets' },
      { label: tr('Screenshots', 'Captures', 'Capturas', 'Bildschirmfotos'), path: '/apps/time-tracker/screenshots', id: 'screenshots' },
      { label: tr('Apps & Sites', 'Apps & Sites', 'Apps y sitios', 'Apps & Websites'), path: '/apps/time-tracker/apps-sites', id: 'apps-sites' },
      { label: tr('Report', 'Rapports', 'Informes', 'Bericht'), path: '/apps/time-tracker/report', id: 'report' },
    ];
    const activeTabObj = ttTabs.find((t) => t.id === (subRoute || 'timesheets')) || ttTabs[0];
    return (
      <div className="p-6 space-y-5 bg-[var(--aurora-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold">{tr('Time Tracker', 'Suivi du temps', 'Control horario', 'Zeiterfassung')} — {activeTabObj.label}</h1>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-mono-num text-xs">
            <Clock className="w-3.5 h-3.5" /> {formatDurationSeconds(timerSeconds)}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-b border-[var(--aurora-border)] pb-3">
          {ttTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => navigate(t.path)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                (subRoute || 'timesheets') === t.id ? 'bg-[var(--aurora-primary)] text-white' : 'bg-[var(--aurora-surface-subtle)] text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subRoute === 'apps-sites' ? (
          <div className="border border-[var(--aurora-border)] rounded-xl p-5 space-y-4">
            {[
              { app: 'Figma Design System', pct: 42, hours: '16h 40m' },
              { app: 'Mupikou Warehouse Admin', pct: 34, hours: '13h 20m' },
              { app: 'GitHub & Code Review', pct: 24, hours: '09h 15m' },
            ].map((row) => (
              <div key={row.app} className="space-y-1.5 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>{row.app}</span>
                  <span className="font-mono-num">{row.hours} ({row.pct}%)</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-[var(--aurora-primary)]" style={{ width: `${row.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        ) : subRoute === 'screenshots' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { time: '09:40 AM', task: tr('E-commerce Product Grid', 'Grille produits E-commerce', 'Catálogo E-commerce', 'E-Commerce-Produktraster'), activity: tr('92% Active', '92 % actif', '92 % activo', '92 % Aktiv') },
              { time: '11:15 AM', task: tr('CRM Deal Pipeline', 'Pipeline commercial CRM', 'Embudo CRM', 'CRM-Deal-Pipeline'), activity: tr('88% Active', '88 % actif', '88 % activo', '88 % Aktiv') },
              { time: '02:05 PM', task: tr('Warehouse Routing Map', 'Carte routage entrepôts', 'Mapa de almacenes', 'Lager-Routing-Karte'), activity: tr('95% Active', '95 % actif', '95 % activo', '95 % Aktiv') },
            ].map((snap) => (
              <div key={snap.time} className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-2">
                <div className="h-24 rounded-lg bg-[var(--aurora-surface)] border border-[var(--aurora-border)] flex items-center justify-center text-xs font-semibold text-slate-400">
                  {snap.task}
                </div>
                <div className="flex justify-between text-xs">
                  <span className="font-mono-num font-bold">{snap.time}</span>
                  <span className="text-emerald-600 font-semibold">{snap.activity}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
            {[
              { task: 'Storefront Checkout Performance Audit', project: 'Mupikou v2.5', duration: '03h 25m', billable: true },
              { task: 'EU Carrier Webhook Sync', project: 'Logistics Core', duration: '02h 40m', billable: true },
              { task: 'Design Critique & Token Review', project: 'Design System', duration: '01h 15m', billable: false },
            ].map((row) => (
              <div key={row.task} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold">{row.task}</div>
                  <div className="text-slate-500">{row.project}</div>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono-num font-bold">{row.duration}</span>
                  <span className={`px-2 py-0.5 rounded-full font-semibold ${row.billable ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                    {row.billable ? tr('Billable', 'Facturable', 'Facturable', 'Abrechenbar') : tr('Internal', 'Interne', 'Interno', 'Intern')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Content Hub & sub-routes
  return (
    <div className="p-6 space-y-5 bg-[var(--aurora-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">
          {subRoute === 'create-blog'
            ? tr('Publish New Article', 'Publier un nouvel article', 'Publicar nuevo artículo', 'Neuen Artikel veröffentlichen')
            : subRoute === 'upload'
            ? tr('Upload Media Asset', 'Importer un média', 'Subir multimedia', 'Medien hochladen')
            : subRoute === 'topics'
            ? tr('Content Topics & Taxonomies', 'Thématiques & Taxonomies', 'Temas y taxonomías', 'Themen & Taxonomien')
            : subRoute.startsWith('blog/') || subRoute.startsWith('video/') || subRoute.startsWith('podcast/')
            ? tr('Content Preview', 'Aperçu du contenu', 'Vista previa', 'Inhaltsvorschau')
            : tr('Content Publishing Hub', 'Centre de publication de contenu', 'Centro de publicación', 'Content-Publishing-Hub')}
        </h1>
        <div className="flex gap-2">
          {subRoute && (
            <button type="button" onClick={() => navigate('/apps/content')} className="px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold">
              {tr('Back to Hub', 'Retour au centre', 'Volver al centro', 'Zurück zum Hub')}
            </button>
          )}
          <button type="button" onClick={() => navigate('/apps/content/create-blog')} className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
            {tr('Create Article', 'Créer un article', 'Crear artículo', 'Artikel erstellen')}
          </button>
        </div>
      </div>

      {subRoute === 'create-blog' || subRoute === 'upload' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!articleTitle.trim()) return;
            const id = String(Date.now());
            setArticles((prev) => [
              {
                id,
                title: articleTitle.trim(),
                type: subRoute === 'upload' ? 'Video' : articleType,
                read: subRoute === 'upload' ? '08:15' : tr('4 min read', '4 min de lecture', '4 min lectura', '4 Min. Lesezeit'),
                route: `/apps/content/blog/${id}`,
                summary: articleSummary.trim() || tr('Published directly from Mupikou Content Hub.', 'Publié directement depuis le Centre de contenu Mupikou.', 'Publicado desde el Centro de contenido Mupikou.', 'Direkt über Mupikou veröffentlicht.'),
              },
              ...prev,
            ]);
            setArticleTitle('');
            setArticleSummary('');
            showToast(
              subRoute === 'upload'
                ? tr('Simulation only: media was not uploaded to the server.', 'Action simulée : média ajouté localement (non envoyé au serveur).', 'Simulación: archivo no enviado al servidor.', 'Simulation: Datei nicht hochgeladen.')
                : tr('Simulation only: article is local only (not saved to the server).', 'Action simulée : article affiché localement (non enregistré sur le serveur).', 'Simulación: artículo no guardado en el servidor.', 'Simulation: Artikel nur lokal.'),
              'warning'
            );
            navigate('/apps/content');
          }}
          className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4 max-w-xl"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">{tr('Title', 'Titre', 'Título', 'Titel')}</label>
            <input required value={articleTitle} onChange={(e) => setArticleTitle(e.target.value)} placeholder={tr('e.g. 2027 Showroom Lookbook', 'ex. Catalogue Showroom 2027', 'ej. Catálogo 2027', 'z. B. Showroom-Lookbook 2027')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
          </div>
          {subRoute === 'create-blog' && (
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Format', 'Format', 'Formato', 'Format')}</label>
              <select value={articleType} onChange={(e) => setArticleType(e.target.value as 'Blog' | 'Video' | 'Podcast')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm">
                <option value="Blog">{tr('Blog', 'Article', 'Blog', 'Blog')}</option>
                <option value="Video">{tr('Video', 'Vidéo', 'Vídeo', 'Video')}</option>
                <option value="Podcast">Podcast</option>
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1">{tr('Summary', 'Résumé', 'Resumen', 'Zusammenfassung')}</label>
            <textarea rows={3} value={articleSummary} onChange={(e) => setArticleSummary(e.target.value)} placeholder={tr('Short editorial description...', 'Brève description éditoriale...', 'Breve descripción editorial...', 'Kurze redaktionelle Beschreibung...')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
          </div>
          <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
            {subRoute === 'upload' ? tr('Upload Media', 'Importer le média', 'Subir multimedia', 'Medien hochladen') : tr('Publish Content', 'Publier le contenu', 'Publicar contenido', 'Inhalt veröffentlichen')}
          </button>
        </form>
      ) : subRoute.startsWith('blog/') || subRoute.startsWith('video/') || subRoute.startsWith('podcast/') ? (
        <div className="p-6 rounded-xl border border-[var(--aurora-border)] max-w-3xl space-y-3">
          <div className="text-xs font-semibold text-[var(--aurora-primary)] uppercase">{subRoute.split('/')[0]}</div>
          <h2 className="text-2xl font-bold">{articles[0].title}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{articles[0].summary}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {articles.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate(c.route)}
              className="text-left p-5 rounded-xl border border-[var(--aurora-border)] hover:border-[var(--aurora-primary)]/50 space-y-2 transition-colors"
            >
              <div className="text-xs font-semibold text-[var(--aurora-primary)]">{c.type} · {c.read}</div>
              <div className="text-sm font-bold">{c.title}</div>
              <p className="text-xs text-slate-500 line-clamp-2">{c.summary}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
