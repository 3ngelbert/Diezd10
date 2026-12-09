import React, { useMemo, useState } from 'react';
import {
  BusinessOrganization,
  BusinessRoleCapabilities,
  ManagedCommercialProfile,
} from '../../services/businessOrganizationsService';
import { PermissionsResolution } from '../../services/permissionsQuotaService';
import { loadSpeechWorkspace } from '../../services/speechStudioService';
import { loadVideoProjects } from '../../services/videosStudioService';
import { BusinessNavSection } from './businessTypes';

interface BusinessOverviewViewProps {
  organization: BusinessOrganization | null;
  profiles: ManagedCommercialProfile[];
  activeProfile: ManagedCommercialProfile | null;
  permissions: PermissionsResolution;
  roleCapabilities: BusinessRoleCapabilities;
  pendingEvidencesCount: number;
  searchQuery: string;
  onNavigate: (nav: BusinessNavSection) => void;
  onSelectProfile: (profileId: string) => void;
}

const RANGE_METRICS = {
  '7d': {
    views: '3,410',
    reactions: '512',
    queries: '184',
    posts: '12',
    delta: '+18% vs. semana anterior (DEMO)',
    path1: 'M40 170 C 120 156, 180 144, 240 132 C 320 120, 410 98, 520 84 C 600 72, 650 56, 700 48',
    area1: 'M40 170 C 120 156, 180 144, 240 132 C 320 120, 410 98, 520 84 C 600 72, 650 56, 700 48 L 700 192 L 40 192 Z',
    labels: ['Lun', 'Mié', 'Vie', 'Sáb', 'Hoy'],
  },
  '30d': {
    views: '12,420',
    reactions: '1,894',
    queries: '642',
    posts: '48',
    delta: '+32% vs. periodo anterior (DEMO)',
    path1: 'M40 162 C 110 148, 145 118, 210 124 C 275 130, 310 88, 375 94 C 440 100, 485 62, 550 68 C 615 74, 650 38, 700 32',
    area1: 'M40 162 C 110 148, 145 118, 210 124 C 275 130, 310 88, 375 94 C 440 100, 485 62, 550 68 C 615 74, 650 38, 700 32 L 700 192 L 40 192 Z',
    labels: ['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Hoy'],
  },
  '90d': {
    views: '34,890',
    reactions: '5,120',
    queries: '1,840',
    posts: '120',
    delta: '+44% vs. trimestre anterior (DEMO)',
    path1: 'M40 178 C 120 162, 180 142, 240 136 C 320 128, 390 102, 470 86 C 550 70, 630 44, 700 24',
    area1: 'M40 178 C 120 162, 180 142, 240 136 C 320 128, 390 102, 470 86 C 550 70, 630 44, 700 24 L 700 192 L 40 192 Z',
    labels: ['Mes 1', 'Mes 2', 'Mes 3', 'Sem 11', 'Hoy'],
  },
};

