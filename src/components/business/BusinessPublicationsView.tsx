import React, { useEffect, useMemo, useState } from 'react';
import {
  BusinessOrganization,
  BusinessRoleCapabilities,
  ManagedCommercialProfile,
} from '../../services/businessOrganizationsService';
import {
  buildManualPublishPackage,
  BusinessPublicationRecord,
  getConnectionStatusMeta,
  getPlatformPublishStatusMeta,
  loadOrganizationPublications,
  loadOrganizationSocialConnections,
  PlatformPublishResult,
  saveOrganizationPublications,
  saveOrganizationSocialConnections,
  SOCIAL_PLATFORM_ORDER,
  SOCIAL_PLATFORM_SPECS,
  SocialAccountConnection,
  SocialPlatformId,
} from '../../services/businessPublicationsService';
import { PermissionsResolution } from '../../services/permissionsQuotaService';
import { loadVideoProjects, VideoProject } from '../../services/videosStudioService';

interface BusinessPublicationsViewProps {
  organization: BusinessOrganization | null;
  profiles: ManagedCommercialProfile[];
  activeProfile: ManagedCommercialProfile | null;
  permissions: PermissionsResolution;
  roleCapabilities: BusinessRoleCapabilities;
  onNavigateToVideos: () => void;
  onNotify: (msg: string) => void;
}

