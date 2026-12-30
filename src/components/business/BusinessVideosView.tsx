import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BusinessRoleCapabilities,
  ManagedCommercialProfile,
} from '../../services/businessOrganizationsService';
import {
  canPerformAction,
  consumeQuota,
  formatRetentionLabel,
  PermissionsResolution,
} from '../../services/permissionsQuotaService';
import {
  createEmptyVideoProject,
  deleteLocalMediaBlob,
  formatSegmentsToSrt,
  loadLocalMediaBlob,
  loadVideoProjects,
  MAX_LOCAL_VIDEO_MB,
  parseSrtToSegments,
  PublishDestinationId,
  readVideoFileMetadata,
  saveVideoProjects,
  storeLocalMediaBlob,
  SubtitleSegment,
  validateVideoUploadFile,
  VideoProject,
} from '../../services/videosStudioService';
import { NativeVideoPlayer } from '../media/NativeVideoPlayer';

interface BusinessVideosViewProps {
  profiles: ManagedCommercialProfile[];
  activeProfile: ManagedCommercialProfile | null;
  permissions: PermissionsResolution;
  roleCapabilities: BusinessRoleCapabilities;
  onQuotaUpdated: () => void;
  onNotify: (msg: string) => void;
}

const DESTINATIONS: Array<{ id: PublishDestinationId; label: string; note: string }> = [
  { id: 'youtube', label: 'YouTube (predeterminado)', note: 'API pendiente de OAuth' },
  { id: 'facebook', label: 'Facebook', note: 'API Meta pendiente' },
  { id: 'instagram', label: 'Instagram Reels', note: 'API Meta pendiente' },
  { id: 'tiktok', label: 'TikTok', note: 'API TikTok pendiente' },
];

