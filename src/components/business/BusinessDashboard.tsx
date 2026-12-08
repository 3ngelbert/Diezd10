import React, { useMemo, useState } from 'react';
import {
  BusinessProfile,
  BusinessScript,
  D10_IMAGES,
  INITIAL_BUSINESS_PROFILES,
  INITIAL_BUSINESS_SCRIPTS,
} from '../../data/diezd10Data';
import { SmartImage } from '../SmartImage';
import {
  BusinessActionModal,
  BusinessModalType,
} from './BusinessActionModal';

type BusinessNavSection =
  | 'inicio'
  | 'mis-perfiles'
  | 'contenido'
  | 'speech'
  | 'me-encanta'
  | 'documentos'
  | 'evidencias'
  | 'resultados'
  | 'integraciones'
  | 'mi-plan'
  | 'configuracion';

const RANGE_METRICS = {
  '7d': {
    views: '3,410',
    reactions: '512',
    queries: '184',
    posts: '12',
    delta: '+18% vs. semana anterior',
    path1: 'M40 170 C 120 156, 180 144, 240 132 C 320 120, 410 98, 520 84 C 600 72, 650 56, 700 48',
    area1: 'M40 170 C 120 156, 180 144, 240 132 C 320 120, 410 98, 520 84 C 600 72, 650 56, 700 48 L 700 192 L 40 192 Z',
    labels: ['Lun', 'Mié', 'Vie', 'Sáb', 'Hoy'],
  },
  '30d': {
    views: '12,420',
    reactions: '1,894',
    queries: '642',
    posts: '48',
    delta: '+32% vs. periodo anterior',
    path1: 'M40 162 C 110 148, 145 118, 210 124 C 275 130, 310 88, 375 94 C 440 100, 485 62, 550 68 C 615 74, 650 38, 700 32',
    area1: 'M40 162 C 110 148, 145 118, 210 124 C 275 130, 310 88, 375 94 C 440 100, 485 62, 550 68 C 615 74, 650 38, 700 32 L 700 192 L 40 192 Z',
    labels: ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Hoy'],
  },
  '90d': {
    views: '34,890',
    reactions: '5,120',
    queries: '1,840',
    posts: '120',
    delta: '+44% vs. trimestre anterior',
    path1: 'M40 178 C 120 162, 180 142, 240 136 C 320 128, 390 102, 470 86 C 550 70, 630 44, 700 24',
    area1: 'M40 178 C 120 162, 180 142, 240 136 C 320 128, 390 102, 470 86 C 550 70, 630 44, 700 24 L 700 192 L 40 192 Z',
    labels: ['Mes 1', 'Mes 2', 'Mes 3', 'Sem 11', 'Hoy'],
  },
};

