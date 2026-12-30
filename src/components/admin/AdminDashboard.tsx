import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AdminModerationItem,
  D10_IMAGES,
  INITIAL_MODERATION_QUEUE,
} from '../../data/diezd10Data';
import {
  AdminBusinessRow,
  AdminContentRow,
  AdminJobRow,
  AdminKnowledgeSourceRow,
  AdminOverviewPayload,
  AdminPlaceRow,
  AdminPlanRow,
  AdminUserRow,
  getAdminBusinesses,
  getAdminContent,
  getAdminJobs,
  getAdminKnowledge,
  getAdminOverview,
  getAdminPlaces,
  getAdminPlans,
  getAdminUsers,
  ingestAdminKnowledge,
  reviewAdminContent,
} from '../../services/adminApiService';
import { SmartImage } from '../SmartImage';
import { AdminShortsImportPanel } from './AdminShortsImportPanel';

interface AdminDashboardProps {
  onBackToApp?: () => void;
}

const AI_CONSUMPTION_DATA = [
  { name: 'Asistente Diezd10', ops: '18,420 ops', cost: '$8,940 MXN', delta: '+18%', pctCost: 92, pctOps: 95 },
  { name: 'Procesamiento de documentos', ops: '4,180 ops', cost: '$5,120 MXN', delta: '+11%', pctCost: 58, pctOps: 46 },
  { name: 'Speech', ops: '9,640 ops', cost: '$4,380 MXN', delta: '+14%', pctCost: 49, pctOps: 74 },
  { name: 'Subtítulos', ops: '7,210 ops', cost: '$3,490 MXN', delta: '+9%', pctCost: 40, pctOps: 62 },
  { name: 'Generación de voz', ops: '3,890 ops', cost: '$2,910 MXN', delta: '+6%', pctCost: 34, pctOps: 42 },
  { name: 'Audiodescripciones', ops: '1,120 ops', cost: '$1,680 MXN', delta: '+4%', pctCost: 22, pctOps: 18 },
  { name: 'Bots para sitios web', ops: '2,450 ops', cost: '$1,128 MXN', delta: '+21%', pctCost: 16, pctOps: 28 },
];

const FIN_POINTS = [
  { month: 'Jul', cx: 60, cy: 124, ing: '$48,200', cos: '$18,100', res: '$30,100' },
  { month: 'Ago', cx: 195, cy: 104, ing: '$56,800', cos: '$19,900', res: '$36,900' },
  { month: 'Sep', cx: 330, cy: 87, ing: '$64,100', cos: '$21,500', res: '$42,600' },
  { month: 'Oct', cx: 465, cy: 65, ing: '$72,900', cos: '$24,200', res: '$48,700' },
  { month: 'Nov', cx: 600, cy: 48, ing: '$79,500', cos: '$26,100', res: '$53,400' },
  { month: 'Dic', cx: 730, cy: 32, ing: '$86,400', cos: '$27,648', res: '$58,752' },
];

const COVERAGE_LAYERS: Record<
  string,
  Array<{ city: string; val: number; highlight?: boolean }>
> = {
  'Perfiles registrados': [
    { city: 'Ciudad de México', val: 412, highlight: true },
    { city: 'Guanajuato', val: 318, highlight: true },
    { city: 'León', val: 214 },
    { city: 'Querétaro', val: 186 },
    { city: 'San Miguel de Allende', val: 126 },
  ],
  'Contenido publicado': [
    { city: 'Ciudad de México', val: 1280, highlight: true },
    { city: 'Guanajuato', val: 940, highlight: true },
    { city: 'León', val: 620 },
    { city: 'Querétaro', val: 580 },
    { city: 'San Miguel de Allende', val: 422 },
  ],
  'Demanda de usuarios': [
    { city: 'Ciudad de México', val: 5420, highlight: true },
    { city: 'Guanajuato', val: 4180, highlight: true },
    { city: 'León', val: 2890 },
    { city: 'Querétaro', val: 2310 },
    { city: 'San Miguel de Allende', val: 1740 },
  ],
  'Evidencias disponibles': [
    { city: 'Ciudad de México', val: 690, highlight: true },
    { city: 'Guanajuato', val: 512, highlight: true },
    { city: 'León', val: 340 },
    { city: 'Querétaro', val: 295 },
    { city: 'San Miguel de Allende', val: 218 },
  ],
  'Información faltante': [
    { city: 'Ciudad de México', val: 48, highlight: true },
    { city: 'Guanajuato', val: 62, highlight: true },
    { city: 'León', val: 39 },
    { city: 'Querétaro', val: 31 },
    { city: 'San Miguel de Allende', val: 24 },
  ],
};

