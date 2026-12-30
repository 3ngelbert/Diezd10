import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DISCOVERY_PLACES, DiscoveryPlace } from '../../data/diezd10Data';
import {
  checkOriginalVideoQuota,
  PermissionsResolution,
  recordOriginalVideoConsumption,
  recordProcessedPieceConsumption,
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
import {
  processVideoBlobThroughGateway,
  processVideoUrlThroughGateway,
  VideoPipelineJob,
} from '../../services/videoPipelineService';
import { NativeVideoPlayer } from '../media/NativeVideoPlayer';
import { useB3Capabilities } from '../../hooks/useB3Capabilities';
import { LogoAttachmentPicker, useLogoPreview } from './LogoAttachmentPicker';
import type { LogoAttachment } from '../../services/logoAttachment';

export type VideosStudioTab = 'biblioteca' | 'carga' | 'edicion' | 'subtitulos' | 'publicacion';

interface VideosStudioSheetProps {
  open: boolean;
  initialTab?: VideosStudioTab;
  permissions: PermissionsResolution;
  onQuotaUpdated?: () => void;
  onTestHtml5InFeed?: (place: DiscoveryPlace) => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const DESTINATION_OPTIONS: Array<{ id: PublishDestinationId; label: string }> = [
  { id: 'youtube', label: 'YouTube (predeterminado al conectar cuenta)' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
];

export const VideosStudioSheet: React.FC<VideosStudioSheetProps> = ({
  open,
  initialTab = 'biblioteca',
  permissions,
  onQuotaUpdated,
  onTestHtml5InFeed,
  onClose,
  onNotify,
}) => {
  const spaceId = permissions.context.spaceId;
  const b3 = useB3Capabilities(open);
  const [activeTab, setActiveTab] = useState<VideosStudioTab>(initialTab);
  const [projects, setProjects] = useState<VideoProject[]>(() => loadVideoProjects(spaceId));
  const [activeProjectId, setActiveProjectId] = useState<string>(
    () => loadVideoProjects(spaceId)[0]?.id || ''
  );
  const [showArchived, setShowArchived] = useState(false);

  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [voiceoverObjectUrl, setVoiceoverObjectUrl] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [currentPreviewTime, setCurrentPreviewTime] = useState(0);
  const [tagsInput, setTagsInput] = useState('');
  // The selected File is bound to the active project/space, never to localStorage or IndexedDB.
  const logoScope=spaceId+':'+activeProjectId;
  const [logoSelection,setLogoSelection]=useState<{scope:string;logo:LogoAttachment}|null>(null);
  const logoAttachment=open&&logoSelection?.scope===logoScope?logoSelection.logo:null;
  const logoPreview=useLogoPreview(logoAttachment);
  useEffect(()=>{setLogoSelection(null)},[open,spaceId,activeProjectId]);

  const [newSegStart, setNewSegStart] = useState('0');
  const [newSegEnd, setNewSegEnd] = useState('4');
  const [newSegText, setNewSegText] = useState('');
  const [externalVideoUrlInput, setExternalVideoUrlInput] = useState('');
  const [serverProcessing, setServerProcessing] = useState(false);
  const [serverJob, setServerJob] = useState<VideoPipelineJob | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const activeVideoUrlRef = useRef<string | null>(null);
  const activeVoiceoverUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    const loaded = loadVideoProjects(spaceId);
    setProjects(loaded);
    if (loaded.length > 0 && !loaded.some((p) => p.id === activeProjectId)) {
      setActiveProjectId(loaded[0].id);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialTab, spaceId, onClose]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  useEffect(() => {
    if (activeProject) {
      setTagsInput(activeProject.tags.join(', '));
    }
  }, [activeProject?.id]);

  // Cargar Object URLs desde IndexedDB cuando cambia el proyecto o el archivo, liberando la referencia previa
  useEffect(() => {
    let cancelled = false;

    const revokeVideo = () => {
      if (activeVideoUrlRef.current) {
        URL.revokeObjectURL(activeVideoUrlRef.current);
        activeVideoUrlRef.current = null;
      }
      setVideoObjectUrl(null);
    };

    if (!open || !activeProject?.mediaBlobKey) {
      revokeVideo();
      return;
    }

    loadLocalMediaBlob(activeProject.mediaBlobKey).then((blob) => {
      if (cancelled) return;
      revokeVideo();
      if (blob) {
        const url = URL.createObjectURL(blob);
        activeVideoUrlRef.current = url;
        setVideoObjectUrl(url);
      }
    });

    return () => {
      cancelled = true;
      revokeVideo();
    };
  }, [open, activeProject?.id, activeProject?.mediaBlobKey]);

  useEffect(() => {
    let cancelled = false;

    const revokeAudio = () => {
      if (activeVoiceoverUrlRef.current) {
        URL.revokeObjectURL(activeVoiceoverUrlRef.current);
        activeVoiceoverUrlRef.current = null;
      }
      setVoiceoverObjectUrl(null);
    };

    if (!open || !activeProject?.voiceoverBlobKey) {
      revokeAudio();
      return;
    }

    loadLocalMediaBlob(activeProject.voiceoverBlobKey).then((blob) => {
      if (cancelled) return;
      revokeAudio();
      if (blob) {
        const url = URL.createObjectURL(blob);
        activeVoiceoverUrlRef.current = url;
        setVoiceoverObjectUrl(url);
      }
    });

    return () => {
      cancelled = true;
      revokeAudio();
    };
  }, [open, activeProject?.id, activeProject?.voiceoverBlobKey]);

  if (!open) return null;

  const persistProjects = (next: VideoProject[]) => {
    setProjects(next);
    saveVideoProjects(spaceId, next);
  };

  const updateActiveProject = (patch: Partial<VideoProject>) => {
    if (!activeProject) return;
    const next = projects.map((p) =>
      p.id === activeProject.id
        ? { ...p, ...patch, updatedAt: new Date().toISOString() }
        : p
    );
    persistProjects(next);
  };

  const handleCreateProject = (switchToUpload = true) => {
    const created = createEmptyVideoProject({
      contextType: permissions.context.type,
      spaceId,
      associatedProfileId:
        permissions.context.authorizedProfileId || DISCOVERY_PLACES[0].id,
    });
    const next = [created, ...projects];
    persistProjects(next);
    setActiveProjectId(created.id);
    if (switchToUpload) setActiveTab('carga');
    return created;
  };

  const handleVideoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const fileCheck = validateVideoUploadFile(file, MAX_LOCAL_VIDEO_MB);
    if (!fileCheck.valid) {
      setUploadError(fileCheck.error || 'Archivo inválido.');
      return;
    }

    let durationSeconds = 0;
    try {
      const meta = await readVideoFileMetadata(file);
      durationSeconds = meta.durationSeconds;
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Error leyendo duración.');
      return;
    }

    const targetProject = activeProject || handleCreateProject(false);
    const quotaCheck = checkOriginalVideoQuota(
      permissions,
      durationSeconds,
      targetProject.id
    );
    if (!quotaCheck.allowed) {
      setUploadError(quotaCheck.reason || 'Cuota insuficiente.');
      return;
    }

    const blobKey = `video-${targetProject.id}`;
    try {
      await storeLocalMediaBlob(blobKey, file);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'No se pudo almacenar localmente en IndexedDB.'
      );
      return;
    }

    recordOriginalVideoConsumption(spaceId, targetProject.id, durationSeconds);
    onQuotaUpdated?.();

    const updatedProject: VideoProject = {
      ...targetProject,
      title:
        targetProject.title === 'Nuevo proyecto audiovisual'
          ? file.name.replace(/\.[^.]+$/, '')
          : targetProject.title,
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

    const next = projects.some((p) => p.id === targetProject.id)
      ? projects.map((p) => (p.id === targetProject.id ? updatedProject : p))
      : [updatedProject, ...projects];

    persistProjects(next);
    setActiveProjectId(updatedProject.id);
    onNotify?.('Original seleccionado localmente en IndexedDB');
  };

  const handleVoiceoverFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeProject) return;
    if (!file.type.startsWith('audio/')) {
      onNotify?.('Selecciona un archivo de audio válido (MP3, WAV, M4A).');
      return;
    }
    const blobKey = `voiceover-${activeProject.id}`;
    await storeLocalMediaBlob(blobKey, file);
    updateActiveProject({
      voiceoverSourceType: 'uploaded_audio',
      voiceoverBlobKey: blobKey,
      voiceoverFileName: file.name,
    });
    onNotify?.('Pista de audio importada en memoria local');
  };

  const handleAddSubtitleSegment = () => {
    if (!activeProject) return;
    const text = newSegText.trim();
    if (!text) return;
    const startSec = Math.max(0, Number(newSegStart) || 0);
    const endSec = Math.max(startSec + 0.5, Number(newSegEnd) || startSec + 3);
    const seg: SubtitleSegment = {
      id: `seg-${Date.now()}`,
      startSec,
      endSec,
      text,
    };
    updateActiveProject({
      subtitlesEnabled: true,
      subtitleSegments: [...activeProject.subtitleSegments, seg],
    });
    setNewSegText('');
    setNewSegStart(String(Math.round(endSec)));
    setNewSegEnd(String(Math.round(endSec + 4)));
  };

  const handleImportSrt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeProject) return;
    const content = await file.text();
    const parsed = parseSrtToSegments(content);
    if (parsed.length === 0) {
      onNotify?.('No se detectaron bloques SRT válidos en el archivo.');
      return;
    }
    updateActiveProject({
      subtitlesEnabled: true,
      subtitleSegments: parsed,
    });
    onNotify?.(`${parsed.length} subtítulos importados desde SRT`);
  };

  const handleDownloadSrt = () => {
    if (!activeProject || activeProject.subtitleSegments.length === 0) {
      onNotify?.('Añade al menos un subtítulo antes de exportar.');
      return;
    }
    const srtText = formatSegmentsToSrt(activeProject.subtitleSegments);
    const blob = new Blob([srtText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.title.replace(/\s+/g, '_').toLowerCase() || 'subtitulos'}.srt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    updateActiveProject({ downloadsCount: activeProject.downloadsCount + 1 });
    onNotify?.('Archivo .srt descargado');
  };

  const handleMarkPrepared = () => {
    if (!activeProject) return;
    recordProcessedPieceConsumption(spaceId, activeProject.id);
    onQuotaUpdated?.();
    updateActiveProject({
      status: 'Pendiente de procesamiento',
      lastActionNote:
        'Configuración de recorte, audio y subtítulos guardada. Lista para procesar en el Gateway privado (FFmpeg + Groq + IA).',
    });
    onNotify?.('Borrador guardado como pendiente de procesamiento FFmpeg');
  };

  const applyPipelineJobToProject = (target: VideoProject, job: VideoPipelineJob) => {
    const mappedSegments: SubtitleSegment[] = (job.transcription?.segments || [])
      .filter((seg) => seg.text.trim() && seg.endSec > seg.startSec)
      .map((seg, idx) => ({
        id: `groq-${job.jobId}-${idx}`,
        startSec: Math.round(seg.startSec * 10) / 10,
        endSec: Math.round(seg.endSec * 10) / 10,
        text: seg.text.trim(),
      }));

    const nextTitle =
      job.insights?.publicationDraft.title ||
      (target.title === 'Nuevo proyecto audiovisual' ? job.title : target.title);
    const nextDescription =
      job.insights?.description || job.insights?.summary || target.description;
    const nextTags =
      job.insights?.tags && job.insights.tags.length > 0
        ? Array.from(new Set([...target.tags, ...job.insights.tags]))
        : target.tags;

    setTagsInput(nextTags.join(', '));
    updateActiveProject({
      title: nextTitle,
      description: nextDescription,
      tags: nextTags,
      status: 'Resultado disponible',
      subtitlesEnabled: mappedSegments.length > 0 ? true : target.subtitlesEnabled,
      subtitleSegments:
        mappedSegments.length > 0 ? mappedSegments : target.subtitleSegments,
      durationSeconds: job.probe?.durationSeconds || target.durationSeconds,
      lastActionNote: `Procesado en servidor (${job.stage}) · R2/FFmpeg · Supabase: ${job.supabasePersistence}`,
    });
  };

  const handleProcessBlobOnGateway = async () => {
    if (!activeProject || !activeProject.mediaBlobKey) {
      setServerError('Selecciona primero un video local en la pestaña Carga.');
      return;
    }
    setServerError(null);
    setServerProcessing(true);
    try {
      const blob = await loadLocalMediaBlob(activeProject.mediaBlobKey);
      if (!blob) {
        setServerError('No se encontró el archivo local en IndexedDB.');
        return;
      }
      const res = await processVideoBlobThroughGateway({
        blob,
        filename: activeProject.mediaFileName || 'video.mp4',
        title: activeProject.title,
        organizationId: permissions.context.organizationId || null,
      });
      if (!res.ok || !res.job) {
        setServerError(res.error || 'No se pudo procesar el video en el Gateway.');
        return;
      }
      setServerJob(res.job);
      applyPipelineJobToProject(activeProject, res.job);
      recordProcessedPieceConsumption(spaceId, activeProject.id);
      onQuotaUpdated?.();
      onNotify?.('Video procesado, transcrito y analizado correctamente.');
    } finally {
      setServerProcessing(false);
    }
  };

  const handleProcessUrlOnGateway = async () => {
    const cleanUrl = externalVideoUrlInput.trim();
    if (!cleanUrl) {
      setServerError('Ingresa una URL HTTPS directa a un video MP4/WebM/MOV.');
      return;
    }
    const targetProject = activeProject || handleCreateProject(false);
    setServerError(null);
    setServerProcessing(true);
    try {
      const res = await processVideoUrlThroughGateway({
        videoUrl: cleanUrl,
        title: targetProject.title,
        organizationId: permissions.context.organizationId || null,
      });
      if (!res.ok || !res.job) {
        setServerError(res.error || 'No se pudo procesar el video desde la URL.');
        return;
      }
      setServerJob(res.job);
      applyPipelineJobToProject(targetProject, res.job);
      recordProcessedPieceConsumption(spaceId, targetProject.id);
      onQuotaUpdated?.();
      onNotify?.('Video descargado, transcrito y estructurado desde URL.');
    } finally {
      setServerProcessing(false);
    }
  };

  const handleSavePublishConfig = () => {
    if (!activeProject) return;
    if (!activeProject.rightsAuthorized) {
      onNotify?.('Confirma los derechos y autorización del contenido antes de guardar.');
      return;
    }
    updateActiveProject({
      status:
        permissions.context.type === 'organization'
          ? 'Pendiente de aprobación'
          : 'Publicación pendiente',
      lastActionNote: `Destinos configurados (${activeProject.publishDestinations.join(
        ', '
      )}). Listo para envío al flujo privado de D10 Publish (R2 + FFmpeg).`,
    });
    onNotify?.('Configuración de publicación guardada');
  };

  const handleSendToFeedTest = () => {
    if (!activeProject || !videoObjectUrl || !onTestHtml5InFeed) return;
    const testPlace: DiscoveryPlace = {
      ...DISCOVERY_PLACES[0],
      id: `local-html5-${activeProject.id}`,
      title: activeProject.title || 'Video HTML5 de prueba',
      categoryLabel: 'Video propio HTML5 · Demostración local',
      shortDesc:
        activeProject.description ||
        'Reproducción HTML5 directa para validar controles y gestos táctiles en el feed.',
      fullDesc:
        activeProject.description ||
        'Fuente HTML5 cargada localmente desde el módulo VIDEOS (IndexedDB).',
      creatorCaption:
        activeProject.subtitleSegments[0]?.text || activeProject.title || '',
      video: {
        id: activeProject.id,
        provider: 'html5',
        playbackUrl: videoObjectUrl,
        videoUrl: videoObjectUrl,
        durationSeconds: activeProject.durationSeconds,
        availabilityStatus: 'available',
        authorizationType: 'local_demo',
        profileId: activeProject.associatedProfileId,
      },
    };
    onTestHtml5InFeed(testPlace);
    onClose();
  };

  const activeSub =
    activeProject && activeProject.subtitlesEnabled
      ? activeProject.subtitleSegments.find(
          (s) => currentPreviewTime >= s.startSec && currentPreviewTime <= s.endSec
        )
      : undefined;

  const visibleLibrary = projects.filter((p) => (showArchived ? p.archived : !p.archived));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="d10-videos-studio-title"
      data-no-gesture="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#121214]/75"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-[520px] bg-white text-[#121214] rounded-t-[24px] border-t border-[#E4E4E7] shadow-2xl flex flex-col max-h-[92dvh]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="px-4 pt-4 pb-3 border-b border-[#E4E4E7] flex flex-col gap-2.5 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-semibold text-[#BE1F23]">
                VIDEOS · {permissions.context.spaceLabel} · {permissions.planLabel}
              </p>
              <h2
                id="d10-videos-studio-title"
                className="font-headline text-[18px] font-extrabold text-[#121214]"
              >
                Estudio audiovisual D10
              </h2>
              <p className="font-body text-[12px] text-[#5E5E66]">
                Cuota mes: {permissions.consumption.originalVideosCount}/
                {permissions.limits.maxOriginalVideosPerMonth} originales ·{' '}
                {permissions.consumption.originalSecondsUsed}/
                {permissions.limits.maxTotalOriginalSecondsPerMonth}s
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar estudio VIDEOS"
              className="w-9 h-9 rounded-full bg-[#F7F7F8] text-[#121214] hover:bg-[#E4E4E7] inline-flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <div className="flex gap-1 overflow-x-auto no-scrollbar bg-[#F7F7F8] p-1 rounded-xl">
            {(
              [
                { id: 'biblioteca', label: 'Biblioteca' },
                { id: 'carga', label: 'Carga' },
                { id: 'edicion', label: 'Edición' },
                { id: 'subtitulos', label: 'Subtítulos' },
                { id: 'publicacion', label: 'Publicación' },
              ] as Array<{ id: VideosStudioTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white text-[#121214] shadow-sm'
                    : 'text-[#52525B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {activeTab === 'biblioteca' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleCreateProject(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    add_circle
                  </span>
                  <span>Nuevo proyecto / Subir</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  className="px-3 py-2 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[12px] font-semibold text-[#52525B]"
                >
                  {showArchived ? 'Ver activos' : 'Ver archivados'}
                </button>
              </div>

              {visibleLibrary.length === 0 ? (
                <div className="rounded-2xl border border-[#E4E4E7] bg-[#FAFAFB] p-6 text-center space-y-2">
                  <p className="font-headline text-[14px] font-bold text-[#121214]">
                    {showArchived
                      ? 'No tienes proyectos archivados'
                      : 'Aún no hay videos en tu biblioteca local'}
                  </p>
                  <p className="font-body text-[12.5px] text-[#5E5E66]">
                    Selecciona un video desde cámara o galería para probar edición, subtítulos SRT y revisión previa.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleLibrary.map((proj) => {
                    const isSelected = proj.id === activeProject?.id;
                    return (
                      <article
                        key={proj.id}
                        className={`rounded-2xl border p-3.5 space-y-2 ${
                          isSelected
                            ? 'border-[#FF4D5A] bg-[#FFF0F1]/40'
                            : 'border-[#E4E4E7] bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-headline text-[14px] font-bold text-[#121214] truncate">
                              {proj.title}
                            </h3>
                            <p className="font-body text-[11.5px] text-[#5E5E66]">
                              {proj.status} ·{' '}
                              {proj.durationSeconds > 0
                                ? `${Math.round(proj.durationSeconds)} s`
                                : 'Sin archivo'}{' '}
                              · Descargas: {proj.downloadsCount}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProjectId(proj.id);
                              setActiveTab(proj.mediaBlobKey ? 'edicion' : 'carga');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#121214] text-white text-[11.5px] font-semibold shrink-0"
                          >
                            Abrir
                          </button>
                        </div>

                        {proj.lastActionNote && (
                          <p className="font-body text-[11.5px] text-[#52525B]">
                            {proj.lastActionNote}
                          </p>
                        )}

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const next = projects.map((p) =>
                                p.id === proj.id ? { ...p, archived: !p.archived } : p
                              );
                              persistProjects(next);
                            }}
                            className="text-[11.5px] font-semibold text-[#52525B] hover:text-[#121214]"
                          >
                            {proj.archived ? 'Restaurar' : 'Archivar'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (proj.mediaBlobKey) await deleteLocalMediaBlob(proj.mediaBlobKey);
                              if (proj.voiceoverBlobKey) await deleteLocalMediaBlob(proj.voiceoverBlobKey);
                              const next = projects.filter((p) => p.id !== proj.id);
                              persistProjects(next);
                              if (activeProjectId === proj.id) {
                                setActiveProjectId(next[0]?.id || '');
                              }
                            }}
                            className="text-[11.5px] font-semibold text-[#DC2626]"
                          >
                            Eliminar local
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'carga' && (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] p-3 text-[12px] text-[#52525B]">
                Los borradores se almacenan localmente en <strong>IndexedDB</strong> para edición inmediata y pueden enviarse al Gateway privado de Diezd10 (<strong>R2 + FFmpeg + Groq + IA</strong>) para transcodificación y análisis.
              </div>

              <label className="block rounded-2xl border-2 border-dashed border-[#FFADB5] bg-[#FFF0F1]/50 p-5 text-center cursor-pointer hover:bg-[#FFF0F1]">
                <span className="material-symbols-outlined text-[30px] text-[#FF4D5A] block mb-1">
                  video_call
                </span>
                <span className="font-headline text-[14px] font-bold text-[#121214] block">
                  Seleccionar video desde dispositivo o cámara
                </span>
                <span className="font-body text-[11.5px] text-[#5E5E66] block mt-0.5">
                  MP4, WebM o MOV · Máx. {permissions.limits.maxOriginalSeconds} s en tu plan · Máx. {MAX_LOCAL_VIDEO_MB} MB
                </span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleVideoFileSelected}
                  className="sr-only"
                />
              </label>

              {uploadError && (
                <p role="alert" className="rounded-xl bg-[#FEF2F2] text-[#991B1B] p-3 text-[12.5px] font-semibold">
                  {uploadError}
                </p>
              )}

              {activeProject && videoObjectUrl && (
                <div className="space-y-2.5">
                  <div className="rounded-2xl overflow-hidden bg-[#121214] aspect-[9/16] max-h-[340px] mx-auto">
                    <NativeVideoPlayer
                      src={videoObjectUrl}
                      title={activeProject.title}
                      active={true}
                      autoplay={false}
                      muted={false}
                      showNativeControls={true}
                    />
                  </div>
                  <p className="font-body text-[12px] text-[#52525B] text-center">
                    {activeProject.mediaFileName} · {Math.round(activeProject.durationSeconds)} s reales
                  </p>
                  {onTestHtml5InFeed && (
                    <button
                      type="button"
                      onClick={handleSendToFeedTest}
                      className="w-full py-2.5 rounded-xl bg-[#121214] text-white text-[13px] font-semibold hover:bg-[#252529]"
                    >
                      Probar este video HTML5 en el feed principal
                    </button>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 space-y-2.5">
                <p className="font-headline text-[12.5px] font-bold text-[#121214]">
                  Procesar mediante URL HTTPS directa (Gateway privado)
                </p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={externalVideoUrlInput}
                    onChange={(e) => setExternalVideoUrlInput(e.target.value)}
                    placeholder="https://.../video.mp4"
                    className="flex-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[12px]"
                  />
                  <button
                    type="button"
                    disabled={serverProcessing || !externalVideoUrlInput.trim()}
                    onClick={handleProcessUrlOnGateway}
                    className="px-3 py-1.5 rounded-lg bg-[#BE1F23] text-white text-[12px] font-semibold disabled:opacity-50"
                  >
                    {serverProcessing ? 'Procesando...' : 'Procesar URL en Gateway'}
                  </button>
                </div>
                {serverError && (
                  <p role="alert" className="rounded-lg bg-[#FEF2F2] text-[#991B1B] p-2 text-[12px] font-semibold">
                    {serverError}
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'edicion' && (
            <div className="space-y-3.5">
              {!activeProject ? (
                <p className="font-body text-[13px] text-[#5E5E66]">
                  Crea un proyecto o sube un original primero en la pestaña Carga.
                </p>
              ) : (
                <>
                  {videoObjectUrl && (
                    <div className="relative rounded-2xl overflow-hidden bg-[#121214] aspect-[9/16] max-h-[280px] mx-auto">
                      <NativeVideoPlayer
                        src={videoObjectUrl}
                        title={activeProject.title}
                        active={true}
                        autoplay={false}
                        muted={activeProject.originalVolume === 0}
                        showNativeControls={true}
                        onProgress={(ct) => setCurrentPreviewTime(ct)}
                      />
                      {logoPreview&&<img src={logoPreview} alt="Logotipo en la vista previa" className="pointer-events-none absolute object-contain" style={{left:'5.6%',top:'3.75%',maxWidth:'20%',maxHeight:'11.25%'}}/>}
                      {activeSub && (
                        <div className="pointer-events-none absolute inset-x-3 bottom-12 bg-[#121214]/85 text-white text-center px-2.5 py-1 rounded text-[12px] font-semibold">
                          {activeSub.text}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="block font-body text-[12px] font-semibold text-[#121214]">
                      Título del video
                    </label>
                    <input
                      type="text"
                      value={activeProject.title}
                      onChange={(e) => updateActiveProject({ title: e.target.value })}
                      className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13px]"
                    />

                    <label className="block font-body text-[12px] font-semibold text-[#121214]">
                      Descripción
                    </label>
                    <textarea
                      rows={2}
                      value={activeProject.description}
                      onChange={(e) => updateActiveProject({ description: e.target.value })}
                      className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13px]"
                    />
                  </div>

                  <LogoAttachmentPicker key={logoScope} value={logoAttachment} onChange={logo=>setLogoSelection(logo?{scope:logoScope,logo}:null)} disabled={serverProcessing}/>
                  {logoAttachment&&<p className="text-xs text-[#5E5E66]">El logo se ve en esta previsualización. No se incorporará a un MP4 hasta habilitar la entrega privada de activos a D10 Publish.</p>}

                  {activeProject.durationSeconds > 0 && (
                    <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 space-y-2">
                      <p className="font-headline text-[12.5px] font-bold text-[#121214]">
                        Línea de tiempo y recorte ({activeProject.trimStartSec}s – {activeProject.trimEndSec}s)
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[11px] text-[#5E5E66]">Inicio (s)</label>
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0, activeProject.durationSeconds - 1)}
                            step={0.5}
                            value={activeProject.trimStartSec}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              updateActiveProject({
                                trimStartSec: val,
                                trimEndSec: Math.max(val + 1, activeProject.trimEndSec),
                              });
                            }}
                            className="w-full"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] text-[#5E5E66]">Fin (s)</label>
                          <input
                            type="range"
                            min={1}
                            max={Math.max(1, activeProject.durationSeconds)}
                            step={0.5}
                            value={activeProject.trimEndSec || activeProject.durationSeconds}
                            onChange={(e) =>
                              updateActiveProject({
                                trimEndSec: Math.max(
                                  activeProject.trimStartSec + 1,
                                  Number(e.target.value)
                                ),
                              })
                            }
                            className="w-full"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Formato de salida */}
                  <div className="space-y-1.5">
                    <span className="font-body text-[12px] font-semibold text-[#121214]">
                      Formato de salida
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['9:16', '16:9', '1:1'] as const).map((aspect) => (
                        <button
                          key={aspect}
                          type="button"
                          aria-pressed={activeProject.outputAspect === aspect}
                          onClick={() => updateActiveProject({ outputAspect: aspect })}
                          className={`py-2 rounded-lg text-[12px] font-semibold border ${
                            activeProject.outputAspect === aspect
                              ? 'bg-[#121214] text-white border-[#121214]'
                              : 'bg-[#F7F7F8] text-[#121214] border-[#E4E4E7]'
                          }`}
                        >
                          {aspect}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Pista de audio / Voz en off importada */}
                  <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-[12.5px] font-bold text-[#121214]">
                        Pista de voz en off y mezcla de audio
                      </span>
                      <label className="px-2.5 py-1 rounded-lg bg-white border border-[#E4E4E7] text-[11.5px] font-semibold cursor-pointer">
                        Importar audio propio
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={handleVoiceoverFileSelected}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    {voiceoverObjectUrl && (
                      <div className="space-y-1">
                        <p className="text-[11.5px] text-[#52525B]">
                          Audio importado: {activeProject.voiceoverFileName}
                        </p>
                        <audio controls src={voiceoverObjectUrl} className="w-full h-9" />
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-[#5E5E66]">
                          Volumen original ({activeProject.originalVolume}%)
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={activeProject.originalVolume}
                          onChange={(e) =>
                            updateActiveProject({ originalVolume: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-[#5E5E66]">
                          Volumen voz en off ({activeProject.voiceoverVolume}%)
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={activeProject.voiceoverVolume}
                          onChange={(e) =>
                            updateActiveProject({ voiceoverVolume: Number(e.target.value) })
                          }
                          className="w-full"
                        />
                      </div>
                    </div>
                  </div>

                  {serverError && (
                    <p role="alert" className="rounded-xl bg-[#FEF2F2] text-[#991B1B] p-2.5 text-[12px] font-semibold">
                      {serverError}
                    </p>
                  )}

                  {serverJob && (
                    <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 space-y-1.5 text-[12px]">
                      <p className="font-headline font-bold text-[#121214]">
                        Resultado del Gateway ({serverJob.stage})
                      </p>
                      {serverJob.insights?.summary && (
                        <p className="text-[#52525B]">{serverJob.insights.summary}</p>
                      )}
                      {serverJob.processedSignedUrl && (
                        <a
                          href={serverJob.processedSignedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block font-semibold text-[#BE1F23] underline"
                        >
                          Abrir MP4 procesado (enlace temporal R2)
                        </a>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      disabled={serverProcessing || !activeProject.mediaBlobKey}
                      onClick={handleProcessBlobOnGateway}
                      className="w-full py-2.5 rounded-xl bg-[#BE1F23] text-white text-[13px] font-semibold disabled:opacity-50"
                    >
                      {serverProcessing
                        ? 'Procesando (R2 + FFmpeg + Groq + IA)...'
                        : 'Procesar en servidor (FFmpeg + Groq + IA)'}
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkPrepared}
                      className="w-full py-2.5 rounded-xl bg-[#121214] text-white text-[13px] font-semibold"
                    >
                      Guardar borrador local
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'subtitulos' && activeProject && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3">
                <div>
                  <p className="font-headline text-[13.5px] font-bold text-[#121214]">
                    Incluir subtítulos en el proyecto
                  </p>
                  <p className="font-body text-[11.5px] text-[#5E5E66]">
                    Usa transcripción automática con Groq al procesar en el Gateway, o importa/edita segmentos SRT aquí.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={activeProject.subtitlesEnabled}
                  onClick={() =>
                    updateActiveProject({ subtitlesEnabled: !activeProject.subtitlesEnabled })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                    activeProject.subtitlesEnabled ? 'bg-[#FF4D5A]' : 'bg-[#D4D4D8]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                      activeProject.subtitlesEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="px-3 py-2 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[12px] font-semibold cursor-pointer">
                  Importar archivo .srt
                  <input
                    type="file"
                    accept=".srt,text/plain"
                    onChange={handleImportSrt}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleDownloadSrt}
                  className="px-3 py-2 rounded-xl bg-[#121214] text-white text-[12px] font-semibold"
                >
                  Descargar .srt válido
                </button>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] bg-white p-3 space-y-2">
                <p className="font-headline text-[12.5px] font-bold text-[#121214]">
                  Agregar segmento de subtítulo
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={newSegStart}
                    onChange={(e) => setNewSegStart(e.target.value)}
                    placeholder="Inicio (s)"
                    className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12px]"
                  />
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={newSegEnd}
                    onChange={(e) => setNewSegEnd(e.target.value)}
                    placeholder="Fin (s)"
                    className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12px]"
                  />
                </div>
                <input
                  type="text"
                  value={newSegText}
                  onChange={(e) => setNewSegText(e.target.value)}
                  placeholder="Texto del subtítulo..."
                  className="w-full rounded-lg border border-[#E4E4E7] bg-[#F7F7F8] px-2.5 py-1.5 text-[12.5px]"
                />
                <button
                  type="button"
                  onClick={handleAddSubtitleSegment}
                  className="w-full py-2 rounded-lg bg-[#FF4D5A] text-white text-[12px] font-semibold"
                >
                  Añadir segmento
                </button>
              </div>

              <div className="space-y-1.5">
                {activeProject.subtitleSegments.map((seg) => (
                  <div
                    key={seg.id}
                    className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-2.5 flex items-start justify-between gap-2"
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      <span className="font-mono text-[11px] text-[#5E5E66]">
                        {seg.startSec}s → {seg.endSec}s
                      </span>
                      <input
                        type="text"
                        value={seg.text}
                        onChange={(e) => {
                          const updated = activeProject.subtitleSegments.map((item) =>
                            item.id === seg.id ? { ...item, text: e.target.value } : item
                          );
                          updateActiveProject({ subtitleSegments: updated });
                        }}
                        className="w-full rounded border border-[#E4E4E7] bg-white px-2 py-1 text-[12px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveProject({
                          subtitleSegments: activeProject.subtitleSegments.filter(
                            (item) => item.id !== seg.id
                          ),
                        })
                      }
                      className="text-[11px] font-semibold text-[#DC2626]"
                    >
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'publicacion' && activeProject && (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 text-[12px] text-[#52525B]">
                Revisión de publicación. {b3.render ? 'Renderizado privado en servidor activo (FFmpeg + R2).' : 'Procesa el video desde la pestaña Carga o Edición para generar la versión final con subtítulos.'}{' '}
                Verifica los derechos antes de guardar tu configuración de destinos.
              </div>

              <div className="space-y-2">
                <label className="block font-body text-[12px] font-semibold text-[#121214]">
                  Perfil asociado en Diezd10
                </label>
                <select
                  value={activeProject.associatedProfileId}
                  onChange={(e) =>
                    updateActiveProject({ associatedProfileId: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[13px]"
                >
                  {DISCOVERY_PLACES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>

                <label className="block font-body text-[12px] font-semibold text-[#121214]">
                  Etiquetas (separadas por coma)
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => {
                    setTagsInput(e.target.value);
                    updateActiveProject({
                      tags: e.target.value
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean),
                    });
                  }}
                  placeholder="guanajuato, accesible, terraza"
                  className="w-full rounded-xl border border-[#E4E4E7] bg-[#F7F7F8] px-3 py-2 text-[12.5px]"
                />
              </div>

              <div className="space-y-1.5">
                <p className="font-headline text-[13px] font-bold text-[#121214]">
                  Destinos previstos (sin conexión automática)
                </p>
                {DESTINATION_OPTIONS.map((dest) => {
                  const checked = activeProject.publishDestinations.includes(dest.id);
                  return (
                    <label
                      key={dest.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#E4E4E7] bg-white text-[12.5px] cursor-pointer"
                    >
                      <span className="font-medium text-[#121214]">{dest.label}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? activeProject.publishDestinations.filter((d) => d !== dest.id)
                            : [...activeProject.publishDestinations, dest.id];
                          updateActiveProject({ publishDestinations: next });
                        }}
                      />
                    </label>
                  );
                })}
              </div>

              <label className="flex items-start gap-2 rounded-xl border border-[#E4E4E7] bg-[#FFF0F1]/50 p-3 text-[12px] text-[#121214] cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeProject.rightsAuthorized}
                  onChange={(e) =>
                    updateActiveProject({ rightsAuthorized: e.target.checked })
                  }
                  className="mt-0.5"
                />
                <span>
                  Confirmo que cuento con los derechos y autorización de imagen/audio del material seleccionado.
                </span>
              </label>

              <button
                type="button"
                onClick={handleSavePublishConfig}
                className="w-full py-3 rounded-xl bg-[#BE1F23] text-white text-[13.5px] font-semibold hover:bg-[#FF4D5A]"
              >
                Guardar revisión de publicación
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