export const BusinessDashboard: React.FC = () => {
  const [activeNav, setActiveNav] = useState<BusinessNavSection>('inicio');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState('Café San Roque · Negocio');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [chartRange, setChartRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [profiles, setProfiles] = useState<BusinessProfile[]>(INITIAL_BUSINESS_PROFILES);
  const [scripts, setScripts] = useState<BusinessScript[]>(INITIAL_BUSINESS_SCRIPTS);
  const [modalType, setModalType] = useState<BusinessModalType>(null);
  const [pendingEvidenceDone, setPendingEvidenceDone] = useState(false);
  const [activities, setActivities] = useState([
    { title: 'Se generó un nuevo guion', subtitle: 'Recorrido Café San Roque · Hace 14 min', tone: 'coral' },
    { title: 'El video fue procesado', subtitle: 'Miradores de Guanajuato · Hace 42 min', tone: 'neutral' },
    { title: 'Se completaron subtítulos', subtitle: 'Español e inglés · Hace 2 h', tone: 'neutral' },
    { title: 'Se agregó una evidencia', subtitle: 'Acceso en planta baja · Hace 3 h', tone: 'success' },
    { title: 'Se actualizó un perfil', subtitle: 'Festival Nocturno · Ayer', tone: 'neutral' },
    { title: 'Se activó el bot Diezd10', subtitle: 'Asistente web conectado · Ayer', tone: 'dark' },
  ]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      const matchesProfileSelector =
        selectedProfile.startsWith('Todos') ||
        selectedProfile.toLowerCase().includes(p.name.toLowerCase().split(' ')[0]);
      if (!q) return selectedProfile.startsWith('Todos') ? true : true || matchesProfileSelector;
      return (
        p.name.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q)
      );
    });
  }, [profiles, searchQuery, selectedProfile]);

  const activeRangeData = RANGE_METRICS[chartRange];

  const handleCreateScript = (script: BusinessScript) => {
    setScripts((prev) => [script, ...prev]);
  };

  const handleCreateProfile = (profile: BusinessProfile) => {
    setProfiles((prev) => [profile, ...prev]);
  };

  const handleLogActivity = (title: string, subtitle: string) => {
    setActivities((prev) => [{ title, subtitle, tone: 'coral' }, ...prev.slice(0, 6)]);
  };

  const navLinkClass = (id: BusinessNavSection) =>
    activeNav === id
      ? 'nav-active-pill flex items-center justify-between px-3.5 py-2.5 rounded-r-xl text-[14px] font-semibold text-white w-full text-left'
      : 'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[14px] font-medium text-white/70 hover:text-white hover:bg-[#1C1C20] transition-colors w-full text-left';

  return (
    <div className="min-h-screen bg-[#F7F7F8] text-[#121214] flex flex-col lg:flex-row">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-[#121214]/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed Dark Left Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 w-[256px] shrink-0 min-h-screen bg-[#121214] text-white flex flex-col justify-between border-r border-[#242429] transform transition-transform duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 flex flex-col gap-6">
          {/* Brand Header */}
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-2.5">
              <span className="text-[26px] font-extrabold tracking-tight leading-none text-white">
                D<span className="text-[#FF4D5A]">10</span>
              </span>
              <span className="text-[11px] font-semibold tracking-wider uppercase text-white/60 bg-white/10 px-2 py-0.5 rounded-full">
                Business
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-[#1C1C20]"
              aria-label="Cerrar menú"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Navegación principal" className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveNav('inicio');
                setSidebarOpen(false);
              }}
              className={navLinkClass('inicio')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'inicio' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <rect width="7" height="9" x="3" y="3" rx="1" />
                  <rect width="7" height="5" x="14" y="3" rx="1" />
                  <rect width="7" height="9" x="14" y="12" rx="1" />
                  <rect width="7" height="5" x="3" y="16" rx="1" />
                </svg>
                <span>Inicio</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('mis-perfiles');
                setSidebarOpen(false);
              }}
              className={navLinkClass('mis-perfiles')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'mis-perfiles' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                <span>Mis perfiles</span>
              </span>
              <span className="text-[11px] font-semibold text-white/50 tabular-nums">
                {profiles.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('contenido');
                setSidebarOpen(false);
              }}
              className={navLinkClass('contenido')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'contenido' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z" />
                  <path d="m6.2 5.3 3.1 3.9" />
                  <path d="m12.4 3.4 3.1 4" />
                  <path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
                </svg>
                <span>Contenido</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('speech');
                setSidebarOpen(false);
              }}
              className={navLinkClass('speech')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'speech' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  <path d="M8 10h8" />
                  <path d="M8 14h4" />
                </svg>
                <span>Speech</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('me-encanta');
                setSidebarOpen(false);
              }}
              className={navLinkClass('me-encanta')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'me-encanta' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
                </svg>
                <span>Me encanta</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('documentos');
                setSidebarOpen(false);
              }}
              className={navLinkClass('documentos')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'documentos' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />
                </svg>
                <span>Documentos</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('evidencias');
                setSidebarOpen(false);
              }}
              className={navLinkClass('evidencias')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'evidencias' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                  <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                  <path d="m9 15 2 2 4-4" />
                </svg>
                <span>Evidencias</span>
              </span>
              {!pendingEvidenceDone && (
                <span className="w-2 h-2 rounded-full bg-[#FF4D5A]" aria-label="1 pendiente" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('resultados');
                setSidebarOpen(false);
              }}
              className={navLinkClass('resultados')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'resultados' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M3 3v18h18" />
                  <path d="M18 17V9" />
                  <path d="M13 17V5" />
                  <path d="M8 17v-3" />
                </svg>
                <span>Resultados</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('integraciones');
                setSidebarOpen(false);
              }}
              className={navLinkClass('integraciones')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'integraciones' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z" />
                  <path d="m2 22 3-3" />
                  <path d="M7.5 13.5 10 11" />
                  <path d="M10.5 16.5 13 14" />
                  <path d="m18 3-4 4h6l-4 4" />
                </svg>
                <span>Integraciones</span>
              </span>
            </button>

            <div className="my-2 border-t border-[#242429]" />

            <button
              type="button"
              onClick={() => {
                setActiveNav('mi-plan');
                setSidebarOpen(false);
              }}
              className={navLinkClass('mi-plan')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'mi-plan' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <rect width="20" height="14" x="2" y="5" rx="2" />
                  <line x1="2" x2="22" y1="10" y2="10" />
                </svg>
                <span>Mi plan</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav('configuracion');
                setSidebarOpen(false);
              }}
              className={navLinkClass('configuracion')}
            >
              <span className="flex items-center gap-3">
                <svg className={`w-[18px] h-[18px] shrink-0 ${activeNav === 'configuracion' ? 'text-[#FF4D5A]' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span>Configuración</span>
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom Plan Summary Card */}
        <div className="p-4 m-4 rounded-2xl bg-[#1C1C20] border border-[#242429]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] font-semibold text-white">Plan Business Pro</span>
            <span className="text-[11px] font-semibold text-[#FF4D5A] tabular-nums">68%</span>
          </div>
          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden mb-2.5">
            <div className="h-full bg-[#FF4D5A] rounded-full" style={{ width: '68%' }} />
          </div>
          <p className="text-[11px] text-white/60 leading-snug">
            Renovación en 5 días · 2 videos disponibles
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Horizontal Header */}
        <header className="sticky top-0 z-20 bg-[#F7F7F8]/90 backdrop-blur-md border-b border-[#EBEBEF] px-6 lg:px-8 py-4">
          <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-white border border-[#EBEBEF] text-[#121214] hover:bg-gray-50"
                aria-label="Abrir menú"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <line x1="4" x2="20" y1="12" y2="12" />
                  <line x1="4" x2="20" y1="6" y2="6" />
                  <line x1="4" x2="20" y1="18" y2="18" />
                </svg>
              </button>
              <div>
                <h1 className="text-[22px] font-bold tracking-tight text-[#121214] leading-tight">
                  Dashboard
                </h1>
                <p className="text-[13px] text-[#52525B]">
                  Hola, Sofía · Aquí tienes el pulso de tu cuenta hoy
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Active Profile Selector */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    setProfileMenuOpen((o) => !o);
                  }}
                  className="flex items-center gap-2.5 bg-white border border-[#EBEBEF] hover:border-gray-300 rounded-xl px-3.5 py-2 text-[13px] font-medium text-[#121214] shadow-sm transition-colors"
                >
                  <span className="w-2 h-2 rounded-full bg-[#059669] shrink-0" />
                  <span className="truncate max-w-[170px]">{selectedProfile}</span>
                  <svg className="w-4 h-4 text-[#8E8E98] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-[#EBEBEF] rounded-xl shadow-lg py-1.5 z-30">
                    <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8E8E98]">
                      Cambiar perfil activo
                    </div>
                    {[
                      'Café San Roque · Negocio',
                      `Todos los perfiles (${profiles.length})`,
                      'Miradores de Guanajuato · Ruta',
                      'Festival Nocturno · Evento',
                    ].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setSelectedProfile(opt);
                          setProfileMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 text-[13px] font-medium text-[#121214] hover:bg-[#F7F7F8] flex items-center justify-between"
                      >
                        <span>{opt}</span>
                        {selectedProfile === opt && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FF4D5A]" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Search Bar */}
              <div className="relative hidden sm:block">
                <svg
                  className="w-4 h-4 text-[#8E8E98] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar guiones, videos o perfiles..."
                  className="w-[240px] xl:w-[270px] bg-white border border-[#EBEBEF] rounded-xl pl-9 pr-3.5 py-2 text-[13px] text-[#121214] placeholder:text-[#8E8E98] focus:outline-none focus:ring-2 focus:ring-[#FF4D5A]/25 focus:border-[#FF4D5A] shadow-sm"
                />
              </div>

              {/* Current Plan Status */}
              <button
                type="button"
                onClick={() => setActiveNav('mi-plan')}
                className="hidden md:flex items-center gap-2 bg-[#FFF0F1] border border-[#FFD6D9] rounded-xl px-3 py-1.5"
              >
                <span className="w-2 h-2 rounded-full bg-[#FF4D5A]" />
                <span className="text-[12px] font-semibold text-[#FF4D5A]">Plan Pro · Activo</span>
              </button>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setNotifOpen((o) => !o);
                  }}
                  className="relative p-2.5 bg-white border border-[#EBEBEF] rounded-xl text-[#52525B] hover:text-[#121214] shadow-sm transition-colors"
                  aria-label="Notificaciones"
                >
                  <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
                  </svg>
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#FF4D5A] ring-2 ring-white" />
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 bg-white border border-[#EBEBEF] rounded-2xl shadow-lg p-3 z-30">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#EBEBEF]">
                      <span className="text-[13px] font-semibold text-[#121214]">Notificaciones</span>
                      <span className="text-[11px] font-semibold text-[#FF4D5A]">4 nuevas</span>
                    </div>
                    <ul className="space-y-2 text-[12px] text-[#52525B]">
                      <li className="p-2 rounded-lg bg-[#F7F7F8]">Tu plan se renueva en 5 días.</li>
                      <li className="p-2 rounded-lg bg-[#F7F7F8]">Hay 1 evidencia pendiente de revisión.</li>
                    </ul>
                  </div>
                )}
              </div>

              {/* User Avatar */}
              <button
                type="button"
                onClick={() => setActiveNav('configuracion')}
                className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-white transition-colors"
              >
                <SmartImage
                  src={D10_IMAGES.avatar}
                  alt="Sofía Ramírez"
                  className="w-9 h-9 rounded-full object-cover border border-[#EBEBEF]"
                />
                <div className="hidden xl:block text-left">
                  <p className="text-[13px] font-semibold text-[#121214] leading-none">Sofía R.</p>
                  <p className="text-[11px] text-[#8E8E98] mt-0.5">Directora</p>
                </div>
              </button>
            </div>
          </div>
        </header>

        {/* Main Dashboard Workspace */}
        <main className="flex-1 px-6 lg:px-8 py-6">
          <div className="max-w-[1360px] mx-auto flex flex-col gap-6">
            {activeNav !== 'inicio' && (
              <div className="bg-white rounded-2xl border border-[#EBEBEF] p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FF4D5A]">
                    Módulo D10 Business
                  </p>
                  <h2 className="text-[18px] font-bold text-[#121214] capitalize mt-0.5">
                    {activeNav.replace('-', ' ')}
                  </h2>
                  <p className="text-[13px] text-[#52525B] mt-0.5">
                    {activeNav === 'speech'
                      ? `${scripts.length} guiones generados listos para grabación y subtítulos.`
                      : activeNav === 'mis-perfiles'
                        ? `${profiles.length} perfiles públicos activos vinculados a tu organización.`
                        : 'Gestiona tus recursos, evidencias de accesibilidad y consumo del plan Business Pro.'}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setModalType(activeNav === 'speech' ? 'script' : 'profile')}
                    className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[13px] font-semibold hover:bg-[#E83E4B]"
                  >
                    {activeNav === 'speech' ? 'Nuevo guion IA' : 'Nueva acción'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('inicio')}
                    className="px-4 py-2 rounded-xl border border-[#EBEBEF] text-[13px] font-semibold text-[#121214] hover:bg-[#F7F7F8]"
                  >
                    Ver resumen general
                  </button>
                </div>
              </div>
            )}

            {/* Speech Scripts Drawer Card when Speech tab is selected */}
            {activeNav === 'speech' && (
              <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {scripts.map((sc) => (
                  <article
                    key={sc.id}
                    className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-[15px] font-bold text-[#121214]">{sc.title}</h3>
                        <p className="text-[12px] text-[#52525B]">
                          {sc.profileName} · {sc.tone} · {sc.durationSec}s
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#8E8E98]">{sc.createdAt}</span>
                    </div>
                    <p className="text-[13px] text-[#121214] leading-relaxed bg-[#F7F7F8] p-3 rounded-xl">
                      {sc.body}
                    </p>
                  </article>
                ))}
              </section>
            )}

            {/* 1. KPI Summary Cards Row */}
            <section
              aria-label="Resumen de métricas clave"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
            >
              <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">Contenido publicado</span>
                  <span className="w-9 h-9 rounded-xl bg-[#FFF0F1] text-[#FF4D5A] flex items-center justify-center shrink-0">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
                      <rect x="2" y="6" width="14" height="12" rx="2" />
                    </svg>
                  </span>
                </div>
                <div>
                  <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
                    48
                  </p>
                  <p className="text-[12px] text-[#059669] font-medium mt-2 flex items-center gap-1">
                    <span>+12%</span>
                    <span className="text-[#8E8E98] font-normal">vs. mes anterior</span>
                  </p>
                </div>
              </article>

              <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">Guiones generados</span>
                  <span className="w-9 h-9 rounded-xl bg-[#F7F7F8] text-[#121214] flex items-center justify-center shrink-0">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M15 12h-5" />
                      <path d="M15 8h-5" />
                      <path d="M19 17V5a2 2 0 0 0-2-2H4" />
                      <path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3" />
                    </svg>
                  </span>
                </div>
                <div>
                  <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
                    {122 + scripts.length}
                  </p>
                  <p className="text-[12px] text-[#8E8E98] mt-2">
                    {16 + scripts.length} creados esta semana
                  </p>
                </div>
              </article>

              <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">
                    Procesamientos realizados
                  </span>
                  <span className="w-9 h-9 rounded-xl bg-[#F7F7F8] text-[#121214] flex items-center justify-center shrink-0">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
                    </svg>
                  </span>
                </div>
                <div>
                  <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
                    86
                  </p>
                  <p className="text-[12px] text-[#8E8E98] mt-2">Subtítulos, voz y resúmenes IA</p>
                </div>
              </article>

              <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">Consumo del plan</span>
                  <span className="w-9 h-9 rounded-xl bg-[#F7F7F8] text-[#121214] flex items-center justify-center shrink-0">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="m12 14 4-4" />
                      <path d="M3.34 19a10 10 0 1 1 17.32 0" />
                    </svg>
                  </span>
                </div>
                <div>
                  <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
                    68%
                  </p>
                  <p className="text-[12px] text-[#8E8E98] mt-2">Renueva en 5 días</p>
                </div>
              </article>

              <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-[#52525B]">Perfiles activos</span>
                  <span className="w-9 h-9 rounded-xl bg-[#ECFDF5] text-[#059669] flex items-center justify-center shrink-0">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </span>
                </div>
                <div>
                  <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
                    {profiles.length}
                  </p>
                  <p className="text-[12px] text-[#8E8E98] mt-2">Negocio, rutas, eventos y tours</p>
                </div>
              </article>
            </section>

            {/* 2. Acciones rápidas */}
            <section
              aria-labelledby="quick-actions-heading"
              className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 id="quick-actions-heading" className="text-[15px] font-semibold text-[#121214]">
                    Acciones rápidas
                  </h2>
                  <p className="text-[12px] text-[#8E8E98]">
                    Inicia una tarea con IA o publica nuevo contenido en segundos
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
                <button
                  type="button"
                  onClick={() => setModalType('script')}
                  className="group flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-[#FF4D5A] text-white shadow-md hover:bg-[#E83E4B] transition-colors text-left"
                >
                  <span className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" />
                    </svg>
                  </span>
                  <span className="text-[13px] font-semibold leading-tight">Crear guion</span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalType('video')}
                  className="group flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-[#F7F7F8] hover:bg-[#FFF0F1] border border-transparent hover:border-[#FFD6D9] transition-colors text-left"
                >
                  <span className="w-8 h-8 rounded-lg bg-white text-[#121214] group-hover:text-[#FF4D5A] shadow-sm flex items-center justify-center">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" x2="12" y1="3" y2="15" />
                    </svg>
                  </span>
                  <span className="text-[13px] font-semibold text-[#121214] leading-tight">
                    Subir video
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalType('speech')}
                  className="group flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-[#F7F7F8] hover:bg-[#FFF0F1] border border-transparent hover:border-[#FFD6D9] transition-colors text-left"
                >
                  <span className="w-8 h-8 rounded-lg bg-white text-[#121214] group-hover:text-[#FF4D5A] shadow-sm flex items-center justify-center">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      <path d="M8 10h8" />
                      <path d="M8 14h4" />
                    </svg>
                  </span>
                  <span className="text-[13px] font-semibold text-[#121214] leading-tight">
                    Abrir Speech
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalType('subtitles')}
                  className="group flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-[#F7F7F8] hover:bg-[#FFF0F1] border border-transparent hover:border-[#FFD6D9] transition-colors text-left"
                >
                  <span className="w-8 h-8 rounded-lg bg-white text-[#121214] group-hover:text-[#FF4D5A] shadow-sm flex items-center justify-center">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <rect width="18" height="14" x="3" y="5" rx="2" ry="2" />
                      <path d="M7 15h4M15 15h2M7 11h2M13 11h4" />
                    </svg>
                  </span>
                  <span className="text-[13px] font-semibold text-[#121214] leading-tight">
                    Generar subtítulos
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalType('document')}
                  className="group flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-[#F7F7F8] hover:bg-[#FFF0F1] border border-transparent hover:border-[#FFD6D9] transition-colors text-left"
                >
                  <span className="w-8 h-8 rounded-lg bg-white text-[#121214] group-hover:text-[#FF4D5A] shadow-sm flex items-center justify-center">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                      <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                      <path d="M9 15h6" />
                      <path d="M12 18v-6" />
                    </svg>
                  </span>
                  <span className="text-[13px] font-semibold text-[#121214] leading-tight">
                    Añadir documento
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalType('profile')}
                  className="group flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-[#F7F7F8] hover:bg-[#FFF0F1] border border-transparent hover:border-[#FFD6D9] transition-colors text-left"
                >
                  <span className="w-8 h-8 rounded-lg bg-white text-[#121214] group-hover:text-[#FF4D5A] shadow-sm flex items-center justify-center">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M8 12h8" />
                      <path d="M12 8v8" />
                    </svg>
                  </span>
                  <span className="text-[13px] font-semibold text-[#121214] leading-tight">
                    Crear perfil
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalType('bot')}
                  className="group flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-[#121214] text-white hover:bg-[#1C1C20] transition-colors text-left"
                >
                  <span className="w-8 h-8 rounded-lg bg-white/15 text-[#FF4D5A] flex items-center justify-center">
                    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M12 8V4H8" />
                      <rect width="16" height="12" x="4" y="8" rx="2" />
                      <path d="M2 14h2" />
                      <path d="M20 14h2" />
                      <path d="M15 13v2" />
                      <path d="M9 13v2" />
                    </svg>
                  </span>
                  <span className="text-[13px] font-semibold leading-tight">
                    Integrar bot Diezd10
                  </span>
                </button>
              </div>
            </section>

            {/* 3. Primary Charts Row */}
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
              <article className="xl:col-span-8 bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm flex flex-col justify-between">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-[16px] font-semibold text-[#121214]">
                        Actividad del contenido
                      </h2>
                      <span className="text-[12px] font-semibold text-[#059669] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full tabular-nums">
                        {activeRangeData.delta}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#8E8E98] mt-1">
                      Evolución de publicaciones, reproducciones, reacciones y consultas
                    </p>
                  </div>
                  <div className="inline-flex items-center bg-[#F7F7F8] p-1 rounded-xl border border-[#EBEBEF]">
                    {(['7d', '30d', '90d'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setChartRange(r)}
                        className={`px-2.5 py-1 rounded-lg text-[12px] transition-colors ${
                          chartRange === r
                            ? 'font-semibold bg-white text-[#121214] shadow-sm'
                            : 'font-medium text-[#52525B] hover:text-[#121214]'
                        }`}
                      >
                        {r === '7d' ? '7 días' : r === '30d' ? '30 días' : '90 días'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 mb-4 text-[12px]">
                  <span className="inline-flex items-center gap-2 font-medium text-[#121214]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#FF4D5A]" />
                    Reproducciones <strong className="tabular-nums">{activeRangeData.views}</strong>
                  </span>
                  <span className="inline-flex items-center gap-2 font-medium text-[#52525B]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#121214]" />
                    Reacciones <strong className="tabular-nums text-[#121214]">{activeRangeData.reactions}</strong>
                  </span>
                  <span className="inline-flex items-center gap-2 font-medium text-[#52525B]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
                    Consultas <strong className="tabular-nums text-[#121214]">{activeRangeData.queries}</strong>
                  </span>
                  <span className="inline-flex items-center gap-2 font-medium text-[#52525B]">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                    Publicaciones <strong className="tabular-nums text-[#121214]">{activeRangeData.posts}</strong>
                  </span>
                </div>

                <div className="w-full overflow-hidden">
                  <svg
                    viewBox="0 0 720 220"
                    className="w-full h-[220px]"
                    role="img"
                    aria-label="Gráfica de líneas de actividad del contenido"
                  >
                    <defs>
                      <linearGradient id="coralAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF4D5A" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#FF4D5A" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    <g stroke="#EBEBEF" strokeWidth="1">
                      <line x1="36" y1="24" x2="704" y2="24" />
                      <line x1="36" y1="68" x2="704" y2="68" />
                      <line x1="36" y1="112" x2="704" y2="112" />
                      <line x1="36" y1="156" x2="704" y2="156" />
                      <line x1="36" y1="192" x2="704" y2="192" />
                    </g>
                    <g fill="#8E8E98" fontSize="11">
                      <text x="4" y="28">15k</text>
                      <text x="4" y="72">10k</text>
                      <text x="4" y="116">5k</text>
                      <text x="4" y="160">1k</text>
                      <text x="12" y="196">0</text>
                    </g>
                    <path d={activeRangeData.area1} fill="url(#coralAreaGrad)" />
                    <path
                      d={activeRangeData.path1}
                      fill="none"
                      stroke="#FF4D5A"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M40 174 C 110 166, 150 150, 210 154 C 275 158, 315 132, 375 136 C 440 140, 485 114, 550 116 C 615 118, 650 96, 700 88"
                      fill="none"
                      stroke="#121214"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M40 180 C 110 176, 150 168, 210 166 C 275 164, 315 152, 375 148 C 440 144, 485 136, 550 132 C 615 128, 650 122, 700 116"
                      fill="none"
                      stroke="#3B82F6"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M40 186 C 110 184, 150 182, 210 180 C 275 178, 315 174, 375 172 C 440 170, 485 166, 550 162 C 615 158, 650 154, 700 150"
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <circle cx="700" cy="32" r="5" fill="#FF4D5A" stroke="#FFFFFF" strokeWidth="2" />
                    <g fill="#8E8E98" fontSize="11">
                      <text x="40" y="212">{activeRangeData.labels[0]}</text>
                      <text x="195" y="212">{activeRangeData.labels[1]}</text>
                      <text x="360" y="212">{activeRangeData.labels[2]}</text>
                      <text x="530" y="212">{activeRangeData.labels[3]}</text>
                      <text x="676" y="212">{activeRangeData.labels[4]}</text>
                    </g>
                  </svg>
                </div>
              </article>

              {/* Consumo de tu plan */}
              <article className="xl:col-span-4 bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#121214]">Consumo de tu plan</h2>
                    <p className="text-[12px] text-[#8E8E98] mt-0.5">Ciclo actual · Business Pro</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('mi-plan')}
                    className="text-[12px] font-semibold text-[#FF4D5A] hover:underline"
                  >
                    Mejorar plan
                  </button>
                </div>

                <div className="flex flex-col gap-3.5">
                  {[
                    { label: 'Videos procesados', value: '18 / 20', pct: 90, color: '#FF4D5A' },
                    { label: 'Minutos', value: '142 / 200 min', pct: 71, color: '#FF4D5A' },
                    { label: 'Guiones', value: `${122 + scripts.length} / 200`, pct: 62, color: '#121214' },
                    { label: 'Voz', value: '38 / 60 min', pct: 63, color: '#121214' },
                    { label: 'Almacenamiento', value: '14.2 / 25 GB', pct: 57, color: '#3B82F6' },
                    { label: 'Consultas de IA', value: '1,420 / 2,000', pct: 71, color: '#10B981' },
                  ].map((item) => (
                    <div key={item.label}>
                      <div className="flex items-center justify-between text-[12.5px] mb-1.5">
                        <span className="font-medium text-[#121214]">{item.label}</span>
                        <span className="font-semibold text-[#121214] tabular-nums">{item.value}</span>
                      </div>
                      <div className="w-full h-2 bg-[#F7F7F8] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            </section>

            {/* 4. Secondary Charts Row */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <article className="lg:col-span-6 bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#121214]">
                      Distribución del contenido
                    </h2>
                    <p className="text-[12px] text-[#8E8E98] mt-0.5">
                      Piezas activas por formato y categoría
                    </p>
                  </div>
                  <span className="text-[12px] font-semibold text-[#52525B] bg-[#F7F7F8] px-2.5 py-1 rounded-lg tabular-nums">
                    120 piezas
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-8">
                  <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
                    <svg viewBox="0 0 180 180" className="w-full h-full -rotate-90" role="img" aria-label="Gráfica de dona de distribución del contenido">
                      <circle cx="90" cy="90" r="68" fill="none" stroke="#F4F4F6" strokeWidth="20" />
                      <circle cx="90" cy="90" r="68" fill="none" stroke="#FF4D5A" strokeWidth="20" strokeDasharray="136.7 427.25" strokeDashoffset="0" />
                      <circle cx="90" cy="90" r="68" fill="none" stroke="#121214" strokeWidth="20" strokeDasharray="59.8 427.25" strokeDashoffset="-136.7" />
                      <circle cx="90" cy="90" r="68" fill="none" stroke="#3B82F6" strokeWidth="20" strokeDasharray="51.3 427.25" strokeDashoffset="-196.5" />
                      <circle cx="90" cy="90" r="68" fill="none" stroke="#F59E0B" strokeWidth="20" strokeDasharray="59.8 427.25" strokeDashoffset="-247.8" />
                      <circle cx="90" cy="90" r="68" fill="none" stroke="#10B981" strokeWidth="20" strokeDasharray="42.7 427.25" strokeDashoffset="-307.6" />
                      <circle cx="90" cy="90" r="68" fill="none" stroke="#8B5CF6" strokeWidth="20" strokeDasharray="42.7 427.25" strokeDashoffset="-350.3" />
                      <circle cx="90" cy="90" r="68" fill="none" stroke="#EC4899" strokeWidth="20" strokeDasharray="34.2 427.25" strokeDashoffset="-393.0" />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-[24px] font-bold text-[#121214] tabular-nums leading-none">
                        120
                      </span>
                      <span className="text-[11px] font-medium text-[#8E8E98] mt-1">Total</span>
                    </div>
                  </div>

                  <div className="flex-1 w-full grid grid-cols-2 gap-x-6 gap-y-2.5 text-[12.5px]">
                    {[
                      { label: 'Videos', pct: '32%', color: '#FF4D5A' },
                      { label: 'Audios', pct: '14%', color: '#121214' },
                      { label: 'Blogs', pct: '12%', color: '#3B82F6' },
                      { label: 'Imágenes', pct: '14%', color: '#F59E0B' },
                      { label: 'Eventos', pct: '10%', color: '#10B981' },
                      { label: 'Rutas', pct: '10%', color: '#8B5CF6' },
                      { label: 'Servicios', pct: '8%', color: '#EC4899' },
                    ].map((cat) => (
                      <div key={cat.label} className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-2 text-[#121214] font-medium">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.label}
                        </span>
                        <span className="font-semibold text-[#121214] tabular-nums">{cat.pct}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>

              <article className="lg:col-span-6 bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm flex flex-col justify-between">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#121214]">
                      Estado del contenido
                    </h2>
                    <p className="text-[12px] text-[#8E8E98] mt-0.5">
                      Flujo editorial y procesamiento actual
                    </p>
                  </div>
                  <span className="text-[12px] font-medium text-[#8E8E98]">Actualizado hoy</span>
                </div>

                <div className="grid grid-cols-5 gap-3 items-end h-[185px] pt-4 pb-2 px-2 border-b border-[#EBEBEF]">
                  {[
                    { count: 18, height: '38%', color: '#E4E4E7', highlight: false },
                    { count: 9, height: '20%', color: '#F59E0B', highlight: false },
                    { count: 48, height: '92%', color: '#FF4D5A', highlight: true },
                    { count: 6, height: '15%', color: '#3B82F6', highlight: false },
                    { count: 4, height: '10%', color: '#121214', highlight: false },
                  ].map((bar, idx) => (
                    <div key={idx} className="flex flex-col items-center gap-2 h-full justify-end">
                      <span
                        className={`text-[12px] font-semibold tabular-nums ${
                          bar.highlight ? 'text-[#FF4D5A]' : 'text-[#121214]'
                        }`}
                      >
                        {bar.count}
                      </span>
                      <div
                        className="w-full max-w-[44px] rounded-t-xl"
                        style={{ height: bar.height, backgroundColor: bar.color }}
                      />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-5 gap-3 pt-2.5 px-2 text-center text-[11.5px] font-medium text-[#52525B]">
                  <span>Borradores</span>
                  <span>En revisión</span>
                  <span className="text-[#121214] font-semibold">Publicados</span>
                  <span>Procesando</span>
                  <span>Retirados</span>
                </div>
              </article>
            </section>

            {/* 5. Bottom Operational Grid */}
            <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Tus perfiles */}
              <article className="xl:col-span-7 bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-[16px] font-semibold text-[#121214]">Tus perfiles</h2>
                    <p className="text-[12px] text-[#8E8E98] mt-0.5">
                      Negocios, rutas, eventos, tours, blogs y servicios gestionados
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalType('profile')}
                    className="text-[12.5px] font-semibold text-[#FF4D5A] hover:underline"
                  >
                    + Añadir perfil
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#EBEBEF] text-[11.5px] font-semibold uppercase tracking-wider text-[#8E8E98]">
                        <th className="py-3 pr-3">Nombre</th>
                        <th className="py-3 px-3">Tipo</th>
                        <th className="py-3 px-3">Estado</th>
                        <th className="py-3 px-3">Última actualización</th>
                        <th className="py-3 pl-3 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBEBEF] text-[13px]">
                      {filteredProfiles.map((p) => (
                        <tr key={p.id} className="hover:bg-[#F7F7F8]/60 transition-colors">
                          <td className="py-3.5 pr-3 font-semibold text-[#121214]">{p.name}</td>
                          <td className="py-3.5 px-3 text-[#52525B]">{p.type}</td>
                          <td className="py-3.5 px-3">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap ${
                                p.status === 'En revisión'
                                  ? 'bg-[#FFFBEB] text-[#D97706]'
                                  : 'bg-[#ECFDF5] text-[#059669]'
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-[#8E8E98] tabular-nums">{p.updatedAt}</td>
                          <td className="py-3.5 pl-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedProfile(`${p.name} · ${p.type}`);
                                setModalType(p.status === 'En revisión' ? 'document' : 'script');
                              }}
                              className="text-[12.5px] font-semibold text-[#FF4D5A] hover:underline"
                            >
                              {p.status === 'En revisión' ? 'Revisar' : 'Gestionar'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>

              {/* Alertas & Actividad reciente */}
              <div className="xl:col-span-5 flex flex-col gap-6">
                <article className="bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-[16px] font-semibold text-[#121214]">Alertas</h2>
                    <span className="text-[11px] font-semibold text-[#FF4D5A] bg-[#FFF0F1] px-2.5 py-0.5 rounded-full">
                      {pendingEvidenceDone ? '3 avisos' : '4 avisos'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FFFBEB]/70 border border-amber-200/60">
                      <div className="flex items-center gap-3">
                        <svg className="w-4 h-4 text-[#D97706] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                        <span className="text-[13px] font-medium text-[#121214]">
                          Tu plan se renueva en 5 días
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveNav('mi-plan')}
                        className="text-[12px] font-semibold text-[#D97706] hover:underline shrink-0"
                      >
                        Ver plan
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FFF0F1]/70 border border-[#FFD6D9]">
                      <div className="flex items-center gap-3">
                        <svg className="w-4 h-4 text-[#FF4D5A] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
                          <rect x="2" y="6" width="14" height="12" rx="2" />
                        </svg>
                        <span className="text-[13px] font-medium text-[#121214]">
                          Te quedan 2 videos por procesar
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setModalType('video')}
                        className="text-[12px] font-semibold text-[#FF4D5A] hover:underline shrink-0"
                      >
                        Subir
                      </button>
                    </div>

                    {!pendingEvidenceDone && (
                      <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F7F7F8] border border-[#EBEBEF]">
                        <div className="flex items-center gap-3">
                          <svg className="w-4 h-4 text-[#52525B] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                            <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                            <path d="m9 15 2 2 4-4" />
                          </svg>
                          <span className="text-[13px] font-medium text-[#121214]">
                            Hay 1 evidencia pendiente
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingEvidenceDone(true);
                            setModalType('document');
                          }}
                          className="text-[12px] font-semibold text-[#121214] hover:underline shrink-0"
                        >
                          Completar
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#ECFDF5]/70 border border-emerald-200/70">
                      <div className="flex items-center gap-3">
                        <svg className="w-4 h-4 text-[#059669] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M12 8V4H8" />
                          <rect width="16" height="12" x="4" y="8" rx="2" />
                          <path d="M2 14h2" />
                          <path d="M20 14h2" />
                          <path d="M15 13v2" />
                          <path d="M9 13v2" />
                        </svg>
                        <span className="text-[13px] font-medium text-[#121214]">
                          Ya puedes integrar el bot Diezd10
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setModalType('bot')}
                        className="text-[12px] font-semibold text-[#059669] hover:underline shrink-0"
                      >
                        Activar
                      </button>
                    </div>
                  </div>
                </article>

                <article className="bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-[16px] font-semibold text-[#121214]">Actividad reciente</h2>
                    <span className="text-[12px] text-[#8E8E98]">Hoy</span>
                  </div>

                  <ul className="space-y-3.5">
                    {activities.map((act, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            act.tone === 'coral'
                              ? 'bg-[#FFF0F1] text-[#FF4D5A]'
                              : act.tone === 'success'
                                ? 'bg-[#ECFDF5] text-[#059669]'
                                : act.tone === 'dark'
                                  ? 'bg-[#121214] text-[#FF4D5A]'
                                  : 'bg-[#F7F7F8] text-[#121214]'
                          }`}
                        >
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                            <circle cx="12" cy="12" r="9" />
                            <path d="m9 12 2 2 4-4" />
                          </svg>
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-medium text-[#121214]">{act.title}</p>
                          <p className="text-[11.5px] text-[#8E8E98]">{act.subtitle}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </article>
              </div>
            </section>
          </div>
        </main>
      </div>

      <BusinessActionModal
        type={modalType}
        profiles={profiles}
        onClose={() => setModalType(null)}
        onCreateScript={handleCreateScript}
        onCreateProfile={handleCreateProfile}
        onLogActivity={handleLogActivity}
      />
    </div>
  );
};