export const BusinessOverviewView: React.FC<BusinessOverviewViewProps> = ({
  organization,
  profiles,
  activeProfile,
  permissions,
  roleCapabilities,
  pendingEvidencesCount,
  searchQuery,
  onNavigate,
  onSelectProfile,
}) => {
  const [chartRange, setChartRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [profileScopeFilter, setProfileScopeFilter] = useState<string>('all');

  const localProjects = useMemo(
    () => loadVideoProjects(permissions.context.spaceId).filter((p) => !p.archived),
    [permissions.context.spaceId]
  );
  const localSpeech = useMemo(
    () => loadSpeechWorkspace(permissions.context.spaceId, permissions.context.spaceLabel),
    [permissions.context.spaceId, permissions.context.spaceLabel]
  );

  const visibleProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles
      .filter((p) => !p.archived)
      .filter((p) => (profileScopeFilter === 'all' ? true : p.id === profileScopeFilter))
      .filter((p) =>
        !q ? true : p.name.toLowerCase().includes(q) || p.type.toLowerCase().includes(q)
      );
  }, [profiles, profileScopeFilter, searchQuery]);

  const activeRangeData = RANGE_METRICS[chartRange];
  const { limits, consumption, remaining } = permissions;
  const videoQuotaPct =
    limits.maxOriginalVideosPerMonth > 0
      ? Math.min(100, Math.round((consumption.originalVideosCount / limits.maxOriginalVideosPerMonth) * 100))
      : 0;
  const minutesUsed = Math.round(consumption.originalSecondsUsed / 60);
  const minutesLimit = Math.round(limits.maxTotalOriginalSecondsPerMonth / 60);

  return (
    <div className="flex flex-col gap-6">
      {/* Banner protagonista + Filtros */}
      <section className="bg-white rounded-2xl border border-[#EBEBEF] p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-[#F4F4F5] text-[#52525B] font-mono text-[10.5px] font-semibold">
              Org: {organization?.name || permissions.context.spaceLabel}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#065F46] font-mono text-[10.5px] font-semibold">
              Datos locales + DEMO separados
            </span>
          </div>
          <h2 className="text-[19px] font-bold text-[#121214]">
            Resumen operativo de {activeProfile ? activeProfile.name : 'tu espacio'}
          </h2>
          <p className="text-[13px] text-[#52525B]">
            Administra videos, guiones, asistentes compartidos y evidencias desde un solo espacio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filtrar resumen por perfil comercial"
            value={profileScopeFilter}
            onChange={(e) => setProfileScopeFilter(e.target.value)}
            className="bg-[#F7F7F8] border border-[#E4E4E7] rounded-xl px-3 py-2 text-[12.5px] font-medium text-[#121214]"
          >
            <option value="all">Todos los perfiles ({profiles.filter((p) => !p.archived).length})</option>
            {profiles
              .filter((p) => !p.archived)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>

          {roleCapabilities.canCreateOrUploadMedia && (
            <button
              type="button"
              onClick={() => onNavigate('videos')}
              className="px-4 py-2.5 rounded-xl bg-[#FF4D5A] hover:bg-[#E83E4B] text-white text-[13.5px] font-bold shadow-md inline-flex items-center gap-2 transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                video_call
              </span>
              <span>Subir un video</span>
            </button>
          )}
        </div>
      </section>

      {/* 1. KPI Summary Cards Row */}
      <section aria-label="Resumen de métricas clave" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#52525B]">Proyectos de video</span>
            <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] font-mono text-[10px]">
              Local
            </span>
          </div>
          <div>
            <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
              {localProjects.length}
            </p>
            <p className="text-[12px] text-[#52525B] mt-2">
              {localProjects.filter((p) => p.status !== 'Borrador').length} preparados / en cola
            </p>
          </div>
        </article>

        <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#52525B]">Guiones Speech</span>
            <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] font-mono text-[10px]">
              Local
            </span>
          </div>
          <div>
            <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
              {localSpeech.scripts.length}
            </p>
            <p className="text-[12px] text-[#52525B] mt-2">
              {remaining.scripts}/{limits.maxScriptsPerMonth} restantes este mes
            </p>
          </div>
        </article>

        <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#52525B]">Piezas procesadas</span>
            <span className="px-1.5 py-0.5 rounded bg-[#F4F4F5] text-[#52525B] font-mono text-[10px]">
              Cuota
            </span>
          </div>
          <div>
            <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
              {consumption.processedPiecesCount}
            </p>
            <p className="text-[12px] text-[#52525B] mt-2">
              de {limits.maxProcessedPiecesPerMonth} mensuales en {permissions.planLabel}
            </p>
          </div>
        </article>

        <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#52525B]">Consumo originales</span>
            <span className="px-1.5 py-0.5 rounded bg-[#FFF0F1] text-[#BE1F23] font-mono text-[10px]">
              {videoQuotaPct}%
            </span>
          </div>
          <div>
            <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
              {consumption.originalVideosCount}/{limits.maxOriginalVideosPerMonth}
            </p>
            <p className="text-[12px] text-[#52525B] mt-2">
              {minutesUsed} / {minutesLimit} min totales usados
            </p>
          </div>
        </article>

        <article className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#52525B]">Perfiles activos</span>
            <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#059669] font-mono text-[10px]">
              Catálogo
            </span>
          </div>
          <div>
            <p className="text-[28px] font-bold tracking-tight text-[#121214] tabular-nums leading-none">
              {profiles.filter((p) => !p.archived).length}
            </p>
            <p className="text-[12px] text-[#52525B] mt-2">Negocios, rutas y eventos</p>
          </div>
        </article>
      </section>

      {/* 2. Acciones rápidas -> enrutan a módulos reales */}
      <section aria-labelledby="quick-actions-heading" className="bg-white rounded-2xl p-5 border border-[#EBEBEF] shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 id="quick-actions-heading" className="text-[15px] font-semibold text-[#121214]">
              Acciones rápidas
            </h2>
            <p className="text-[12px] text-[#8E8E98]">
              Abre directamente el módulo especializado según tus permisos activos
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          <button
            type="button"
            disabled={!roleCapabilities.canCreateOrUploadMedia}
            onClick={() => onNavigate('videos')}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl bg-[#FF4D5A] text-white shadow-md hover:bg-[#E83E4B] disabled:opacity-50 text-left"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              upload_file
            </span>
            <span className="text-[13px] font-semibold">Subir video</span>
          </button>

          <button
            type="button"
            disabled={!roleCapabilities.canCreateOrUploadMedia}
            onClick={() => onNavigate('speech')}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl bg-[#F7F7F8] hover:bg-[#FFF0F1] border border-transparent hover:border-[#FFD6D9] disabled:opacity-50 text-left"
          >
            <span className="material-symbols-outlined text-[20px] text-[#121214]" aria-hidden="true">
              record_voice_over
            </span>
            <span className="text-[13px] font-semibold text-[#121214]">Abrir Speech</span>
          </button>

          <button
            type="button"
            disabled={!roleCapabilities.canCreateOrEditProfiles}
            onClick={() => onNavigate('mis-perfiles')}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl bg-[#F7F7F8] hover:bg-[#FFF0F1] border border-transparent hover:border-[#FFD6D9] disabled:opacity-50 text-left"
          >
            <span className="material-symbols-outlined text-[20px] text-[#121214]" aria-hidden="true">
              storefront
            </span>
            <span className="text-[13px] font-semibold text-[#121214]">Gestionar perfiles</span>
          </button>

          <button
            type="button"
            disabled={!roleCapabilities.canManageEvidences}
            onClick={() => onNavigate('evidencias')}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl bg-[#F7F7F8] hover:bg-[#FFF0F1] border border-transparent hover:border-[#FFD6D9] disabled:opacity-50 text-left"
          >
            <span className="material-symbols-outlined text-[20px] text-[#121214]" aria-hidden="true">
              fact_check
            </span>
            <span className="text-[13px] font-semibold text-[#121214]">Aportar evidencia</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('asistente')}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl bg-[#121214] text-white hover:bg-[#242429] text-left"
          >
            <span className="material-symbols-outlined text-[20px] text-[#FF4D5A]" aria-hidden="true">
              smart_toy
            </span>
            <span className="text-[13px] font-semibold">Asistente D10</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('resultados')}
            className="flex flex-col items-start gap-2 p-3.5 rounded-xl bg-[#F7F7F8] hover:bg-[#FFF0F1] border border-transparent hover:border-[#FFD6D9] text-left"
          >
            <span className="material-symbols-outlined text-[20px] text-[#121214]" aria-hidden="true">
              monitoring
            </span>
            <span className="text-[13px] font-semibold text-[#121214]">Ver Resultados</span>
          </button>
        </div>
      </section>

      {/* 3. Charts & Consumo */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <article className="xl:col-span-8 bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-[16px] font-semibold text-[#121214]">Actividad referencial (DEMO)</h2>
                <span className="text-[11.5px] font-semibold text-[#059669] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full tabular-nums">
                  {activeRangeData.delta}
                </span>
              </div>
              <p className="text-[12px] text-[#8E8E98] mt-1">
                Serie de demostración; las métricas reales por canal requieren conectar backend.
              </p>
            </div>
            <div className="inline-flex items-center bg-[#F7F7F8] p-1 rounded-xl border border-[#EBEBEF]">
              {(['7d', '30d', '90d'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setChartRange(r)}
                  className={`px-2.5 py-1 rounded-lg text-[12px] transition-colors ${
                    chartRange === r ? 'font-semibold bg-white text-[#121214] shadow-sm' : 'font-medium text-[#52525B]'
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
              Reproducciones demo <strong className="tabular-nums">{activeRangeData.views}</strong>
            </span>
            <span className="inline-flex items-center gap-2 font-medium text-[#52525B]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#121214]" />
              Reacciones demo <strong className="tabular-nums text-[#121214]">{activeRangeData.reactions}</strong>
            </span>
            <span className="inline-flex items-center gap-2 font-medium text-[#52525B]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
              Consultas demo <strong className="tabular-nums text-[#121214]">{activeRangeData.queries}</strong>
            </span>
          </div>

          <div className="w-full overflow-hidden">
            <svg viewBox="0 0 720 220" className="w-full h-[210px]" role="img" aria-label="Gráfica demostrativa de actividad">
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
              <path d={activeRangeData.area1} fill="url(#coralAreaGrad)" />
              <path d={activeRangeData.path1} fill="none" stroke="#FF4D5A" strokeWidth="2.5" strokeLinecap="round" />
              <path
                d="M40 174 C 110 166, 150 150, 210 154 C 275 158, 315 132, 375 136 C 440 140, 485 114, 550 116 C 615 118, 650 96, 700 88"
                fill="none"
                stroke="#121214"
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

        {/* Consumo real local del plan */}
        <article className="xl:col-span-4 bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#121214]">Consumo del plan</h2>
              <p className="text-[12px] text-[#8E8E98] mt-0.5">
                Ciclo {consumption.month} · {permissions.planLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('mi-plan')}
              className="text-[12px] font-semibold text-[#FF4D5A] hover:underline"
            >
              Ver plan
            </button>
          </div>

          <div className="flex flex-col gap-3.5">
            {[
              {
                label: 'Originales del mes',
                value: `${consumption.originalVideosCount} / ${limits.maxOriginalVideosPerMonth}`,
                pct: limits.maxOriginalVideosPerMonth
                  ? Math.min(100, Math.round((consumption.originalVideosCount / limits.maxOriginalVideosPerMonth) * 100))
                  : 0,
                color: '#FF4D5A',
              },
              {
                label: 'Minutos originales',
                value: `${minutesUsed} / ${minutesLimit} min`,
                pct: minutesLimit ? Math.min(100, Math.round((minutesUsed / minutesLimit) * 100)) : 0,
                color: '#FF4D5A',
              },
              {
                label: 'Piezas procesadas',
                value: `${consumption.processedPiecesCount} / ${limits.maxProcessedPiecesPerMonth}`,
                pct: limits.maxProcessedPiecesPerMonth
                  ? Math.min(100, Math.round((consumption.processedPiecesCount / limits.maxProcessedPiecesPerMonth) * 100))
                  : 0,
                color: '#121214',
              },
              {
                label: 'Guiones Speech',
                value: `${consumption.scriptsCount} / ${limits.maxScriptsPerMonth}`,
                pct: limits.maxScriptsPerMonth
                  ? Math.min(100, Math.round((consumption.scriptsCount / limits.maxScriptsPerMonth) * 100))
                  : 0,
                color: '#121214',
              },
              {
                label: 'Voz en off (tope 30%)',
                value: `${consumption.voiceoverOriginalsUsed} / ${limits.maxVoiceoverOriginalsPerMonth}`,
                pct: limits.maxVoiceoverOriginalsPerMonth
                  ? Math.min(100, Math.round((consumption.voiceoverOriginalsUsed / limits.maxVoiceoverOriginalsPerMonth) * 100))
                  : 0,
                color: '#3B82F6',
              },
              {
                label: 'Consultas internas IA',
                value:
                  limits.maxInternalQueriesPerMonth > 0
                    ? `${consumption.internalQueriesUsed} / ${limits.maxInternalQueriesPerMonth}`
                    : 'No incluido',
                pct:
                  limits.maxInternalQueriesPerMonth > 0
                    ? Math.min(100, Math.round((consumption.internalQueriesUsed / limits.maxInternalQueriesPerMonth) * 100))
                    : 0,
                color: '#10B981',
              },
            ].map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-[12.5px] mb-1">
                  <span className="font-medium text-[#121214]">{item.label}</span>
                  <span className="font-semibold text-[#121214] tabular-nums">{item.value}</span>
                </div>
                <div className="w-full h-2 bg-[#F7F7F8] rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${item.pct}%`, backgroundColor: item.color }} />
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>

      {/* 4. Perfiles comerciales + Alertas operativas */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <article className="xl:col-span-7 bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[#121214]">Perfiles comerciales</h2>
              <p className="text-[12px] text-[#8E8E98] mt-0.5">
                Selecciona uno para trabajar en Videos, Speech, Evidencias o vista previa pública
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('mis-perfiles')}
              className="text-[12.5px] font-semibold text-[#FF4D5A] hover:underline"
            >
              Ver todos
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EBEBEF] text-[11px] font-semibold uppercase tracking-wider text-[#8E8E98]">
                  <th className="py-2.5 pr-3">Nombre</th>
                  <th className="py-2.5 px-3">Tipo</th>
                  <th className="py-2.5 px-3">Verificación</th>
                  <th className="py-2.5 pl-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBEBEF] text-[13px]">
                {visibleProfiles.map((prof) => (
                  <tr key={prof.id} className="hover:bg-[#F7F7F8]/60">
                    <td className="py-3 pr-3 font-semibold text-[#121214]">{prof.name}</td>
                    <td className="py-3 px-3 text-[#52525B]">{prof.type}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          prof.verificationStatus === 'Verificado'
                            ? 'bg-[#ECFDF5] text-[#059669]'
                            : prof.verificationStatus === 'En revisión'
                            ? 'bg-[#FFFBEB] text-[#D97706]'
                            : 'bg-[#F4F4F5] text-[#52525B]'
                        }`}
                      >
                        {prof.verificationStatus}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProfile(prof.id);
                          onNavigate('mis-perfiles');
                        }}
                        className="text-[12.5px] font-semibold text-[#FF4D5A] hover:underline"
                      >
                        Abrir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="xl:col-span-5 bg-white rounded-2xl p-6 border border-[#EBEBEF] shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-[#121214]">Avisos operativos</h2>
            <span className="text-[11px] font-semibold text-[#52525B] bg-[#F7F7F8] px-2.5 py-0.5 rounded-full">
              Local / Pendiente
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FFF0F1]/70 border border-[#FFD6D9]">
            <span className="text-[12.5px] font-medium text-[#121214]">
              Te quedan {remaining.originalVideos} videos originales disponibles este mes
            </span>
            <button
              type="button"
              onClick={() => onNavigate('videos')}
              className="text-[12px] font-semibold text-[#FF4D5A] hover:underline shrink-0"
            >
              Ir a Videos
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F7F7F8] border border-[#EBEBEF]">
            <span className="text-[12.5px] font-medium text-[#121214]">
              {pendingEvidencesCount > 0
                ? `${pendingEvidencesCount} evidencia(s) comercial(es) en revisión o local`
                : 'Todas las evidencias locales han sido enviadas a revisión'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('evidencias')}
              className="text-[12px] font-semibold text-[#121214] hover:underline shrink-0"
            >
              Evidencias
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#ECFDF5]/70 border border-emerald-200">
            <span className="text-[12.5px] font-medium text-[#121214]">
              Los cambios locales a perfiles comerciales se reflejan en tu vista previa pública
            </span>
            <button
              type="button"
              onClick={() => onNavigate('mis-perfiles')}
              className="text-[12px] font-semibold text-[#065F46] hover:underline shrink-0"
            >
              Previsualizar
            </button>
          </div>
        </article>
      </section>
    </div>
  );
};