export const BusinessPublicationsView: React.FC<BusinessPublicationsViewProps> = ({
  organization,
  profiles,
  activeProfile,
  permissions,
  roleCapabilities,
  onNavigateToVideos,
  onNotify,
}) => {
  const organizationId = organization?.id || permissions.context.organizationId || 'org-gto-demo';
  const organizationName = organization?.name || permissions.context.spaceLabel || 'Organización D10';

  const activeProfiles = useMemo(() => profiles.filter((p) => !p.archived), [profiles]);

  const videos = useMemo<VideoProject[]>(
    () => loadVideoProjects(permissions.context.spaceId).filter((v) => !v.archived),
    [permissions.context.spaceId]
  );

  const [connections, setConnections] = useState<SocialAccountConnection[]>(() =>
    loadOrganizationSocialConnections({
      organizationId,
      organizationName,
      hasActiveProfile: activeProfiles.length > 0,
    })
  );

  const [publications, setPublications] = useState<BusinessPublicationRecord[]>(() =>
    loadOrganizationPublications(organizationId)
  );

  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    activeProfile?.id || activeProfiles[0]?.id || ''
  );
  const [selectedVideoId, setSelectedVideoId] = useState<string>(videos[0]?.id || 'custom');
  const [customVideoTitle, setCustomVideoTitle] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatformId[]>(['diezd10']);
  const [scheduleMode, setScheduleMode] = useState<'immediate' | 'scheduled'>('immediate');
  const [scheduledAt, setScheduledAt] = useState<string>('');
  const [oauthNoticePlatform, setOauthNoticePlatform] = useState<SocialPlatformId | null>(null);
  const [expandedManualId, setExpandedManualId] = useState<string | null>(null);

  useEffect(() => {
    setConnections(
      loadOrganizationSocialConnections({
        organizationId,
        organizationName,
        hasActiveProfile: activeProfiles.length > 0,
      })
    );
    setPublications(loadOrganizationPublications(organizationId));
    setOauthNoticePlatform(null);
  }, [organizationId, organizationName, activeProfiles.length]);

  useEffect(() => {
    if (activeProfile?.id && activeProfiles.some((p) => p.id === activeProfile.id)) {
      setSelectedProfileId(activeProfile.id);
    } else if (activeProfiles[0]?.id) {
      setSelectedProfileId(activeProfiles[0].id);
    }
  }, [activeProfile?.id, activeProfiles]);

  useEffect(() => {
    if (videos.length > 0 && (selectedVideoId === 'custom' || !videos.some((v) => v.id === selectedVideoId))) {
      const first = videos[0];
      setSelectedVideoId(first.id);
      if (!title.trim()) setTitle(first.title || '');
      if (!description.trim()) setDescription(first.description || '');
    } else if (videos.length === 0) {
      setSelectedVideoId('custom');
    }
  }, [videos]);

  const handleSelectVideo = (videoId: string) => {
    setSelectedVideoId(videoId);
    const chosen = videos.find((v) => v.id === videoId);
    if (chosen) {
      setTitle(chosen.title);
      if (chosen.description) setDescription(chosen.description);
    }
  };

  const togglePlatform = (platform: SocialPlatformId) => {
    setSelectedPlatforms((prev) =>
      prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]
    );
  };

  const handleOAuthAttempt = (platform: SocialPlatformId) => {
    if (!roleCapabilities.canPublishMedia) {
      onNotify('El rol Lector no puede administrar conexiones sociales.');
      return;
    }
    if (platform === 'diezd10') {
      onNotify('Tu perfil comercial de Diezd10 ya utiliza la sesión autenticada de esta organización.');
      return;
    }
    setOauthNoticePlatform(platform);
    const next = connections.map((c) =>
      c.platform === platform
        ? {
            ...c,
            status: 'unavailable' as const,
            updatedAt: new Date().toISOString(),
          }
        : c
    );
    setConnections(next);
    saveOrganizationSocialConnections(organizationId, next);
    onNotify(
      `Conexión OAuth para ${SOCIAL_PLATFORM_SPECS[platform].label} pendiente de endpoint en Gateway. Usa publicación manual.`
    );
  };

  const handleCreatePublication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleCapabilities.canPublishMedia) {
      onNotify('Solo Propietario o Publicador pueden preparar publicaciones.');
      return;
    }
    const chosenProfile = activeProfiles.find((p) => p.id === selectedProfileId) || activeProfile;
    if (!chosenProfile) {
      onNotify('Selecciona un perfil comercial activo de tu organización.');
      return;
    }
    const chosenVideo = videos.find((v) => v.id === selectedVideoId);
    const resolvedVideoTitle = chosenVideo?.title || customVideoTitle.trim();
    if (!resolvedVideoTitle) {
      onNotify('Elige un video del estudio o indica el título del video a publicar.');
      return;
    }
    if (!title.trim()) {
      onNotify('Agrega un título para la publicación.');
      return;
    }
    if (selectedPlatforms.length === 0) {
      onNotify('Selecciona al menos una plataforma destino.');
      return;
    }
    if (scheduleMode === 'scheduled' && !scheduledAt) {
      onNotify('Indica la fecha y hora para programar la publicación.');
      return;
    }

    const now = new Date().toISOString();
    const platformResults: Partial<Record<SocialPlatformId, PlatformPublishResult>> = {};
    selectedPlatforms.forEach((platform) => {
      if (platform === 'diezd10') {
        platformResults[platform] = {
          status: 'pending_backend',
          detail:
            'Borrador listo en la organización; el envío automático al feed público espera endpoint de publicación en el Gateway.',
          updatedAt: now,
        };
      } else {
        platformResults[platform] = {
          status: 'ready_manual',
          detail: `OAuth de ${SOCIAL_PLATFORM_SPECS[platform].label} aún no disponible en backend. Usa el paquete de publicación manual.`,
          updatedAt: now,
        };
      }
    });

    const newRecord: BusinessPublicationRecord = {
      id: `pub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      organizationId,
      spaceId: permissions.context.spaceId,
      profileId: chosenProfile.id,
      profileName: chosenProfile.name,
      videoId: chosenVideo?.id || 'manual-video',
      videoTitle: resolvedVideoTitle,
      title: title.trim(),
      description: description.trim(),
      platforms: [...selectedPlatforms],
      scheduleMode,
      scheduledAt: scheduleMode === 'scheduled' ? scheduledAt : undefined,
      platformResults,
      createdAt: now,
      updatedAt: now,
    };

    const updated = [newRecord, ...publications];
    setPublications(updated);
    saveOrganizationPublications(organizationId, updated);
    setExpandedManualId(newRecord.id);
    onNotify('Publicación preparada y guardada para esta organización.');
  };

  const handleCopyManualPackage = async (record: BusinessPublicationRecord) => {
    const text = buildManualPublishPackage(record);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Texto y guía manual copiados al portapapeles.');
    } catch {
      setExpandedManualId(record.id);
      onNotify('Abre el panel manual para copiar el texto.');
    }
  };

  const handleMarkPlatformManualDone = (recordId: string, platform: SocialPlatformId) => {
    if (!roleCapabilities.canPublishMedia) return;
    const now = new Date().toISOString();
    const updated = publications.map((rec) => {
      if (rec.id !== recordId) return rec;
      return {
        ...rec,
        updatedAt: now,
        platformResults: {
          ...rec.platformResults,
          [platform]: {
            status: 'manual_done' as const,
            detail: `Marcada como publicada manualmente en ${SOCIAL_PLATFORM_SPECS[platform].label}.`,
            updatedAt: now,
          },
        },
      };
    });
    setPublications(updated);
    saveOrganizationPublications(organizationId, updated);
    onNotify(`Estado actualizado para ${SOCIAL_PLATFORM_SPECS[platform].label}.`);
  };

  const handleDeletePublication = (recordId: string) => {
    if (!roleCapabilities.canPublishMedia) return;
    const updated = publications.filter((r) => r.id !== recordId);
    setPublications(updated);
    saveOrganizationPublications(organizationId, updated);
    onNotify('Borrador de publicación eliminado.');
  };

  const canEdit = roleCapabilities.canPublishMedia;

  return (
    <div className="space-y-6">
      {/* Encabezado multi-tenant */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[18px] font-bold text-[#121214]">
              Publicaciones y redes sociales
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#121214] text-white">
              {organizationName}
            </span>
          </div>
          <p className="text-[13px] text-[#71717A] mt-1">
            Prepara copias, horarios y publicación manual aislados por organización. Nunca solicitamos contraseñas ni guardamos tokens OAuth en el navegador.
          </p>
        </div>
        {!canEdit && (
          <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[12px] font-medium shrink-0">
            Modo solo lectura (rol Lector)
          </div>
        )}
      </div>

      {/* Conexión de cuentas sociales */}
      <section className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="text-[15px] font-bold text-[#121214]">
              Conexión de cuentas sociales
            </h3>
            <p className="text-[12.5px] text-[#71717A]">
              Estado de integración OAuth oficial para {organizationName}.
            </p>
          </div>
          <span className="text-[11.5px] font-medium text-[#52525B] bg-[#F4F4F5] px-3 py-1 rounded-lg">
            OAuth externo gestionado en servidor
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {connections.map((conn) => {
            const spec = SOCIAL_PLATFORM_SPECS[conn.platform];
            const statusMeta = getConnectionStatusMeta(conn.status);
            return (
              <div
                key={conn.platform}
                className="rounded-xl border border-[#E4E4E7] p-4 flex flex-col justify-between gap-3 bg-[#FAFAFA]"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-lg bg-[#121214] text-white text-[11px] font-bold flex items-center justify-center">
                        {spec.shortLabel}
                      </span>
                      <span className="text-[14px] font-bold text-[#121214]">{conn.label}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                  {conn.accountHandle && (
                    <p className="text-[12px] font-semibold text-[#18181B]">
                      Cuenta: {conn.accountHandle}
                    </p>
                  )}
                  <p className="text-[12px] text-[#52525B] leading-relaxed">{conn.note}</p>
                </div>

                {conn.requiresOAuthBackend ? (
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => handleOAuthAttempt(conn.platform)}
                    className="w-full py-2 px-3 rounded-xl border border-[#D4D4D8] bg-white hover:bg-[#F4F4F5] disabled:opacity-50 text-[12px] font-semibold text-[#121214] transition-colors"
                  >
                    Conectar por OAuth (pendiente)
                  </button>
                ) : (
                  <div className="text-[11.5px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                    Sesión organizacional activa
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {oauthNoticePlatform && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-[12.5px] text-amber-900 flex items-start justify-between gap-3">
            <div>
              <strong>{SOCIAL_PLATFORM_SPECS[oauthNoticePlatform].label}:</strong>{' '}
              {SOCIAL_PLATFORM_SPECS[oauthNoticePlatform].oauthRequirement} Mientras se habilita el flujo OAuth en el servidor, puedes preparar tu publicación abajo y usar el respaldo manual.
            </div>
            <button
              type="button"
              onClick={() => setOauthNoticePlatform(null)}
              className="text-[12px] font-semibold underline shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}
      </section>

      {/* Formulario de preparación de publicación */}
      <section className="bg-white rounded-2xl border border-[#E4E4E7] p-5">
        <h3 className="text-[15px] font-bold text-[#121214] mb-1">
          Preparar publicación
        </h3>
        <p className="text-[12.5px] text-[#71717A] mb-4">
          Selecciona un video del espacio activo, escribe el título y copy, y elige plataformas y horario.
        </p>

        <form onSubmit={handleCreatePublication} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-semibold text-[#18181B] mb-1.5">
                Perfil comercial asociado
              </label>
              <select
                value={selectedProfileId}
                onChange={(e) => setSelectedProfileId(e.target.value)}
                disabled={!canEdit || activeProfiles.length === 0}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D8] bg-white text-[13px] text-[#121214] focus:outline-none focus:ring-2 focus:ring-[#121214]"
              >
                {activeProfiles.length === 0 ? (
                  <option value="">Sin perfiles activos en esta organización</option>
                ) : (
                  activeProfiles.map((prof) => (
                    <option key={prof.id} value={prof.id}>
                      {prof.name} ({prof.city})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[12px] font-semibold text-[#18181B]">
                  Video del estudio
                </label>
                <button
                  type="button"
                  onClick={onNavigateToVideos}
                  className="text-[11.5px] font-semibold text-[#FF4D5A] hover:underline"
                >
                  Ir a Videos
                </button>
              </div>
              <select
                value={selectedVideoId}
                onChange={(e) => handleSelectVideo(e.target.value)}
                disabled={!canEdit}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D8] bg-white text-[13px] text-[#121214] focus:outline-none focus:ring-2 focus:ring-[#121214]"
              >
                {videos.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} ({v.outputAspect} · {v.status})
                  </option>
                ))}
                <option value="custom">Otro video / archivo externo local</option>
              </select>
            </div>
          </div>

          {selectedVideoId === 'custom' && (
            <div>
              <label className="block text-[12px] font-semibold text-[#18181B] mb-1.5">
                Nombre o referencia del video externo
              </label>
              <input
                type="text"
                value={customVideoTitle}
                onChange={(e) => setCustomVideoTitle(e.target.value)}
                disabled={!canEdit}
                placeholder="Ej. Recorrido rampa acceso principal.mp4"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D8] text-[13px] text-[#121214] focus:outline-none focus:ring-2 focus:ring-[#121214]"
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12px] font-semibold text-[#18181B]">
                Título de la publicación
              </label>
              <span className="text-[11px] text-[#71717A] tabular-nums">
                {title.length}/100
              </span>
            </div>
            <input
              type="text"
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={!canEdit}
              placeholder="Ej. Acceso sin escalones y café artesanal en el Centro"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D8] text-[13px] text-[#121214] focus:outline-none focus:ring-2 focus:ring-[#121214]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12px] font-semibold text-[#18181B]">
                Descripción / copy
              </label>
              <span className="text-[11px] text-[#71717A] tabular-nums">
                {description.length}/2200
              </span>
            </div>
            <textarea
              rows={4}
              maxLength={2200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!canEdit}
              placeholder="Describe la experiencia real, accesos confirmados, horarios y ubicación para tus redes..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D8] text-[13px] text-[#121214] focus:outline-none focus:ring-2 focus:ring-[#121214]"
            />
          </div>

          {/* Plataformas */}
          <div>
            <span className="block text-[12px] font-semibold text-[#18181B] mb-2">
              Plataformas destino
            </span>
            <div className="flex flex-wrap gap-2">
              {SOCIAL_PLATFORM_ORDER.map((platform) => {
                const active = selectedPlatforms.includes(platform);
                const spec = SOCIAL_PLATFORM_SPECS[platform];
                return (
                  <button
                    key={platform}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => togglePlatform(platform)}
                    aria-pressed={active}
                    className={`px-3.5 py-2 rounded-xl border text-[12.5px] font-semibold transition-colors ${
                      active
                        ? 'bg-[#121214] text-white border-[#121214]'
                        : 'bg-white text-[#3F3F46] border-[#D4D4D8] hover:bg-[#F4F4F5]'
                    }`}
                  >
                    {spec.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Horario */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <span className="block text-[12px] font-semibold text-[#18181B] mb-2">
                Momento de publicación
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setScheduleMode('immediate')}
                  className={`py-2 px-3 rounded-xl border text-[12.5px] font-semibold ${
                    scheduleMode === 'immediate'
                      ? 'bg-[#121214] text-white border-[#121214]'
                      : 'bg-white text-[#3F3F46] border-[#D4D4D8]'
                  }`}
                >
                  Publicar ahora
                </button>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setScheduleMode('scheduled')}
                  className={`py-2 px-3 rounded-xl border text-[12.5px] font-semibold ${
                    scheduleMode === 'scheduled'
                      ? 'bg-[#121214] text-white border-[#121214]'
                      : 'bg-white text-[#3F3F46] border-[#D4D4D8]'
                  }`}
                >
                  Programar fecha y hora
                </button>
              </div>
            </div>

            {scheduleMode === 'scheduled' && (
              <div>
                <label className="block text-[12px] font-semibold text-[#18181B] mb-1.5">
                  Fecha y hora objetivo
                </label>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  disabled={!canEdit}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D4D4D8] text-[13px] text-[#121214]"
                />
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[12px] text-[#71717A]">
              Genera el registro por organización y habilita el paquete listo para copia y publicación manual.
            </p>
            <button
              type="submit"
              disabled={!canEdit}
              className="px-5 py-2.5 rounded-xl bg-[#FF4D5A] hover:bg-[#e83d4a] disabled:opacity-50 text-white text-[13px] font-semibold transition-colors"
            >
              Preparar publicación
            </button>
          </div>
        </form>
      </section>

      {/* Historial y respaldo manual */}
      <section className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-[#121214]">
              Publicaciones preparadas ({publications.length})
            </h3>
            <p className="text-[12.5px] text-[#71717A]">
              Estado individual por plataforma y guía de respaldo manual para {organizationName}.
            </p>
          </div>
        </div>

        {publications.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D4D4D8] p-6 text-center text-[13px] text-[#71717A]">
            Aún no hay publicaciones preparadas en esta organización. Crea la primera arriba.
          </div>
        ) : (
          <div className="space-y-3">
            {publications.map((rec) => {
              const isExpanded = expandedManualId === rec.id;
              return (
                <div
                  key={rec.id}
                  className="rounded-xl border border-[#E4E4E7] p-4 space-y-3 bg-[#FAFAFA]"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-[14px] font-bold text-[#121214]">{rec.title}</h4>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-[#E4E4E7] text-[#3F3F46]">
                          {rec.scheduleMode === 'scheduled' && rec.scheduledAt
                            ? `Programada: ${new Date(rec.scheduledAt).toLocaleString('es-MX')}`
                            : 'Inmediata'}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#71717A] mt-0.5">
                        Perfil: {rec.profileName} · Video: {rec.videoTitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleCopyManualPackage(rec)}
                        className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold hover:bg-[#27272A]"
                      >
                        Copiar texto manual
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedManualId(isExpanded ? null : rec.id)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#D4D4D8] text-[#121214] text-[12px] font-semibold hover:bg-[#F4F4F5]"
                      >
                        {isExpanded ? 'Ocultar guía' : 'Ver guía manual'}
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleDeletePublication(rec.id)}
                          className="px-2.5 py-1.5 rounded-lg text-[12px] font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Estado por plataforma */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {rec.platforms.map((platform) => {
                      const spec = SOCIAL_PLATFORM_SPECS[platform];
                      const res = rec.platformResults[platform] || {
                        status: 'pending_backend' as const,
                        detail: 'Pendiente de integración en Gateway.',
                        updatedAt: rec.updatedAt,
                      };
                      const meta = getPlatformPublishStatusMeta(res.status);
                      return (
                        <div
                          key={platform}
                          className="rounded-lg bg-white border border-[#E4E4E7] p-3 flex flex-col justify-between gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12.5px] font-bold text-[#121214]">
                              {spec.label}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-[11.5px] text-[#52525B]">{res.detail}</p>
                          {canEdit && res.status !== 'manual_done' && (
                            <button
                              type="button"
                              onClick={() => handleMarkPlatformManualDone(rec.id, platform)}
                              className="self-start text-[11.5px] font-semibold text-[#121214] underline hover:text-[#FF4D5A]"
                            >
                              Marcar publicada manualmente
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl bg-white border border-[#D4D4D8] p-3.5 space-y-2">
                      <p className="text-[12px] font-bold text-[#121214]">
                        Paquete listo para publicar manualmente
                      </p>
                      <pre className="whitespace-pre-wrap text-[12px] text-[#3F3F46] font-sans bg-[#FAFAFA] p-3 rounded-lg border border-[#E4E4E7]">
                        {buildManualPublishPackage(rec)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