const RECENT_EVENTS = [
  { event: 'Nueva suscripción', actor: 'Café San Roque', service: 'Suscripciones', region: 'Guanajuato', date: 'Hoy, 11:42', status: 'Completado', tone: 'green', action: 'Ver detalle', modal: 'Detalle: Nueva suscripción' },
  { event: 'Video publicado', actor: '@senderogto', service: 'Contenido', region: 'Guanajuato', date: 'Hoy, 10:58', status: 'Publicado', tone: 'green', action: 'Ver detalle', modal: 'Detalle: Video publicado' },
  { event: 'Guion generado', actor: 'Teatro Juárez', service: 'Speech', region: 'Guanajuato', date: 'Hoy, 10:15', status: 'Completado', tone: 'green', action: 'Ver detalle', modal: 'Detalle: Guion generado' },
  { event: 'Evidencia enviada', actor: 'M. Valdés', service: 'Evidencias', region: 'León', date: 'Hoy, 09:40', status: 'En revisión', tone: 'amber', action: 'Revisar', modal: 'Revisar evidencia' },
  { event: 'Perfil reclamado', actor: 'Hotel Casa Mina', service: 'Organizaciones', region: 'Guanajuato', date: 'Hoy, 09:05', status: 'Pendiente', tone: 'amber', action: 'Validar', modal: 'Validar reclamación' },
  { event: 'Documento procesado', actor: 'Festival Cervantino', service: 'Documentos', region: 'Guanajuato', date: 'Ayer, 21:14', status: 'Indexado', tone: 'green', action: 'Ver detalle', modal: 'Detalle: Documento procesado' },
  { event: 'Bot configurado', actor: 'Rutas Bajío', service: 'Asistentes', region: 'Querétaro', date: 'Ayer, 18:30', status: 'Autorizado', tone: 'green', action: 'Ver detalle', modal: 'Detalle: Bot configurado' },
  { event: 'Error de procesamiento', actor: '@guiagto', service: 'Infraestructura', region: 'Ciudad de México', date: 'Ayer, 17:12', status: 'Fallido', tone: 'red', action: 'Inspeccionar', modal: 'Inspeccionar error' },
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBackToApp }) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [period, setPeriod] = useState('Últimos 30 días');
  const [regionFilter, setRegionFilter] = useState('Todas las regiones');
  const [finPeriod, setFinPeriod] = useState('Últimos 6 meses');
  const [adminSection, setAdminSection] = useState<
    'resumen' | 'importacion' | 'contenido' | 'entidades' | 'conocimiento'
  >('resumen');
  const [subView, setSubView] = useState<'general' | 'plan'>('general');
  const [aiMode, setAiMode] = useState<'cost' | 'ops'>('cost');
  const [coverageLayer, setCoverageLayer] = useState('Perfiles registrados');
  const [hoveredFin, setHoveredFin] = useState<(typeof FIN_POINTS)[number] | null>(null);
  const [modalAction, setModalAction] = useState<string | null>(null);
  const [moderationOpen, setModerationOpen] = useState(false);
  const [moderationQueue, setModerationQueue] = useState<AdminModerationItem[]>(
    INITIAL_MODERATION_QUEUE
  );
  const [auditToast, setAuditToast] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  // Live Superadmin Data State
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [liveUsers, setLiveUsers] = useState<AdminUserRow[]>([]);
  const [liveBusinesses, setLiveBusinesses] = useState<AdminBusinessRow[]>([]);
  const [livePlaces, setLivePlaces] = useState<AdminPlaceRow[]>([]);
  const [liveContent, setLiveContent] = useState<AdminContentRow[]>([]);
  const [liveKnowledge, setLiveKnowledge] = useState<AdminKnowledgeSourceRow[]>([]);
  const [livePlans, setLivePlans] = useState<AdminPlanRow[]>([]);
  const [liveJobs, setLiveJobs] = useState<AdminJobRow[]>([]);
  const [liveState, setLiveState] = useState<'loading' | 'live' | 'env-pending'>('loading');
  const [ragTitle, setRagTitle] = useState('');
  const [ragChunksText, setRagChunksText] = useState('');
  const [ragIngestBusy, setRagIngestBusy] = useState(false);
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);

  const loadAdminTelemetry = useCallback(async () => {
    setLiveState('loading');
    const [ov, us, bz, pl, ct, kn, pn, jb] = await Promise.all([
      getAdminOverview(),
      getAdminUsers(searchQuery),
      getAdminBusinesses(),
      getAdminPlaces(searchQuery),
      getAdminContent(),
      getAdminKnowledge(),
      getAdminPlans(),
      getAdminJobs(),
    ]);

    if (ov.ok && ov.data) {
      setOverview(ov.data);
      setLiveState('live');
    } else {
      setLiveState('env-pending');
    }
    if (us.ok && us.data) setLiveUsers(us.data.users || []);
    if (bz.ok && bz.data) setLiveBusinesses(bz.data.businesses || []);
    if (pl.ok && pl.data) setLivePlaces(pl.data.places || []);
    if (ct.ok && ct.data) setLiveContent(ct.data.content || []);
    if (kn.ok && kn.data) setLiveKnowledge(kn.data.sources || []);
    if (pn.ok && pn.data) setLivePlans(pn.data.plans || []);
    if (jb.ok && jb.data) setLiveJobs(jb.data.jobs || []);
  }, [searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAdminTelemetry();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadAdminTelemetry]);

  const handleLiveReviewContent = async (
    contentId: string,
    decision: 'approve' | 'publish' | 'reject' | 'draft'
  ) => {
    setReviewBusyId(contentId);
    const res = await reviewAdminContent(contentId, decision);
    setReviewBusyId(null);
    if (!res.ok || !res.data) {
      setAuditToast(res.error?.message || 'Error actualizando contenido en Supabase.');
      window.setTimeout(() => setAuditToast(null), 3500);
      return;
    }
    setLiveContent((prev) =>
      prev.map((row) =>
        row.id === contentId
          ? { ...row, status: res.data!.status, visibility: res.data!.visibility }
          : row
      )
    );
    setAuditToast(`Contenido actualizado a "${res.data.status}" (${res.data.visibility}).`);
    window.setTimeout(() => setAuditToast(null), 3200);
    void loadAdminTelemetry();
  };

  const handleIngestRag = async (e: React.FormEvent) => {
    e.preventDefault();
    const chunks = ragChunksText
      .split(/\n{2,}|\r?\n/)
      .map((c) => c.trim())
      .filter((c) => c.length >= 10);
    if (!ragTitle.trim() || chunks.length === 0) {
      setAuditToast('Ingresa un título y al menos un fragmento válido (mín. 10 caracteres).');
      window.setTimeout(() => setAuditToast(null), 3200);
      return;
    }
    setRagIngestBusy(true);
    const res = await ingestAdminKnowledge({
      sourceId: crypto.randomUUID(),
      title: ragTitle.trim(),
      chunks,
      activate: true,
    });
    setRagIngestBusy(false);
    if (!res.ok || !res.data) {
      setAuditToast(res.error?.message || 'No se pudo indexar el conocimiento RAG.');
      window.setTimeout(() => setAuditToast(null), 3500);
      return;
    }
    setRagTitle('');
    setRagChunksText('');
    setAuditToast(`Conocimiento indexado (${res.data.chunksStored} fragmentos).`);
    window.setTimeout(() => setAuditToast(null), 3500);
    void loadAdminTelemetry();
  };

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return RECENT_EVENTS.filter((item) => {
      const regionOk =
        regionFilter === 'Todas las regiones' ||
        item.region.toLowerCase() === regionFilter.toLowerCase();
      if (!regionOk) return false;
      if (!q) return true;
      return (
        item.event.toLowerCase().includes(q) ||
        item.actor.toLowerCase().includes(q) ||
        item.service.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, regionFilter]);

  const triggerAuditConfirm = (actionLabel: string) => {
    setModalAction(null);
    setAuditToast(`Acción "${actionLabel}" registrada en bitácora de auditoría.`);
    window.setTimeout(() => setAuditToast(null), 3200);
  };

  const handleResolveModeration = (id: string) => {
    setModerationQueue((prev) =>
      prev.map((m) => (m.id === id ? { ...m, priority: 'Resuelto' } : m))
    );
    setAuditToast('Elemento de moderación marcado como resuelto en auditoría.');
    window.setTimeout(() => setAuditToast(null), 3000);
  };

  const toggleSubmenu = (key: string) => {
    setOpenSubmenu((prev) => (prev === key ? null : key));
  };

  const activeCoverageCities =
    COVERAGE_LAYERS[coverageLayer] || COVERAGE_LAYERS['Perfiles registrados'];

  return (
    <div className="min-h-screen bg-[#F7F7F8] text-[#202024] flex flex-col lg:flex-row">
      {/* Mobile Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-[#121214]/50 z-30 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed Dark Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 shrink-0 min-h-screen max-h-screen bg-[#121214] text-white flex flex-col border-r border-[#232328] transform transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[240px]'
        } ${mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-[68px] px-4 flex items-center justify-between border-b border-[#232328] shrink-0">
          <button
            type="button"
            onClick={() => setOpenSubmenu(null)}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <img
              src={D10_IMAGES.logoD10}
              alt="Diezd10"
              referrerPolicy="no-referrer"
              className="h-6 w-auto object-contain brightness-0 invert shrink-0"
            />
            {!sidebarCollapsed && (
              <span className="text-[14px] font-semibold tracking-tight text-white/90">
                Admin
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-[#1B1B1F]"
            title="Contraer barra lateral"
            aria-label="Contraer barra lateral"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M9 3v18" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-white/60 hover:text-white"
            aria-label="Cerrar menú"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable Navigation Groups */}
        <nav
          aria-label="Menú principal de administración"
          className="flex-1 overflow-y-auto sidebar-scroll px-3 py-4 space-y-5"
        >
          {/* GENERAL */}
          <div>
            {!sidebarCollapsed && (
              <p className="px-3 mb-1.5 text-[10.5px] font-semibold tracking-wider uppercase text-white/40">
                General
              </p>
            )}
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => toggleSubmenu('inicio')}
                className="admin-nav-active w-full flex items-center justify-between px-3 py-2 rounded-r-xl text-[13px] font-semibold"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <svg className="w-5 h-5 text-[#FF4D5A] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <rect width="7" height="9" x="3" y="3" rx="1" />
                    <rect width="7" height="5" x="14" y="3" rx="1" />
                    <rect width="7" height="9" x="14" y="12" rx="1" />
                    <rect width="7" height="5" x="3" y="16" rx="1" />
                  </svg>
                  {!sidebarCollapsed && <span className="truncate">Inicio</span>}
                </span>
                {!sidebarCollapsed && (
                  <svg className="w-3.5 h-3.5 text-white/50 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                )}
              </button>
              {!sidebarCollapsed && openSubmenu === 'inicio' && (
                <ul className="pl-11 pr-2 py-1 space-y-1 text-[12px] text-white/65">
                  <li><a href="#admin-resumen" className="block py-1 text-white font-medium">Resumen general</a></li>
                  <li><a href="#admin-indicadores" className="block py-1 hover:text-white">Indicadores principales</a></li>
                  <li><a href="#admin-actividad" className="block py-1 hover:text-white">Actividad reciente</a></li>
                </ul>
              )}
            </div>
          </div>

          {/* COMUNIDAD Y CONTENIDO */}
          <div>
            {!sidebarCollapsed && (
              <p className="px-3 mb-1.5 text-[10.5px] font-semibold tracking-wider uppercase text-white/40">
                Comunidad y contenido
              </p>
            )}
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setAdminSection('importacion');
                  setMobileSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors ${
                  adminSection === 'importacion'
                    ? 'bg-[#FF4D5A] text-white'
                    : 'text-white/85 hover:text-white hover:bg-[#1B1B1F]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-[#FF4D5A] shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Importación Shorts</span>}
                </span>
              </button>

              {[
                { key: 'usuarios', label: 'Usuarios', items: ['Usuarios registrados', 'Usuarios activos', 'Creadores', 'Administradores'] },
                { key: 'org', label: 'Organizaciones', items: ['Organizaciones registradas', 'Miembros', 'Sucursales', 'Reclamaciones de perfiles'] },
                { key: 'perfiles', label: 'Perfiles públicos', items: ['Negocios', 'Lugares y Monumentos', 'Rutas y Tours'] },
                { key: 'contenido', label: 'Contenido', items: ['Videos', 'Imágenes y Audios', 'Blogs y Publicaciones'] },
                { key: 'moderacion', label: 'Moderación', badge: '42', badgeHot: true, items: ['Pendientes', 'En revisión', 'Reportados'] },
                { key: 'evidencias', label: 'Evidencias', badge: '17', items: ['Evidencias comunitarias', 'Accesibilidad', 'Verificaciones'] },
              ].map((group) => (
                <div key={group.key}>
                  <button
                    type="button"
                    onClick={() => {
                      if (group.key === 'contenido') setAdminSection('contenido');
                      else if (group.key === 'usuarios' || group.key === 'org' || group.key === 'perfiles') {
                        setAdminSection('entidades');
                      } else if (group.key === 'moderacion') setAdminSection('contenido');
                      else {
                        setAdminSection('resumen');
                        toggleSubmenu(group.key);
                      }
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-white/75 hover:text-white hover:bg-[#1B1B1F]"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-white/40 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{group.label}</span>}
                    </span>
                    {!sidebarCollapsed && (
                      <span className="flex items-center gap-1.5">
                        {group.badge && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold text-white tabular-nums ${
                              group.badgeHot ? 'bg-[#FF4D5A]' : 'bg-white/15'
                            }`}
                          >
                            {group.badge}
                          </span>
                        )}
                        <svg className="w-3.5 h-3.5 text-white/40 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="m9 18 6-6-6-6" />
                        </svg>
                      </span>
                    )}
                  </button>
                  {!sidebarCollapsed && openSubmenu === group.key && (
                    <ul className="pl-11 pr-2 py-1 space-y-1 text-[12px] text-white/60">
                      {group.items.map((sub) => (
                        <li key={sub}>
                          <button
                            type="button"
                            onClick={() => setModalAction(`${group.label}: ${sub}`)}
                            className="block py-1 hover:text-white text-left w-full"
                          >
                            {sub}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* INTELIGENCIA ARTIFICIAL */}
          <div>
            {!sidebarCollapsed && (
              <p className="px-3 mb-1.5 text-[10.5px] font-semibold tracking-wider uppercase text-white/40">
                Inteligencia artificial
              </p>
            )}
            <div className="space-y-0.5">
              {['Conocimiento RAG', 'Speech', 'Documentos', 'Asistentes'].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    if (label === 'Conocimiento RAG' || label === 'Documentos') {
                      setAdminSection('conocimiento');
                    } else {
                      setModalAction(`Módulo IA: ${label}`);
                    }
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-white/75 hover:text-white hover:bg-[#1B1B1F]"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#FF4D5A]/70 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{label}</span>}
                  </span>
                  {!sidebarCollapsed && (
                    <svg className="w-3.5 h-3.5 text-white/40 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* COMERCIAL & OPERACIONES */}
          <div>
            {!sidebarCollapsed && (
              <p className="px-3 mb-1.5 text-[10.5px] font-semibold tracking-wider uppercase text-white/40">
                Comercial y operaciones
              </p>
            )}
            <div className="space-y-0.5">
              {['Suscripciones', 'Finanzas', 'Inteligencia urbana', 'Infraestructura', 'Configuración'].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setModalAction(`Admin: ${label}`)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-medium text-white/75 hover:text-white hover:bg-[#1B1B1F]"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-white/30 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{label}</span>}
                  </span>
                  {!sidebarCollapsed && (
                    <svg className="w-3.5 h-3.5 text-white/40 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          </div>
        </nav>

        {/* Security Role Footer */}
        {!sidebarCollapsed && (
          <div className="p-3.5 m-3 rounded-xl bg-[#1B1B1F] border border-[#232328] shrink-0">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="font-semibold text-white/90">Sesión autorizada</span>
              <span className="px-1.5 py-0.5 rounded bg-[#24965B]/20 text-[#24965B] text-[10px] font-semibold">
                Auditoría activa
              </span>
            </div>
            <p className="text-[11px] text-white/50 mt-1">Rol: Operaciones centrales</p>
          </div>
        )}
      </aside>

      {/* Right Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Horizontal Header */}
        <header className="sticky top-0 z-20 min-h-[68px] bg-white border-b border-[#E8E8EC] px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#E8E8EC] text-[#202024]"
              aria-label="Abrir navegación"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <line x1="4" x2="20" y1="12" y2="12" />
                <line x1="4" x2="20" y1="6" y2="6" />
                <line x1="4" x2="20" y1="18" y2="18" />
              </svg>
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[18px] font-bold tracking-tight text-[#202024]">
                {adminSection === 'importacion'
                  ? 'Importación y revisión editorial'
                  : adminSection === 'contenido'
                    ? 'Moderación y publicación'
                    : adminSection === 'entidades'
                      ? 'Directorio real (Supabase)'
                      : adminSection === 'conocimiento'
                        ? 'RAG y cola de trabajos'
                        : 'Panel de administración'}
              </h1>
              <div className="flex flex-wrap items-center gap-1 bg-[#F7F7F8] p-0.5 rounded-lg border border-[#E8E8EC]">
                {(
                  [
                    { id: 'resumen', label: 'Resumen' },
                    { id: 'importacion', label: 'Importación Shorts' },
                    { id: 'contenido', label: `Contenido (${liveContent.length})` },
                    { id: 'entidades', label: `Directorio (${liveUsers.length + livePlaces.length})` },
                    { id: 'conocimiento', label: `RAG & Jobs (${liveKnowledge.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAdminSection(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold transition-colors ${
                      adminSection === tab.id
                        ? 'bg-[#FF4D5A] text-white shadow-sm'
                        : 'text-[#72727A] hover:text-[#202024]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {onBackToApp && (
                <button
                  type="button"
                  onClick={onBackToApp}
                  className="px-3 py-1 rounded-lg border border-[#E8E8EC] bg-white text-[11.5px] font-semibold text-[#202024] hover:border-[#FF4D5A]"
                >
                  Volver a App
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap xl:flex-nowrap items-center gap-2">
            <div className="relative">
              <svg
                className="w-4 h-4 text-[#9A9AA3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Buscador global"
                placeholder="Buscar usuarios, perfiles, publicaciones..."
                className="w-[210px] xl:w-[230px] bg-[#F7F7F8] border border-[#E8E8EC] rounded-xl pl-9 pr-3 py-1.5 text-[12.5px] text-[#202024] placeholder:text-[#9A9AA3] focus:outline-none focus:ring-2 focus:ring-[#FF4D5A]/25 focus:border-[#FF4D5A]"
              />
            </div>

            <select
              aria-label="Selector de periodo"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="bg-[#F7F7F8] border border-[#E8E8EC] rounded-xl px-3 py-1.5 text-[12.5px] font-medium text-[#202024]"
            >
              <option>Hoy</option>
              <option>Últimos 7 días</option>
              <option>Últimos 30 días</option>
              <option>Este mes</option>
            </select>

            <select
              aria-label="Filtro de ciudad o región"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="bg-[#F7F7F8] border border-[#E8E8EC] rounded-xl px-3 py-1.5 text-[12.5px] font-medium text-[#202024]"
            >
              <option>Todas las regiones</option>
              <option>Guanajuato</option>
              <option>León</option>
              <option>Querétaro</option>
              <option>Ciudad de México</option>
            </select>

            <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#EAF7F0] border border-emerald-200/70">
              <span className="w-2 h-2 rounded-full bg-[#24965B]" />
              <span className="text-[12px] font-semibold text-[#24965B]">Sistema operativo</span>
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-xl bg-[#F7F7F8] border border-[#E8E8EC] text-[#202024] hover:bg-gray-100"
                aria-label="Notificaciones, 7 pendientes"
              >
                <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                  <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                </svg>
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF4D5A] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  7
                </span>
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-[#E8E8EC] rounded-2xl shadow-lg p-3 z-30 text-[12px]">
                  <p className="font-semibold text-[#202024] pb-2 mb-2 border-b border-[#E8E8EC]">
                    Alertas prioritarias (7)
                  </p>
                  <p className="text-[#72727A] py-1">· Aumento costo IA (+24%)</p>
                  <p className="text-[#72727A] py-1">· 4 procesamientos multimedia fallidos</p>
                  <p className="text-[#72727A] py-1">· 17 evidencias pendientes</p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl">
              <SmartImage
                src={D10_IMAGES.avatar}
                alt="Administrador Diezd10"
                className="w-8 h-8 rounded-full object-cover border border-[#E8E8EC]"
              />
              <div className="hidden 2xl:block text-left">
                <p className="text-[12.5px] font-semibold text-[#202024] leading-none">
                  A. Morales
                </p>
                <p className="text-[10.5px] text-[#72727A] mt-0.5">Admin</p>
              </div>
            </div>
          </div>
        </header>

        {auditToast && (
          <div className="mx-6 mt-4 px-4 py-2.5 rounded-xl bg-[#121214] text-white text-[12.5px] font-medium flex items-center justify-between shadow-md">
            <span>{auditToast}</span>
            <button
              type="button"
              onClick={() => setAuditToast(null)}
              className="text-[#FF4D5A] font-semibold ml-4"
            >
              Cerrar
            </button>
          </div>
        )}

        <main id="admin-resumen" className="flex-1 px-6 py-5">
          {adminSection === 'importacion' ? (
            <div className="max-w-[1400px] mx-auto">
              <AdminShortsImportPanel
                onAuditNotice={(msg) => {
                  setAuditToast(msg);
                  window.setTimeout(() => setAuditToast(null), 3600);
                }}
              />
            </div>
          ) : adminSection === 'contenido' ? (
            <div className="max-w-[1400px] mx-auto bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[17px] font-bold text-[#202024]">
                    Contenido en Supabase ({liveContent.length})
                  </h2>
                  <p className="text-[12.5px] text-[#72727A]">
                    Revisa, aprueba, publica o rechaza piezas directamente en <code>content_items</code>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadAdminTelemetry()}
                  className="px-3 py-1.5 rounded-lg border border-[#E8E8EC] bg-[#F7F7F8] text-[12px] font-semibold"
                >
                  Recargar
                </button>
              </div>
              {liveContent.length === 0 ? (
                <p className="text-[13px] text-[#72727A]">
                  {liveState === 'env-pending'
                    ? 'Pendiente env: conecta Gateway con credenciales Superadmin y Service Role para listar contenido.'
                    : 'No hay elementos registrados.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#E8E8EC] text-[11px] uppercase tracking-wider text-[#72727A]">
                        <th className="py-2 pr-3">Título</th>
                        <th className="py-2 px-3">Tipo</th>
                        <th className="py-2 px-3">Estado</th>
                        <th className="py-2 px-3">Visibilidad</th>
                        <th className="py-2 px-3">Derechos</th>
                        <th className="py-2 pl-3 text-right">Revisión</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E8EC]">
                      {liveContent.map((row) => (
                        <tr key={row.id} className="hover:bg-[#F7F7F8]/60">
                          <td className="py-2.5 pr-3 font-semibold text-[#202024]">{row.title}</td>
                          <td className="py-2.5 px-3 text-[#72727A]">{row.kind}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{row.status}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{row.visibility}</td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">{row.rights_status}</td>
                          <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              disabled={reviewBusyId === row.id}
                              onClick={() => void handleLiveReviewContent(row.id, 'approve')}
                              className="px-2.5 py-1 rounded bg-[#EAF7F0] text-[#065F46] font-semibold disabled:opacity-40"
                            >
                              Aprobar
                            </button>
                            <button
                              type="button"
                              disabled={reviewBusyId === row.id}
                              onClick={() => void handleLiveReviewContent(row.id, 'publish')}
                              className="px-2.5 py-1 rounded bg-[#24965B] text-white font-semibold disabled:opacity-40"
                            >
                              Publicar
                            </button>
                            <button
                              type="button"
                              disabled={reviewBusyId === row.id}
                              onClick={() => void handleLiveReviewContent(row.id, 'draft')}
                              className="px-2.5 py-1 rounded bg-[#F7F7F8] border border-[#E8E8EC] text-[#202024] font-semibold disabled:opacity-40"
                            >
                              Borrador
                            </button>
                            <button
                              type="button"
                              disabled={reviewBusyId === row.id}
                              onClick={() => void handleLiveReviewContent(row.id, 'reject')}
                              className="px-2.5 py-1 rounded bg-[#FEF2F2] text-[#991B1B] font-semibold disabled:opacity-40"
                            >
                              Rechazar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : adminSection === 'entidades' ? (
            <div className="max-w-[1400px] mx-auto space-y-5">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <section className="bg-white rounded-[16px] p-5 border border-[#E8E8EC] shadow-sm space-y-3">
                  <h2 className="text-[16px] font-bold text-[#202024]">
                    Usuarios ({liveUsers.length})
                  </h2>
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-left text-[12px]">
                      <thead>
                        <tr className="border-b border-[#E8E8EC] text-[#72727A]">
                          <th className="py-1.5 pr-2">Nombre / Usuario</th>
                          <th className="py-1.5 px-2">WhatsApp</th>
                          <th className="py-1.5 pl-2">Correo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E8EC]">
                        {liveUsers.map((u) => (
                          <tr key={u.id}>
                            <td className="py-2 pr-2 font-medium">
                              {u.full_name || 'Sin nombre'}{' '}
                              {u.username ? <span className="text-[#72727A]">@{u.username}</span> : null}
                            </td>
                            <td className="py-2 px-2 font-mono text-[11px]">
                              {u.whatsapp_verified_at ? 'Verificado' : 'Pendiente'}
                            </td>
                            <td className="py-2 pl-2 text-[#72727A]">{u.email || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="bg-white rounded-[16px] p-5 border border-[#E8E8EC] shadow-sm space-y-3">
                  <h2 className="text-[16px] font-bold text-[#202024]">
                    Negocios y Planes ({liveBusinesses.length})
                  </h2>
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-left text-[12px]">
                      <thead>
                        <tr className="border-b border-[#E8E8EC] text-[#72727A]">
                          <th className="py-1.5 pr-2">Organización</th>
                          <th className="py-1.5 px-2">Tipo</th>
                          <th className="py-1.5 px-2">Plan</th>
                          <th className="py-1.5 pl-2">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E8EC]">
                        {liveBusinesses.map((b) => (
                          <tr key={b.id}>
                            <td className="py-2 pr-2 font-medium">{b.name}</td>
                            <td className="py-2 px-2 text-[#72727A]">{b.tenant_kind}</td>
                            <td className="py-2 px-2 font-mono text-[11px]">{b.plan_code || 'free'}</td>
                            <td className="py-2 pl-2 font-mono text-[11px]">{b.subscription_status || b.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <section className="bg-white rounded-[16px] p-5 border border-[#E8E8EC] shadow-sm space-y-3">
                  <h2 className="text-[16px] font-bold text-[#202024]">
                    Lugares registrados ({livePlaces.length})
                  </h2>
                  <div className="overflow-x-auto max-h-72">
                    <table className="w-full text-left text-[12px]">
                      <thead>
                        <tr className="border-b border-[#E8E8EC] text-[#72727A]">
                          <th className="py-1.5 pr-2">Nombre</th>
                          <th className="py-1.5 px-2">Ciudad</th>
                          <th className="py-1.5 px-2">Categoría</th>
                          <th className="py-1.5 pl-2">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E8EC]">
                        {livePlaces.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 pr-2 font-medium">{p.name}</td>
                            <td className="py-2 px-2 text-[#72727A]">{p.city || '—'}</td>
                            <td className="py-2 px-2 text-[#72727A]">{p.category || '—'}</td>
                            <td className="py-2 pl-2 font-mono text-[11px]">{p.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="bg-white rounded-[16px] p-5 border border-[#E8E8EC] shadow-sm space-y-3">
                  <h2 className="text-[16px] font-bold text-[#202024]">
                    Catálogo comercial de planes ({livePlans.length})
                  </h2>
                  <div className="overflow-x-auto max-h-72">
                    <table className="w-full text-left text-[12px]">
                      <thead>
                        <tr className="border-b border-[#E8E8EC] text-[#72727A]">
                          <th className="py-1.5 pr-2">Plan</th>
                          <th className="py-1.5 px-2">Originales</th>
                          <th className="py-1.5 px-2">Voiceover</th>
                          <th className="py-1.5 pl-2">Retención</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E8EC]">
                        {livePlans.map((pl) => (
                          <tr key={pl.code}>
                            <td className="py-2 pr-2 font-semibold">{pl.name}</td>
                            <td className="py-2 px-2 tabular-nums">{pl.max_original_videos_per_month ?? '—'}</td>
                            <td className="py-2 px-2 tabular-nums">{pl.max_voiceover_originals_per_month ?? '—'}</td>
                            <td className="py-2 pl-2 tabular-nums">{pl.retention_days ?? '—'} d</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </div>
          ) : adminSection === 'conocimiento' ? (
            <div className="max-w-[1400px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-5">
              <section className="xl:col-span-6 bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm space-y-4">
                <div>
                  <h2 className="text-[16px] font-bold text-[#202024]">
                    Indexar conocimiento público RAG Diezd10
                  </h2>
                  <p className="text-[12.5px] text-[#72727A]">
                    Ingesta chunks hacia <code>POST /api/admin/knowledge/ingest</code> con embeddings OpenAI (1536 dims).
                  </p>
                </div>
                <form onSubmit={handleIngestRag} className="space-y-3">
                  <label className="block text-[12px] font-semibold text-[#202024]">
                    Título de fuente
                    <input
                      type="text"
                      required
                      value={ragTitle}
                      onChange={(e) => setRagTitle(e.target.value)}
                      placeholder="Ej. Guía oficial de accesibilidad Centro Guanajuato 2026"
                      className="mt-1 w-full rounded-xl border border-[#E8E8EC] bg-[#F7F7F8] px-3 py-2 text-[13px]"
                    />
                  </label>
                  <label className="block text-[12px] font-semibold text-[#202024]">
                    Fragmentos (separados por línea en blanco)
                    <textarea
                      rows={6}
                      required
                      value={ragChunksText}
                      onChange={(e) => setRagChunksText(e.target.value)}
                      placeholder="Pega párrafos informativos de accesibilidad, horarios, rutas o lugares."
                      className="mt-1 w-full rounded-xl border border-[#E8E8EC] bg-[#F7F7F8] px-3 py-2 text-[13px]"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={ragIngestBusy}
                    className="px-4 py-2.5 rounded-xl bg-[#FF4D5A] hover:bg-[#BE1F23] disabled:opacity-50 text-white text-[13px] font-semibold"
                  >
                    {ragIngestBusy ? 'Indexando…' : 'Indexar en base vectorial'}
                  </button>
                </form>

                <div className="pt-3 border-t border-[#E8E8EC] space-y-2">
                  <h3 className="text-[14px] font-bold text-[#202024]">
                    Fuentes indexadas ({liveKnowledge.length})
                  </h3>
                  {liveKnowledge.map((src) => (
                    <div
                      key={src.id}
                      className="p-2.5 rounded-xl bg-[#F7F7F8] border border-[#E8E8EC] flex items-center justify-between text-[12px]"
                    >
                      <span className="font-medium text-[#202024]">{src.title}</span>
                      <span className="font-mono text-[11px] text-[#72727A]">
                        {src.status} {typeof src.chunk_count === 'number' ? `· ${src.chunk_count} chunks` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="xl:col-span-6 bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm space-y-3">
                <h2 className="text-[16px] font-bold text-[#202024]">
                  Cola de trabajos privados ({liveJobs.length})
                </h2>
                <div className="overflow-x-auto max-h-[460px]">
                  <table className="w-full text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-[#E8E8EC] text-[#72727A]">
                        <th className="py-1.5 pr-2">Acción</th>
                        <th className="py-1.5 px-2">Estado</th>
                        <th className="py-1.5 pl-2">Error / Detalle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E8E8EC]">
                      {liveJobs.map((job) => (
                        <tr key={job.id}>
                          <td className="py-2 pr-2 font-mono text-[11px]">{job.action}</td>
                          <td className="py-2 px-2 font-semibold">{job.status}</td>
                          <td className="py-2 pl-2 text-[#72727A] truncate max-w-[240px]">
                            {job.last_error || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : (
          <div className="max-w-[1400px] mx-auto flex flex-col gap-5">
            {/* 6 Executive KPI Cards */}
            <section
              id="admin-indicadores"
              aria-label="Resumen ejecutivo"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4"
            >
              {[
                {
                  value: overview ? overview.counts.users.toLocaleString('en-US') : 'Pendiente env',
                  label: 'Usuarios registrados',
                  delta: overview ? 'EN VIVO' : 'Sin conexión',
                  pts: '2,16 14,13 26,14 38,8 54,4',
                  color: '#24965B',
                },
                {
                  value: overview ? overview.counts.businesses.toLocaleString('en-US') : 'Pendiente env',
                  label: 'Organizaciones',
                  delta: overview ? `${overview.counts.activePlans} planes` : 'Sin conexión',
                  pts: '2,15 16,14 28,11 42,9 54,5',
                  color: '#24965B',
                },
                {
                  value: overview ? overview.counts.places.toLocaleString('en-US') : 'Pendiente env',
                  label: 'Perfiles públicos',
                  delta: overview ? 'EN VIVO' : 'Sin conexión',
                  pts: '2,17 14,15 26,11 40,7 54,3',
                  color: '#24965B',
                },
                {
                  value: overview
                    ? overview.counts.contentPublished.toLocaleString('en-US')
                    : 'Pendiente env',
                  label: 'Contenido publicado',
                  delta: overview ? `${overview.counts.contentInReview} revisión` : 'Sin conexión',
                  pts: '2,18 15,14 27,12 40,6 54,2',
                  color: '#24965B',
                },
                {
                  value: overview
                    ? overview.counts.knowledgeChunks.toLocaleString('en-US')
                    : 'Pendiente env',
                  label: 'Chunks RAG activos',
                  delta: overview ? `${overview.counts.knowledgeSources} fuentes` : 'Sin conexión',
                  pts: '2,16 14,12 28,13 40,7 54,4',
                  color: '#FF4D5A',
                },
              ].map((kpi) => (
                <article
                  key={kpi.label}
                  className="bg-white rounded-[15px] p-4 border border-[#E8E8EC] shadow-sm flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-9 h-9 rounded-full bg-[#FFE5E7] text-[#FF4D5A] flex items-center justify-center shrink-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D5A]" />
                    </span>
                    <span className="text-[10px] font-semibold text-[#9A9AA3] uppercase">
                      {liveState === 'live' ? 'EN VIVO' : 'PENDIENTE ENV'}
                    </span>
                  </div>
                  <div>
                    <p className="text-[22px] font-bold tracking-tight text-[#202024] tabular-nums leading-none">
                      {kpi.value}
                    </p>
                    <p className="text-[12.5px] text-[#72727A] mt-1.5">{kpi.label}</p>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#24965B] bg-[#EAF7F0] px-2 py-0.5 rounded-full tabular-nums">
                      {kpi.delta}
                    </span>
                    <svg className="w-14 h-5" viewBox="0 0 56 20">
                      <polyline
                        points={kpi.pts}
                        fill="none"
                        stroke={kpi.color}
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </article>
              ))}

              <article className="bg-white rounded-[15px] p-4 border border-[#E8E8EC] shadow-sm flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="w-9 h-9 rounded-full bg-[#FFE5E7] text-[#FF4D5A] flex items-center justify-center shrink-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D5A]" />
                  </span>
                  <span className="text-[10px] font-semibold text-[#9A9AA3] uppercase">
                    {liveState === 'live' ? 'EN VIVO' : 'PENDIENTE ENV'}
                  </span>
                </div>
                <div>
                  <p className="text-[22px] font-bold tracking-tight text-[#202024] tabular-nums leading-none">
                    {overview
                      ? `${overview.counts.jobsQueued} cola / ${overview.counts.jobsFailed} err`
                      : 'Pendiente env'}
                  </p>
                  <p className="text-[12.5px] text-[#72727A] mt-1.5">Cola de workers privados</p>
                </div>
                <p className="text-[11px] text-[#72727A] leading-snug">
                  {overview
                    ? `${overview.counts.jobsRunning} ejecutando · ${overview.counts.jobsSucceeded} completados`
                    : 'Sin telemetría en vivo hasta configurar Gateway + Supabase'}
                </p>
              </article>
            </section>

            {/* Acciones rápidas */}
            <section
              aria-label="Acciones rápidas de administración"
              className="bg-white rounded-[15px] p-4 border border-[#E8E8EC] shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <h2 className="text-[14px] font-semibold text-[#202024]">Acciones rápidas</h2>
                <span className="text-[11.5px] text-[#72727A]">
                  Las operaciones sensibles solicitan confirmación y quedan en auditoría
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  'Revisar contenido',
                  'Revisar evidencias',
                  'Gestionar perfiles',
                  'Consultar ingresos',
                  'Consultar errores',
                  'Gestionar planes',
                ].map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      if (label === 'Revisar contenido' || label === 'Revisar evidencias') {
                        setModerationOpen(true);
                      } else {
                        setModalAction(label);
                      }
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-xl border border-[#E8E8EC] hover:border-[#FF4D5A]/40 hover:bg-[#FFF2F3]/50 transition-colors text-left"
                  >
                    <span className="w-9 h-9 rounded-full bg-[#FFE5E7] text-[#FF4D5A] flex items-center justify-center shrink-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D5A]" />
                    </span>
                    <span className="text-[12.5px] font-semibold text-[#202024] leading-tight">
                      {label}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Financial Main Chart + Subscription Donut */}
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              <article className="xl:col-span-8 bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm flex flex-col justify-between">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-[16px] font-semibold text-[#202024]">
                        Ingresos y costos operativos
                      </h2>
                      <span className="text-[10px] font-semibold text-[#72727A] bg-[#F7F7F8] px-2 py-0.5 rounded border border-[#E8E8EC]">
                        DEMO
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#72727A] mt-0.5">
                      Comportamiento financiero de la plataforma (MXN) · {finPeriod}
                    </p>
                  </div>
                  <select
                    aria-label="Periodo financiero"
                    value={finPeriod}
                    onChange={(e) => setFinPeriod(e.target.value)}
                    className="bg-[#F7F7F8] border border-[#E8E8EC] rounded-xl px-3 py-1.5 text-[12px] font-medium text-[#202024]"
                  >
                    <option>Últimos 6 meses</option>
                    <option>Últimos 12 meses</option>
                    <option>Año en curso</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 p-3.5 rounded-xl bg-[#F7F7F8] border border-[#E8E8EC]">
                  <div>
                    <p className="text-[11.5px] text-[#72727A] flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D5A]" />
                      Total de ingresos
                    </p>
                    <p className="text-[18px] font-bold text-[#202024] tabular-nums mt-0.5">
                      $86,400 MXN
                    </p>
                  </div>
                  <div>
                    <p className="text-[11.5px] text-[#72727A] flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8]" />
                      Total de costos
                    </p>
                    <p className="text-[18px] font-bold text-[#202024] tabular-nums mt-0.5">
                      $27,648 MXN
                    </p>
                  </div>
                  <div>
                    <p className="text-[11.5px] text-[#72727A] flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#24965B]" />
                      Resultado operativo estimado
                    </p>
                    <p className="text-[18px] font-bold text-[#24965B] tabular-nums mt-0.5">
                      $58,752 MXN
                    </p>
                  </div>
                </div>

                <div className="relative w-full">
                  {hoveredFin && (
                    <div
                      className="pointer-events-none absolute z-10 bg-[#121214] text-white text-[11.5px] rounded-xl px-3 py-2 shadow-lg"
                      style={{
                        left: `${Math.min((hoveredFin.cx / 760) * 100, 72)}%`,
                        top: '8px',
                      }}
                    >
                      <div className="font-semibold mb-0.5">{hoveredFin.month} (DEMO)</div>
                      <div>
                        Ingresos: <span className="text-[#FF4D5A] font-semibold">{hoveredFin.ing}</span>
                      </div>
                      <div>Costos: {hoveredFin.cos}</div>
                      <div>
                        Resultado: <span className="text-emerald-400 font-semibold">{hoveredFin.res}</span>
                      </div>
                    </div>
                  )}
                  <svg
                    viewBox="0 0 760 225"
                    className="w-full h-[225px]"
                    role="img"
                    aria-label="Gráfica de ingresos, costos operativos y resultado operativo"
                  >
                    <defs>
                      <linearGradient id="finCoralGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF4D5A" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#FF4D5A" stopOpacity="0" />
                      </linearGradient>
                      <linearGradient id="finGreenGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#24965B" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#24965B" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <g stroke="#E8E8EC" strokeWidth="1">
                      <line x1="52" y1="22" x2="738" y2="22" />
                      <line x1="52" y1="68" x2="738" y2="68" />
                      <line x1="52" y1="114" x2="738" y2="114" />
                      <line x1="52" y1="160" x2="738" y2="160" />
                      <line x1="52" y1="196" x2="738" y2="196" />
                    </g>
                    <g fill="#72727A" fontSize="11">
                      <text x="4" y="26">$100k</text>
                      <text x="8" y="72">$75k</text>
                      <text x="8" y="118">$50k</text>
                      <text x="8" y="164">$25k</text>
                      <text x="26" y="200">$0</text>
                    </g>
                    <path
                      d="M60 124 C 150 112, 220 96, 300 90 C 380 84, 460 66, 540 58 C 620 50, 680 38, 730 32 L 730 196 L 60 196 Z"
                      fill="url(#finCoralGrad)"
                    />
                    <path
                      d="M60 124 C 150 112, 220 96, 300 90 C 380 84, 460 66, 540 58 C 620 50, 680 38, 730 32"
                      fill="none"
                      stroke="#FF4D5A"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M60 148 C 150 138, 220 126, 300 120 C 380 114, 460 100, 540 94 C 620 88, 680 80, 730 74 L 730 196 L 60 196 Z"
                      fill="url(#finGreenGrad)"
                    />
                    <path
                      d="M60 148 C 150 138, 220 126, 300 120 C 380 114, 460 100, 540 94 C 620 88, 680 80, 730 74"
                      fill="none"
                      stroke="#24965B"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M60 168 C 150 165, 220 160, 300 158 C 380 156, 460 152, 540 150 C 620 148, 680 146, 730 144"
                      fill="none"
                      stroke="#94A3B8"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      strokeLinecap="round"
                    />
                    {FIN_POINTS.map((pt) => (
                      <circle
                        key={pt.month}
                        cx={pt.cx}
                        cy={pt.cy}
                        r={5}
                        fill="#FF4D5A"
                        stroke="#FFF"
                        strokeWidth="2"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredFin(pt)}
                        onMouseLeave={() => setHoveredFin(null)}
                      />
                    ))}
                    <g fill="#72727A" fontSize="11">
                      <text x="52" y="216">Jul</text>
                      <text x="184" y="216">Ago</text>
                      <text x="320" y="216">Sep</text>
                      <text x="454" y="216">Oct</text>
                      <text x="590" y="216">Nov</text>
                      <text x="716" y="216">Dic</text>
                    </g>
                  </svg>
                </div>
              </article>

              {/* Distribución de suscripciones */}
              <article className="xl:col-span-4 bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[16px] font-semibold text-[#202024]">
                      Distribución de suscripciones
                    </h2>
                    <span className="text-[10px] font-semibold text-[#72727A] bg-[#F7F7F8] px-2 py-0.5 rounded border border-[#E8E8EC]">
                      DEMO
                    </span>
                  </div>
                  <p className="text-[12px] text-[#72727A] mt-0.5">
                    Cuentas activas por modalidad
                  </p>
                </div>

                <div className="inline-flex bg-[#F7F7F8] p-1 rounded-xl border border-[#E8E8EC] my-4 self-start">
                  <button
                    type="button"
                    onClick={() => setSubView('general')}
                    className={`px-2.5 py-1 rounded-lg text-[11.5px] transition-colors ${
                      subView === 'general'
                        ? 'font-semibold bg-white text-[#202024] shadow-sm'
                        : 'font-medium text-[#72727A]'
                    }`}
                  >
                    Gratuitos vs. Pago
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubView('plan')}
                    className={`px-2.5 py-1 rounded-lg text-[11.5px] transition-colors ${
                      subView === 'plan'
                        ? 'font-semibold bg-white text-[#202024] shadow-sm'
                        : 'font-medium text-[#72727A]'
                    }`}
                  >
                    Por plan
                  </button>
                </div>

                <div className="flex justify-center my-2">
                  <div className="relative w-44 h-44 flex items-center justify-center">
                    <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90" role="img" aria-label="Distribución de suscripciones">
                      <circle cx="90" cy="90" r="66" fill="none" stroke="#E8E8EC" strokeWidth="22" />
                      {subView === 'general' ? (
                        <>
                          <circle cx="90" cy="90" r="66" fill="none" stroke="#D1D5DB" strokeWidth="22" strokeDasharray="394 414.69" strokeDashoffset="0" />
                          <circle cx="90" cy="90" r="66" fill="none" stroke="#FF4D5A" strokeWidth="22" strokeDasharray="20.69 414.69" strokeDashoffset="-394" />
                        </>
                      ) : (
                        <>
                          <circle cx="90" cy="90" r="66" fill="none" stroke="#9CA3AF" strokeWidth="22" strokeDasharray="103.6 414.69" strokeDashoffset="0" />
                          <circle cx="90" cy="90" r="66" fill="none" stroke="#FF4D5A" strokeWidth="22" strokeDasharray="103.6 414.69" strokeDashoffset="-103.6" />
                          <circle cx="90" cy="90" r="66" fill="none" stroke="#FDA4AF" strokeWidth="22" strokeDasharray="207.49 414.69" strokeDashoffset="-207.2" />
                        </>
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-[22px] font-bold text-[#202024] tabular-nums leading-none">
                        {subView === 'general' ? '12,480' : '184'}
                      </span>
                      <span className="text-[11px] text-[#72727A] mt-1">
                        {subView === 'general' ? 'Cuentas totales' : 'Suscripciones de pago'}
                      </span>
                    </div>
                  </div>
                </div>

                {subView === 'general' ? (
                  <div className="space-y-2.5 mt-3 text-[12.5px]">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-[#202024] font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D5A]" />
                        Suscripciones de pago
                      </span>
                      <span className="font-semibold text-[#202024] tabular-nums">184 (1.5%)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-[#202024] font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#D1D5DB]" />
                        Usuarios gratuitos
                      </span>
                      <span className="font-semibold text-[#202024] tabular-nums">12,296 (98.5%)</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 mt-3 text-[12.5px]">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-[#202024] font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D5A]" />
                        Nivel organizacional
                      </span>
                      <span className="font-semibold text-[#202024] tabular-nums">46 (25.0%)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-[#202024] font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#FDA4AF]" />
                        Nivel comercial
                      </span>
                      <span className="font-semibold text-[#202024] tabular-nums">92 (50.0%)</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-[#202024] font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#9CA3AF]" />
                        Nivel creador
                      </span>
                      <span className="font-semibold text-[#202024] tabular-nums">46 (25.0%)</span>
                    </div>
                  </div>
                )}
              </article>
            </section>

            {/* Priority Operational Row */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Alertas administrativas */}
              <article className="lg:col-span-4 bg-white rounded-[16px] p-5 border border-[#E8E8EC] shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3.5">
                    <h2 className="text-[15px] font-semibold text-[#202024]">
                      Alertas administrativas
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#DC2626] text-[11px] font-semibold tabular-nums">
                      2 críticas
                    </span>
                  </div>
                  <div className="space-y-2.5 text-[12.5px]">
                    <div className="p-3 rounded-xl bg-[#FEF2F2] border border-red-200/80 flex items-start justify-between gap-2.5">
                      <span className="font-medium text-[#202024]">
                        Aumento inesperado del costo de IA (+24%)
                      </span>
                      <button
                        type="button"
                        onClick={() => setModalAction('Revisar costo de IA')}
                        className="text-[11.5px] font-semibold text-[#DC2626] hover:underline shrink-0"
                      >
                        Revisar
                      </button>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FEF2F2] border border-red-200/80 flex items-start justify-between gap-2.5">
                      <span className="font-medium text-[#202024]">
                        4 procesamientos multimedia fallidos
                      </span>
                      <button
                        type="button"
                        onClick={() => setModalAction('Ver cola multimedia')}
                        className="text-[11.5px] font-semibold text-[#DC2626] hover:underline shrink-0"
                      >
                        Ver cola
                      </button>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FEF6E6] border border-amber-200/80 flex items-start justify-between gap-2.5">
                      <span className="font-medium text-[#202024]">
                        17 evidencias pendientes de revisión
                      </span>
                      <button
                        type="button"
                        onClick={() => setModerationOpen(true)}
                        className="text-[11.5px] font-semibold text-[#D97706] hover:underline shrink-0"
                      >
                        Evidencias
                      </button>
                    </div>
                    <div className="p-3 rounded-xl bg-[#FEF6E6] border border-amber-200/80 flex items-start justify-between gap-2.5">
                      <span className="font-medium text-[#202024]">
                        3 pagos no conciliados y 2 docs con error
                      </span>
                      <button
                        type="button"
                        onClick={() => setModalAction('Conciliar finanzas')}
                        className="text-[11.5px] font-semibold text-[#D97706] hover:underline shrink-0"
                      >
                        Finanzas
                      </button>
                    </div>
                  </div>
                </div>
              </article>

              {/* Pendientes de revisión */}
              <article className="lg:col-span-4 bg-white rounded-[16px] p-5 border border-[#E8E8EC] shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3.5">
                    <h2 className="text-[15px] font-semibold text-[#202024]">
                      Pendientes de revisión
                    </h2>
                    <span className="text-[11px] font-semibold text-[#72727A] tabular-nums">DEMO</span>
                  </div>
                  <div className="divide-y divide-[#E8E8EC] text-[13px]">
                    {[
                      { label: 'Contenido pendiente', badge: 'En revisión', count: 42, tone: 'amber' },
                      { label: 'Reclamaciones de perfiles', badge: 'Prioritario', count: 8, tone: 'red' },
                      { label: 'Evidencias pendientes', badge: 'Pendiente', count: 17, tone: 'gray' },
                      { label: 'Reportes de usuarios', badge: 'Prioritario', count: 11, tone: 'red' },
                      { label: 'Discrepancias de información', badge: 'Resuelto', count: 5, tone: 'green' },
                    ].map((row) => (
                      <button
                        key={row.label}
                        type="button"
                        onClick={() => setModerationOpen(true)}
                        className="w-full flex items-center justify-between py-2.5 hover:bg-[#F7F7F8]/70 px-1.5 rounded-lg transition-colors text-left"
                      >
                        <span className="font-medium text-[#202024]">{row.label}</span>
                        <span className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              row.tone === 'red'
                                ? 'bg-[#FEF2F2] text-[#DC2626]'
                                : row.tone === 'amber'
                                  ? 'bg-[#FEF6E6] text-[#D97706]'
                                  : row.tone === 'green'
                                    ? 'bg-[#EAF7F0] text-[#24965B]'
                                    : 'bg-[#F7F7F8] text-[#72727A]'
                            }`}
                          >
                            {row.badge}
                          </span>
                          <span className="font-bold text-[#202024] tabular-nums">{row.count}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setModerationOpen(true)}
                  className="mt-4 w-full py-2.5 rounded-xl bg-[#FF4D5A] hover:bg-[#E63B48] text-white text-[13px] font-semibold transition-colors"
                >
                  Abrir bandeja de revisión
                </button>
              </article>

              {/* Estado del sistema */}
              <article className="lg:col-span-4 bg-white rounded-[16px] p-5 border border-[#E8E8EC] shadow-sm flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3.5">
                    <h2 className="text-[15px] font-semibold text-[#202024]">
                      Estado del sistema
                    </h2>
                    <span className="text-[11px] font-semibold text-[#72727A]">DEMO</span>
                  </div>

                  <ul className="space-y-2 text-[12.5px]">
                    {[
                      { name: 'Base de datos', status: 'Operativo', warn: false },
                      { name: 'Automatizaciones', status: 'Operativo', warn: false },
                      { name: 'Procesamiento multimedia', status: 'Rendimiento reducido', warn: true },
                      { name: 'Almacenamiento', status: 'Operativo', warn: false },
                      { name: 'Proveedores de IA', status: 'Operativo', warn: false },
                      { name: 'Asistente Diezd10', status: 'Operativo', warn: false },
                      { name: 'Sistema de pagos', status: 'Operativo', warn: false },
                    ].map((srv) => (
                      <li key={srv.name} className="flex items-center justify-between">
                        <span className="text-[#202024] font-medium">{srv.name}</span>
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold ${
                            srv.warn ? 'text-[#D97706]' : 'text-[#24965B]'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              srv.warn ? 'bg-[#D97706]' : 'bg-[#24965B]'
                            }`}
                          />
                          {srv.status}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-[#E8E8EC] text-[12px]">
                    <div className="p-2 rounded-lg bg-[#F7F7F8]">
                      <span className="text-[#72727A] block">Trabajos en cola</span>
                      <strong className="text-[#202024] tabular-nums">14</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-[#F7F7F8]">
                      <span className="text-[#72727A] block">Procesándose</span>
                      <strong className="text-[#202024] tabular-nums">6</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-[#FEF2F2]">
                      <span className="text-[#DC2626] block">Fallidos</span>
                      <strong className="text-[#DC2626] tabular-nums">4</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-[#F7F7F8]">
                      <span className="text-[#72727A] block">Almacenamiento</span>
                      <strong className="text-[#202024] tabular-nums">420 GB</strong>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setModalAction('Ver operaciones de infraestructura')}
                  className="mt-3 w-full py-2 rounded-xl border border-[#E8E8EC] bg-[#F7F7F8] hover:bg-gray-100 text-[12.5px] font-semibold text-[#202024] transition-colors"
                >
                  Ver operaciones
                </button>
              </article>
            </section>

            {/* Consumo de IA + Crecimiento de la comunidad */}
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              <article className="xl:col-span-6 bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm flex flex-col justify-between">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-[16px] font-semibold text-[#202024]">
                        Consumo de inteligencia artificial
                      </h2>
                      <span className="text-[10px] font-semibold text-[#72727A] bg-[#F7F7F8] px-2 py-0.5 rounded border border-[#E8E8EC]">
                        DEMO
                      </span>
                    </div>
                    <p className="text-[12px] text-[#72727A] mt-0.5">
                      Comparativa por servicio de IA
                    </p>
                  </div>
                  <div className="inline-flex bg-[#F7F7F8] p-1 rounded-xl border border-[#E8E8EC]">
                    <button
                      type="button"
                      onClick={() => setAiMode('cost')}
                      className={`px-2.5 py-1 rounded-lg text-[11.5px] ${
                        aiMode === 'cost'
                          ? 'font-semibold bg-white text-[#202024] shadow-sm'
                          : 'font-medium text-[#72727A]'
                      }`}
                    >
                      Costo (MXN)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiMode('ops')}
                      className={`px-2.5 py-1 rounded-lg text-[11.5px] ${
                        aiMode === 'ops'
                          ? 'font-semibold bg-white text-[#202024] shadow-sm'
                          : 'font-medium text-[#72727A]'
                      }`}
                    >
                      Operaciones
                    </button>
                  </div>
                </div>

                <div className="space-y-3 text-[12.5px]">
                  {AI_CONSUMPTION_DATA.map((item) => {
                    const width = aiMode === 'ops' ? item.pctOps : item.pctCost;
                    const primaryVal = aiMode === 'ops' ? item.ops : item.cost;
                    const secondaryVal = aiMode === 'ops' ? item.cost : item.ops;
                    return (
                      <div key={item.name}>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-medium text-[#202024]">{item.name}</span>
                          <span className="flex items-center gap-2 tabular-nums">
                            <span className="text-[#72727A]">{secondaryVal}</span>
                            <strong className="text-[#202024]">{primaryVal}</strong>
                            <span className="text-[11px] font-semibold text-[#24965B]">
                              {item.delta}
                            </span>
                          </span>
                        </div>
                        <div className="h-2.5 bg-[#F7F7F8] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#FF4D5A] rounded-full transition-all duration-200"
                            style={{ width: `${width}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </article>

              <article className="xl:col-span-6 bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm flex flex-col justify-between">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-[16px] font-semibold text-[#202024]">
                        Crecimiento de la comunidad
                      </h2>
                      <span className="text-[10px] font-semibold text-[#72727A] bg-[#F7F7F8] px-2 py-0.5 rounded border border-[#E8E8EC]">
                        DEMO
                      </span>
                    </div>
                    <p className="text-[12px] text-[#72727A] mt-0.5">
                      Registros, usuarios activos y recurrentes
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 mb-4">
                  <div className="p-3 rounded-xl bg-[#F7F7F8] border border-[#E8E8EC]">
                    <span className="text-[11px] text-[#72727A] block">Nuevos registros</span>
                    <strong className="text-[17px] font-bold text-[#202024] tabular-nums">
                      1,384
                    </strong>
                    <span className="text-[11px] font-semibold text-[#24965B] block">+12.5%</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F7F8] border border-[#E8E8EC]">
                    <span className="text-[11px] text-[#72727A] block">Usuarios activos</span>
                    <strong className="text-[17px] font-bold text-[#202024] tabular-nums">
                      5,920
                    </strong>
                    <span className="text-[11px] font-semibold text-[#24965B] block">+9.1%</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F7F8] border border-[#E8E8EC]">
                    <span className="text-[11px] text-[#72727A] block">Tasa de retorno</span>
                    <strong className="text-[17px] font-bold text-[#202024] tabular-nums">
                      41%
                    </strong>
                    <span className="text-[11px] text-[#72727A] block">Dato ilustrativo</span>
                  </div>
                </div>

                <svg viewBox="0 0 540 165" className="w-full h-[165px]" role="img" aria-label="Gráfica de crecimiento de la comunidad">
                  <g stroke="#E8E8EC" strokeWidth="1">
                    <line x1="36" y1="20" x2="520" y2="20" />
                    <line x1="36" y1="60" x2="520" y2="60" />
                    <line x1="36" y1="100" x2="520" y2="100" />
                    <line x1="36" y1="136" x2="520" y2="136" />
                  </g>
                  <path d="M40 112 C 120 96, 200 84, 280 72 C 360 60, 440 42, 515 28" fill="none" stroke="#FF4D5A" strokeWidth="2.4" strokeLinecap="round" />
                  <path d="M40 124 C 120 118, 200 108, 280 96 C 360 88, 440 76, 515 64" fill="none" stroke="#202024" strokeWidth="2" strokeLinecap="round" />
                  <path d="M40 130 C 120 126, 200 120, 280 114 C 360 108, 440 102, 515 92" fill="none" stroke="#24965B" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />
                  <g fill="#72727A" fontSize="10.5">
                    <text x="40" y="155">Sem 1</text>
                    <text x="190" y="155">Sem 2</text>
                    <text x="345" y="155">Sem 3</text>
                    <text x="488" y="155">Sem 4</text>
                  </g>
                </svg>

                <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-[#72727A] pt-2">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D5A]" />
                    Usuarios activos
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#202024]" />
                    Usuarios recurrentes
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#24965B]" />
                    Nuevos registros
                  </span>
                </div>
              </article>
            </section>

            {/* Inteligencia urbana + Cobertura de Diezd10 */}
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              <article className="xl:col-span-7 bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm flex flex-col gap-5">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[16px] font-semibold text-[#202024]">
                      ¿Qué están buscando las personas?
                    </h2>
                    <span className="text-[10px] font-semibold text-[#72727A] bg-[#F7F7F8] px-2 py-0.5 rounded border border-[#E8E8EC]">
                      DEMO · Anonimizado
                    </span>
                  </div>
                  <p className="text-[12px] text-[#72727A] mt-0.5">
                    Inteligencia urbana agregada por categorías de interés y consultas sin resolver
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[12.5px]">
                  {[
                    { name: 'Gastronomía', count: '3,420', pct: 92, color: '#FF4D5A' },
                    { name: 'Senderismo', count: '2,890', pct: 78, color: '#FF4D5A' },
                    { name: 'Eventos', count: '2,510', pct: 68, color: '#FF4D5A' },
                    { name: 'Historia', count: '2,140', pct: 58, color: '#FF4D5A' },
                    { name: 'Servicios', count: '1,860', pct: 50, color: '#202024' },
                    { name: 'Cultura', count: '1,690', pct: 45, color: '#202024' },
                    { name: 'Deportes', count: '1,210', pct: 33, color: '#94A3B8' },
                    { name: 'Accesibilidad', count: '1,080', pct: 29, color: '#24965B' },
                  ].map((cat) => (
                    <div key={cat.name}>
                      <div className="flex justify-between mb-1">
                        <span className="font-medium text-[#202024]">{cat.name}</span>
                        <span className="font-semibold tabular-nums">{cat.count}</span>
                      </div>
                      <div className="h-2 bg-[#F7F7F8] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${cat.pct}%`, backgroundColor: cat.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <h3 className="text-[13px] font-semibold text-[#202024] mb-2">
                    Consultas sin resolver
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="border-b border-[#E8E8EC] text-[11px] font-semibold uppercase tracking-wider text-[#72727A]">
                          <th className="py-2 pr-2">Necesidad detectada</th>
                          <th className="py-2 px-2">Ciudad / región</th>
                          <th className="py-2 px-2">Frecuencia</th>
                          <th className="py-2 px-2">Motivo</th>
                          <th className="py-2 pl-2 text-right">Tendencia</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E8E8EC]">
                        <tr>
                          <td className="py-2.5 pr-2 font-medium text-[#202024]">
                            Rutas de senderismo con información de accesibilidad
                          </td>
                          <td className="py-2.5 px-2 text-[#72727A]">Guanajuato</td>
                          <td className="py-2.5 px-2 font-semibold tabular-nums">148</td>
                          <td className="py-2.5 px-2 text-[#72727A]">Sin evidencia</td>
                          <td className="py-2.5 pl-2 text-right font-semibold text-[#24965B] tabular-nums">+28%</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 pr-2 font-medium text-[#202024]">
                            Actividades familiares gratuitas
                          </td>
                          <td className="py-2.5 px-2 text-[#72727A]">León</td>
                          <td className="py-2.5 px-2 font-semibold tabular-nums">119</td>
                          <td className="py-2.5 px-2 text-[#72727A]">Baja cobertura</td>
                          <td className="py-2.5 pl-2 text-right font-semibold text-[#24965B] tabular-nums">+19%</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 pr-2 font-medium text-[#202024]">
                            Restaurantes con espacios tranquilos
                          </td>
                          <td className="py-2.5 px-2 text-[#72727A]">Querétaro</td>
                          <td className="py-2.5 px-2 font-semibold tabular-nums">94</td>
                          <td className="py-2.5 px-2 text-[#72727A]">Atributo faltante</td>
                          <td className="py-2.5 pl-2 text-right font-semibold text-[#24965B] tabular-nums">+14%</td>
                        </tr>
                        <tr>
                          <td className="py-2.5 pr-2 font-medium text-[#202024]">
                            Eventos con información en lengua de señas
                          </td>
                          <td className="py-2.5 px-2 text-[#72727A]">CDMX</td>
                          <td className="py-2.5 px-2 font-semibold tabular-nums">82</td>
                          <td className="py-2.5 px-2 text-[#72727A]">Sin verificación</td>
                          <td className="py-2.5 pl-2 text-right font-semibold text-[#D97706] tabular-nums">+31%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </article>

              {/* Cobertura de Diezd10 */}
              <article className="xl:col-span-5 bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[16px] font-semibold text-[#202024]">
                        Cobertura de Diezd10
                      </h2>
                      <span className="text-[10px] font-semibold text-[#72727A] bg-[#F7F7F8] px-2 py-0.5 rounded border border-[#E8E8EC]">
                        DEMO
                      </span>
                    </div>
                    <select
                      aria-label="Capa de cobertura"
                      value={coverageLayer}
                      onChange={(e) => setCoverageLayer(e.target.value)}
                      className="bg-[#F7F7F8] border border-[#E8E8EC] rounded-xl px-2.5 py-1 text-[11.5px] font-medium text-[#202024]"
                    >
                      {Object.keys(COVERAGE_LAYERS).map((layer) => (
                        <option key={layer}>{layer}</option>
                      ))}
                    </select>
                  </div>
                  <p className="text-[12px] text-[#72727A]">
                    Concentración demostrativa por ciudad en México · {coverageLayer}
                  </p>
                </div>

                <div className="relative bg-[#F7F7F8] rounded-2xl border border-[#E8E8EC] p-3 flex items-center justify-center">
                  <svg viewBox="0 0 360 220" className="w-full h-[185px]" role="img" aria-label="Mapa de cobertura de Diezd10 en México">
                    <path
                      d="M40 35 L95 40 L125 65 L165 60 L195 85 L230 95 L255 125 L295 120 L315 140 L285 162 L245 155 L215 178 L175 168 L145 145 L110 120 L75 95 L50 75 Z"
                      fill="#FFFFFF"
                      stroke="#DCDCE2"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <g>
                      <circle cx="152" cy="115" r="14" fill="#FF4D5A" fillOpacity="0.18" />
                      <circle cx="152" cy="115" r="4.5" fill="#FF4D5A" />
                      <text x="116" y="112" fontSize="9.5" fontWeight="600" fill="#202024">León</text>

                      <circle cx="166" cy="122" r="16" fill="#FF4D5A" fillOpacity="0.22" />
                      <circle cx="166" cy="122" r="5" fill="#FF4D5A" />
                      <text x="174" y="121" fontSize="9.5" fontWeight="600" fill="#202024">Guanajuato</text>

                      <circle cx="178" cy="131" r="11" fill="#FF4D5A" fillOpacity="0.16" />
                      <circle cx="178" cy="131" r="4" fill="#FF4D5A" />

                      <circle cx="192" cy="137" r="13" fill="#FF4D5A" fillOpacity="0.18" />
                      <circle cx="192" cy="137" r="4.5" fill="#FF4D5A" />
                      <text x="200" y="138" fontSize="9.5" fontWeight="600" fill="#202024">Querétaro</text>

                      <circle cx="212" cy="154" r="18" fill="#FF4D5A" fillOpacity="0.24" />
                      <circle cx="212" cy="154" r="5.5" fill="#FF4D5A" />
                      <text x="222" y="158" fontSize="9.5" fontWeight="600" fill="#202024">CDMX</text>
                    </g>
                  </svg>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[12px]">
                  {activeCoverageCities.map((c, idx) => (
                    <div
                      key={c.city}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#F7F7F8] ${
                        idx === activeCoverageCities.length - 1 ? 'col-span-2' : ''
                      }`}
                    >
                      <span className="font-medium text-[#202024]">{c.city}</span>
                      <strong
                        className={`tabular-nums ${
                          c.highlight ? 'text-[#FF4D5A]' : 'text-[#202024]'
                        }`}
                      >
                        {c.val.toLocaleString('en-US')}
                      </strong>
                    </div>
                  ))}
                </div>
              </article>
            </section>

            {/* Actividad reciente de la plataforma */}
            <section
              id="admin-actividad"
              className="bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[16px] font-semibold text-[#202024]">
                      Actividad reciente de la plataforma
                    </h2>
                    <span className="text-[10px] font-semibold text-[#72727A] bg-[#F7F7F8] px-2 py-0.5 rounded border border-[#E8E8EC]">
                      DEMO
                    </span>
                  </div>
                  <p className="text-[12px] text-[#72727A] mt-0.5">
                    Registro cronológico de eventos operativos sujetos a permisos · {period}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#E8E8EC] text-[11px] font-semibold uppercase tracking-wider text-[#72727A]">
                      <th className="py-2.5 pr-3">Evento</th>
                      <th className="py-2.5 px-3">Usuario u organización</th>
                      <th className="py-2.5 px-3">Servicio</th>
                      <th className="py-2.5 px-3">Fecha</th>
                      <th className="py-2.5 px-3">Estado</th>
                      <th className="py-2.5 pl-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E8EC]">
                    {filteredEvents.map((ev, i) => (
                      <tr key={i} className="hover:bg-[#F7F7F8]/60">
                        <td className="py-3 pr-3 font-medium text-[#202024]">{ev.event}</td>
                        <td className="py-3 px-3 text-[#72727A]">{ev.actor}</td>
                        <td className="py-3 px-3 text-[#72727A]">{ev.service}</td>
                        <td className="py-3 px-3 text-[#9A9AA3] tabular-nums">{ev.date}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              ev.tone === 'green'
                                ? 'bg-[#EAF7F0] text-[#24965B]'
                                : ev.tone === 'amber'
                                  ? 'bg-[#FEF6E6] text-[#D97706]'
                                  : 'bg-[#FEF2F2] text-[#DC2626]'
                            }`}
                          >
                            {ev.status}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => setModalAction(ev.modal)}
                            className={`text-[12px] font-semibold hover:underline ${
                              ev.tone === 'red' ? 'text-[#DC2626]' : 'text-[#FF4D5A]'
                            }`}
                          >
                            {ev.action}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
          )}
        </main>
      </div>

      {/* Confirmation / Audit Modal */}
      {modalAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#121214]/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalAction(null);
          }}
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E8E8EC] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="admin-modal-title" className="text-[16px] font-bold text-[#202024]">
                  {modalAction}
                </h3>
                <p className="text-[13px] text-[#72727A] mt-1">
                  Esta acción abrirá el módulo correspondiente y quedará registrada en la bitácora de auditoría.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAction(null)}
                className="p-1.5 rounded-lg text-[#72727A] hover:bg-[#F7F7F8]"
                aria-label="Cerrar"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setModalAction(null)}
                className="px-4 py-2 rounded-xl border border-[#E8E8EC] text-[13px] font-semibold text-[#202024] hover:bg-[#F7F7F8]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => triggerAuditConfirm(modalAction)}
                className="px-4 py-2 rounded-xl bg-[#FF4D5A] hover:bg-[#E63B48] text-white text-[13px] font-semibold"
              >
                Continuar al módulo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bandeja de revisión / Moderación Modal */}
      {moderationOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bandeja de revisión y moderación"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#121214]/55 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModerationOpen(false);
          }}
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#E8E8EC] p-6 shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-[17px] font-bold text-[#202024]">
                  Bandeja de revisión y evidencias
                </h3>
                <p className="text-[12.5px] text-[#72727A]">
                  Valida evidencias comunitarias, reclamaciones de perfiles y reportes activos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModerationOpen(false)}
                className="p-1.5 rounded-lg text-[#72727A] hover:bg-[#F7F7F8]"
                aria-label="Cerrar bandeja"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <div className="overflow-y-auto space-y-2.5 pr-1">
              {moderationQueue.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-[#E8E8EC] bg-[#F7F7F8] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-[#202024]">
                        {item.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                          item.priority === 'Resuelto'
                            ? 'bg-[#EAF7F0] text-[#24965B]'
                            : item.priority === 'Prioritario'
                              ? 'bg-[#FEF2F2] text-[#DC2626]'
                              : 'bg-[#FEF6E6] text-[#D97706]'
                        }`}
                      >
                        {item.priority}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#72727A] mt-0.5">
                      {item.category} · {item.orgOrUser} ({item.region}) — {item.detail}
                    </p>
                  </div>
                  {item.priority !== 'Resuelto' && (
                    <button
                      type="button"
                      onClick={() => handleResolveModeration(item.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#24965B] text-white text-[12px] font-semibold hover:opacity-90 shrink-0"
                    >
                      Aprobar y resolver
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