export const BusinessVideosView: React.FC<BusinessVideosViewProps> = ({
  profiles,
  activeProfile,
  permissions,
  roleCapabilities,
  onQuotaUpdated,
  onNotify,
}) => {
  const spaceId = permissions.context.spaceId;
  const [projects, setProjects] = useState<VideoProject[]>(() => loadVideoProjects(spaceId));
  const [selectedId, setSelectedId] = useState<string>(
    () => loadVideoProjects(spaceId)[0]?.id || ''
  );
  const [showArchived, setShowArchived] = useState(false);
  const [filterProfileId, setFilterProfileId] = useState<string>('all');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const activeUrlRef = useRef<string | null>(null);

  const [segStart, setSegStart] = useState('0');
  const [segEnd, setSegEnd] = useState('4');
  const [segText, setSegText] = useState('');

  useEffect(() => {
    const loaded = loadVideoProjects(spaceId);
    setProjects(loaded);
    setSelectedId(loaded[0]?.id || '');
  }, [spaceId]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedId) || null,
    [projects, selectedId]
  );

  useEffect(() => {
    let cancelled = false;
    const revoke = () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
      }
      setVideoObjectUrl(null);
    };
    if (!activeProject?.mediaBlobKey) {
      revoke();
      return;
    }
    loadLocalMediaBlob(activeProject.mediaBlobKey).then((blob) => {
      if (cancelled) return;
      revoke();
      if (blob) {
        const url = URL.createObjectURL(blob);
        activeUrlRef.current = url;
        setVideoObjectUrl(url);
      }
    });
    return () => {
      cancelled = true;
      revoke();
    };
  }, [activeProject?.id, activeProject?.mediaBlobKey]);

  const persist = (next: VideoProject[]) => {
    setProjects(next);
    saveVideoProjects(spaceId, next);
  };

  const patchActive = (patch: Partial<VideoProject>) => {
    if (!activeProject) return;
    persist(
      projects.map((p) =>
        p.id === activeProject.id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
      )
    );
  };

  const handleCreateProject = () => {
    if (!roleCapabilities.canCreateOrUploadMedia) {
      onNotify('Tu rol actual de Lector no permite crear proyectos de video.');
      return null;
    }
    const created = createEmptyVideoProject({
      contextType: permissions.context.type,
      spaceId,
      associatedProfileId: activeProfile?.id || profiles[0]?.id || 'bp-1',
    });
    const next = [created, ...projects];
    persist(next);
    setSelectedId(created.id);
    return created;
  };

  const handleUploadVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!roleCapabilities.canCreateOrUploadMedia) {
      setUploadError('Tu rol actual no tiene permisos para subir videos.');
      return;
    }

    const validCheck = validateVideoUploadFile(file, MAX_LOCAL_VIDEO_MB);
    if (!validCheck.valid) {
      setUploadError(validCheck.error || 'Archivo inválido.');
      return;
    }

    let durationSeconds = 0;
    try {
      const meta = await readVideoFileMetadata(file);
      durationSeconds = meta.durationSeconds;
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'No fue posible leer duración.');
      return;
    }

    const target = activeProject || handleCreateProject();
    if (!target) return;

    const quotaCheck = canPerformAction(permissions, 'original_video', {
      entityId: target.id,
      durationSeconds,
    });
    if (!quotaCheck.allowed) {
      setUploadError(quotaCheck.reason || 'Cuota insuficiente.');
      return;
    }

    const blobKey = `video-${target.id}`;
    await storeLocalMediaBlob(blobKey, file);
    consumeQuota(spaceId, 'original_video', target.id, durationSeconds);
    onQuotaUpdated();

    const updated: VideoProject = {
      ...target,
      title:
        target.title === 'Nuevo proyecto audiovisual'
          ? file.name.replace(/\.[^.]+$/, '')
          : target.title,
      status: 'Original seleccionado',
      mediaBlobKey: blobKey,
      mediaFileName: file.name,
      mediaMimeType: file.type,
      mediaSizeBytes: file.size,
      durationSeconds,
      trimStartSec: 0,
      trimEndSec: Math.round(durationSeconds * 10) / 10,
      updatedAt: new Date().toISOString(),
    };
    persist(projects.map((p) => (p.id === target.id ? updated : p)));
    onNotify('Video cargado localmente en IndexedDB');
  };

  const handleUploadVoiceover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeProject) return;
    if (!file.type.startsWith('audio/')) {
      onNotify('Selecciona un archivo de audio compatible (MP3, WAV, M4A).');
      return;
    }
    const key = `voiceover-${activeProject.id}`;
    await storeLocalMediaBlob(key, file);
    patchActive({
      voiceoverSourceType: 'uploaded_audio',
      voiceoverBlobKey: key,
      voiceoverFileName: file.name,
    });
    onNotify('Pista de voz en off adjuntada localmente');
  };

  const handleImportSrt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeProject) return;
    const text = await file.text();
    const parsed = parseSrtToSegments(text);
    if (parsed.length === 0) {
      onNotify('No se detectaron bloques SRT válidos.');
      return;
    }
    patchActive({ subtitlesEnabled: true, subtitleSegments: parsed });
    onNotify(`${parsed.length} subtítulos importados`);
  };

  const handleExportSrt = () => {
    if (!activeProject || activeProject.subtitleSegments.length === 0) {
      onNotify('Agrega subtítulos antes de exportar.');
      return;
    }
    const blob = new Blob([formatSegmentsToSrt(activeProject.subtitleSegments)], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.title.replace(/\s+/g, '_').toLowerCase() || 'subtitulos'}.srt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    patchActive({ downloadsCount: activeProject.downloadsCount + 1 });
  };

  const visibleProjects = projects
    .filter((p) => (showArchived ? p.archived : !p.archived))
    .filter((p) => (filterProfileId === 'all' ? true : p.associatedProfileId === filterProfileId));

  const activeSub =
    activeProject && activeProject.subtitlesEnabled
      ? activeProject.subtitleSegments.find(
          (s) => currentTime >= s.startSec && currentTime <= s.endSec
        )
      : undefined;

  return (
    <div className="flex flex-col gap-6">
      {/* Quota & Toolbar */}
      <section className="bg-white rounded-2xl border border-[#EBEBEF] p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-semibold text-[#BE1F23]">
            VIDEOS D10 BUSINESS · {permissions.planLabel}
          </p>
          <p className="text-[13px] text-[#52525B]">
            Originales: {permissions.consumption.originalVideosCount}/
            {permissions.limits.maxOriginalVideosPerMonth} · Piezas procesadas:{' '}
            {permissions.consumption.processedPiecesCount}/
            {permissions.limits.maxProcessedPiecesPerMonth} · Retención:{' '}
            {formatRetentionLabel(permissions.limits)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar videos por perfil"
            value={filterProfileId}
            onChange={(e) => setFilterProfileId(e.target.value)}
            className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[12.5px]"
          >
            <option value="all">Todos los perfiles</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="px-3 py-2 rounded-xl border border-[#E4E4E7] text-[12.5px] font-semibold text-[#52525B]"
          >
            {showArchived ? 'Ver activos' : 'Ver archivados'}
          </button>
          {roleCapabilities.canCreateOrUploadMedia && (
            <button
              type="button"
              onClick={handleCreateProject}
              className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold hover:bg-[#E83E4B]"
            >
              + Nuevo proyecto
            </button>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Project List */}
        <aside className="xl:col-span-4 space-y-2.5">
          {visibleProjects.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#EBEBEF] p-6 text-center space-y-2">
              <p className="text-[14px] font-bold text-[#121214]">
                Sin proyectos en esta vista
              </p>
              <p className="text-[12px] text-[#52525B]">
                Crea un proyecto nuevo y sube un video MP4/WebM local para configurar recorte, SRT y destinos.
              </p>
            </div>
          ) : (
            visibleProjects.map((proj) => (
              <article
                key={proj.id}
                onClick={() => setSelectedId(proj.id)}
                className={`bg-white rounded-2xl border p-4 cursor-pointer transition-colors ${
                  selectedId === proj.id ? 'border-[#FF4D5A] ring-2 ring-[#FF4D5A]/15' : 'border-[#EBEBEF]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-bold text-[#121214] truncate">{proj.title}</h3>
                    <p className="text-[11.5px] text-[#5E5E66]">
                      {proj.status} · {Math.round(proj.durationSeconds)} s · {proj.outputAspect}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#F7F7F8] text-[#52525B]">
                    {proj.downloadsCount} desc.
                  </span>
                </div>
              </article>
            ))
          )}
        </aside>

        {/* Right Editor & Preview */}
        <section className="xl:col-span-8 bg-white rounded-2xl border border-[#EBEBEF] p-6 shadow-sm space-y-5">
          {!activeProject ? (
            <div className="text-center py-8 text-[13px] text-[#52525B]">
              Selecciona o crea un proyecto para cargar un video local y configurar edición, SRT y publicación.
            </div>
          ) : (
            <>
              {/* Title + Profile association */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11.5px] font-semibold text-[#52525B]">Título del video</span>
                  <input
                    type="text"
                    disabled={!roleCapabilities.canCreateOrUploadMedia}
                    value={activeProject.title}
                    onChange={(e) => patchActive({ title: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px]"
                  />
                </label>

                <label className="block">
                  <span className="text-[11.5px] font-semibold text-[#52525B]">Perfil comercial destino</span>
                  <select
                    disabled={!roleCapabilities.canCreateOrUploadMedia}
                    value={activeProject.associatedProfileId}
                    onChange={(e) => patchActive({ associatedProfileId: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#E4E4E7] px-3 py-2 text-[13px]"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.type})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Upload & Player */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-6 space-y-3">
                  <div className="rounded-2xl overflow-hidden bg-[#121214] aspect-[9/16] max-h-[360px] mx-auto relative">
                    {videoObjectUrl ? (
                      <>
                        <NativeVideoPlayer
                          src={videoObjectUrl}
                          title={activeProject.title}
                          active
                          muted={false}
                          showNativeControls
                          onProgress={(sec: number) => setCurrentTime(sec)}
                        />
                        {activeSub && (
                          <div className="absolute bottom-8 left-3 right-3 bg-[#121214]/85 text-white text-[12px] px-3 py-1.5 rounded-lg text-center">
                            {activeSub.text}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white/70 gap-2">
                        <span className="material-symbols-outlined text-[32px]">movie</span>
                        <p className="text-[12.5px]">Sin archivo de video cargado localmente.</p>
                      </div>
                    )}
                  </div>

                  {roleCapabilities.canCreateOrUploadMedia && (
                    <label className="block w-full text-center py-2.5 px-4 rounded-xl border border-dashed border-[#FF4D5A] bg-[#FFF0F1]/50 text-[#BE1F23] text-[12.5px] font-semibold cursor-pointer">
                      <span>{videoObjectUrl ? 'Reemplazar archivo local' : 'Seleccionar video MP4 / WebM'}</span>
                      <input type="file" accept="video/*" onChange={handleUploadVideo} className="sr-only" />
                    </label>
                  )}
                  {uploadError && <p className="text-[12px] text-[#DC2626] font-medium">{uploadError}</p>}
                </div>

                {/* Controls: Aspect, Trim, Audio & Voiceover */}
                <div className="lg:col-span-6 space-y-3">
                  <div className="rounded-xl border border-[#E4E4E7] p-3.5 space-y-2.5">
                    <h3 className="text-[13px] font-bold text-[#121214]">Recorte, formato y audio</h3>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['9:16', '16:9', '1:1'] as const).map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          disabled={!roleCapabilities.canCreateOrUploadMedia}
                          onClick={() => patchActive({ outputAspect: ratio })}
                          className={`py-1.5 rounded-lg text-[12px] font-semibold border ${
                            activeProject.outputAspect === ratio
                              ? 'bg-[#121214] text-white border-[#121214]'
                              : 'bg-[#F7F7F8] text-[#121214] border-[#E4E4E7]'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[11px] text-[#52525B]">Inicio (s)</span>
                        <input
                          type="number"
                          min={0}
                          disabled={!roleCapabilities.canCreateOrUploadMedia}
                          value={activeProject.trimStartSec}
                          onChange={(e) => patchActive({ trimStartSec: Math.max(0, Number(e.target.value)) })}
                          className="mt-1 w-full rounded-lg border border-[#E4E4E7] px-2.5 py-1 text-[12px]"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] text-[#52525B]">Fin (s)</span>
                        <input
                          type="number"
                          min={0}
                          disabled={!roleCapabilities.canCreateOrUploadMedia}
                          value={activeProject.trimEndSec}
                          onChange={(e) => patchActive({ trimEndSec: Math.max(0, Number(e.target.value)) })}
                          className="mt-1 w-full rounded-lg border border-[#E4E4E7] px-2.5 py-1 text-[12px]"
                        />
                      </label>
                    </div>

                    <label className="block">
                      <span className="text-[11px] text-[#52525B]">
                        Volumen audio original ({activeProject.originalVolume}%)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        disabled={!roleCapabilities.canCreateOrUploadMedia}
                        value={activeProject.originalVolume}
                        onChange={(e) => patchActive({ originalVolume: Number(e.target.value) })}
                        className="w-full accent-[#FF4D5A]"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[11px] text-[#52525B]">
                        Volumen voz en off ({activeProject.voiceoverVolume}%)
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        disabled={!roleCapabilities.canCreateOrUploadMedia}
                        value={activeProject.voiceoverVolume}
                        onChange={(e) => patchActive({ voiceoverVolume: Number(e.target.value) })}
                        className="w-full accent-[#FF4D5A]"
                      />
                    </label>

                    {roleCapabilities.canCreateOrUploadMedia && (
                      <label className="inline-block text-[12px] font-semibold text-[#BE1F23] cursor-pointer hover:underline">
                        <span>
                          {activeProject.voiceoverFileName
                            ? `Audio adjunto: ${activeProject.voiceoverFileName} (cambiar)`
                            : '+ Adjuntar audio / voz en off'}
                        </span>
                        <input type="file" accept="audio/*" onChange={handleUploadVoiceover} className="sr-only" />
                      </label>
                    )}
                  </div>

                  {/* SRT Editor */}
                  <div className="rounded-xl border border-[#E4E4E7] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[13px] font-bold text-[#121214]">
                        Subtítulos SRT ({activeProject.subtitleSegments.length})
                      </h3>
                      <div className="flex items-center gap-2">
                        {roleCapabilities.canCreateOrUploadMedia && (
                          <label className="text-[11.5px] font-semibold text-[#121214] cursor-pointer hover:underline">
                            Importar .srt
                            <input type="file" accept=".srt,text/plain" onChange={handleImportSrt} className="sr-only" />
                          </label>
                        )}
                        <button
                          type="button"
                          onClick={handleExportSrt}
                          className="text-[11.5px] font-semibold text-[#BE1F23] hover:underline"
                        >
                          Exportar .srt
                        </button>
                      </div>
                    </div>

                    {roleCapabilities.canCreateOrUploadMedia && (
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={0}
                          value={segStart}
                          onChange={(e) => setSegStart(e.target.value)}
                          className="w-14 rounded-lg border border-[#E4E4E7] px-2 py-1 text-[12px]"
                          aria-label="Inicio subtítulo"
                        />
                        <input
                          type="number"
                          min={0}
                          value={segEnd}
                          onChange={(e) => setSegEnd(e.target.value)}
                          className="w-14 rounded-lg border border-[#E4E4E7] px-2 py-1 text-[12px]"
                          aria-label="Fin subtítulo"
                        />
                        <input
                          type="text"
                          value={segText}
                          onChange={(e) => setSegText(e.target.value)}
                          placeholder="Texto del subtítulo..."
                          className="flex-1 min-w-0 rounded-lg border border-[#E4E4E7] px-2.5 py-1 text-[12px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!segText.trim()) return;
                            const s: SubtitleSegment = {
                              id: `seg-${Date.now()}`,
                              startSec: Number(segStart) || 0,
                              endSec: Math.max(Number(segStart) + 0.5, Number(segEnd) || 3),
                              text: segText.trim(),
                            };
                            patchActive({
                              subtitlesEnabled: true,
                              subtitleSegments: [...activeProject.subtitleSegments, s],
                            });
                            setSegText('');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#121214] text-white text-[11.5px] font-semibold"
                        >
                          Añadir
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Publish Config (YouTube default + Meta/TikTok prepared) */}
              <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[14px] font-bold text-[#121214]">
                      Destinos y publicación comercial
                    </h3>
                    <p className="text-[11.5px] text-[#5E5E66]">
                      Las APIs externas no están conectadas en esta fase; conserva publicación manual y prepara metadatos para FFmpeg.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {DESTINATIONS.map((dest) => {
                    const checked = activeProject.publishDestinations.includes(dest.id);
                    return (
                      <label
                        key={dest.id}
                        className={`rounded-xl border p-2.5 flex items-start gap-2 cursor-pointer ${
                          checked ? 'border-[#FF4D5A] bg-white' : 'border-[#E4E4E7] bg-white/70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!roleCapabilities.canPublishMedia}
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? activeProject.publishDestinations.filter((d) => d !== dest.id)
                              : [...activeProject.publishDestinations, dest.id];
                            patchActive({ publishDestinations: next });
                          }}
                          className="mt-0.5 accent-[#FF4D5A]"
                        />
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-[#121214]">{dest.label}</p>
                          <p className="text-[10.5px] text-[#5E5E66]">{dest.note}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {roleCapabilities.canPublishMedia && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label className="flex items-center gap-2 text-[12px] font-medium text-[#121214]">
                      <input
                        type="checkbox"
                        checked={activeProject.rightsAuthorized}
                        onChange={(e) => patchActive({ rightsAuthorized: e.target.checked })}
                        className="accent-[#FF4D5A]"
                      />
                      <span>Confirmo derechos de imagen y autorización comercial</span>
                    </label>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          consumeQuota(spaceId, 'processed_piece', activeProject.id, 0);
                          onQuotaUpdated();
                          patchActive({
                            status: 'Pendiente de procesamiento',
                            lastActionNote:
                              'Configuración lista para procesamiento FFmpeg en backend.',
                          });
                          onNotify('Preparado para procesamiento FFmpeg');
                        }}
                        className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] bg-white text-[12px] font-semibold text-[#121214]"
                      >
                        Marcar preparado
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!activeProject.rightsAuthorized) {
                            onNotify('Confirma los derechos antes de guardar configuración.');
                            return;
                          }
                          patchActive({
                            status: 'Publicación pendiente',
                            lastActionNote:
                              'Destinos guardados. Publicación automática pendiente de OAuth backend.',
                          });
                          onNotify('Configuración de publicación guardada localmente');
                        }}
                        className="px-4 py-2 rounded-xl bg-[#121214] text-white text-[12px] font-semibold"
                      >
                        Guardar publicación manual
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (activeProject.mediaBlobKey) await deleteLocalMediaBlob(activeProject.mediaBlobKey);
                          const next = projects.filter((p) => p.id !== activeProject.id);
                          persist(next);
                          setSelectedId(next[0]?.id || '');
                          onNotify('Proyecto eliminado localmente');
                        }}
                        className="px-3 py-2 rounded-xl text-[12px] font-semibold text-[#DC2626]"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
