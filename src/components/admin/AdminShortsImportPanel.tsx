import { PrivateAdminImport } from './PrivateAdminImport';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AdminContentRow,
  createAdminImport,
  getAdminContent,
  reviewAdminContent,
} from '../../services/adminApiService';
import {
  AdminImportStatus,
  AdminShortsImportItem,
  createAdminImportDraft,
  extractYouTubeVideoId,
  fetchPublishedYouTubeIdsFromFeed,
  loadAdminImportQueue,
  PIPELINE_STAGES,
  saveAdminImportQueue,
} from '../../services/adminShortsImportService';

interface AdminShortsImportPanelProps {
  onAuditNotice: (msg: string) => void;
}

const STATUS_META: Record<
  AdminImportStatus,
  { label: string; bg: string; text: string }
> = {
  pendiente_backend: {
    label: 'Pendiente de endpoint n8n / Admin',
    bg: 'bg-[#FEF6E6]',
    text: 'text-[#92400E]',
  },
  pendiente_revision: {
    label: 'Pendiente de revisión editorial',
    bg: 'bg-[#FFF0F1]',
    text: 'text-[#BE1F23]',
  },
  aprobado: {
    label: 'Aprobado localmente (listo para publicar)',
    bg: 'bg-[#EAF7F0]',
    text: 'text-[#065F46]',
  },
  rechazado: {
    label: 'Rechazado',
    bg: 'bg-[#FEF2F2]',
    text: 'text-[#991B1B]',
  },
  en_feed_real: {
    label: 'Publicado en feed real',
    bg: 'bg-[#ECFDF5]',
    text: 'text-[#065F46]',
  },
};

export const AdminShortsImportPanel: React.FC<AdminShortsImportPanelProps> = ({
  onAuditNotice,
}) => {
  const [queue, setQueue] = useState<AdminShortsImportItem[]>(() => loadAdminImportQueue());
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [city, setCity] = useState('Guanajuato, Gto.');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | AdminImportStatus>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Partial<AdminShortsImportItem>>({});
  const [activePlayerId, setActivePlayerId] = useState<string | null>(null);
  const [rejectReasonMap, setRejectReasonMap] = useState<Record<string, string>>({});

  const [publishedFeedMap, setPublishedFeedMap] = useState<
    Record<string, { placeId: string; title: string }>
  >({});
  const [feedCheckState, setFeedCheckState] = useState<'loading' | 'ready' | 'unavailable'>(
    'loading'
  );
  const [submittingBackend, setSubmittingBackend] = useState(false);
  const [remoteContent, setRemoteContent] = useState<AdminContentRow[]>([]);
  const [remoteContentStatus, setRemoteContentStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const [reviewingContentId, setReviewingContentId] = useState<string | null>(null);

  const loadRemoteContent = useCallback(async () => {
    setRemoteContentStatus('loading');
    const res = await getAdminContent();
    if (res.ok && res.data) {
      setRemoteContent(res.data.content || []);
      setRemoteContentStatus('ready');
    } else {
      setRemoteContentStatus('error');
    }
  }, []);

  useEffect(() => {
    saveAdminImportQueue(queue);
  }, [queue]);

  useEffect(() => {
    let active = true;
    fetchPublishedYouTubeIdsFromFeed().then((res) => {
      if (!active) return;
      if (res.ok) {
        setPublishedFeedMap(res.publishedByYoutubeId);
        setFeedCheckState('ready');
      } else {
        setFeedCheckState('unavailable');
      }
    });
    void loadRemoteContent();
    return () => {
      active = false;
    };
  }, [loadRemoteContent]);

  const detectedPreviewId = useMemo(() => extractYouTubeVideoId(youtubeUrl), [youtubeUrl]);

  const handleRemoteReview = async (
    contentId: string,
    decision: 'approve' | 'publish' | 'reject' | 'draft'
  ) => {
    setReviewingContentId(contentId);
    const res = await reviewAdminContent(
      contentId,
      decision,
      rejectReasonMap[contentId]?.trim() || undefined
    );
    setReviewingContentId(null);
    if (!res.ok || !res.data) {
      onAuditNotice(res.error?.message || 'No se pudo actualizar el estado en Supabase.');
      return;
    }
    setRemoteContent((prev) =>
      prev.map((row) =>
        row.id === contentId
          ? { ...row, status: res.data!.status, visibility: res.data!.visibility }
          : row
      )
    );
    onAuditNotice(`Contenido ${contentId.slice(0, 8)} actualizado a "${res.data.status}".`);
  };

  const handleSubmitImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const created = createAdminImportDraft({
      youtubeUrl,
      city,
      additionalInstructions,
    });
    if (!created.ok || !created.item) {
      setFormError(created.message || 'No se pudo preparar la importación.');
      return;
    }

    setSubmittingBackend(true);
    const backendRes = await createAdminImport({
      youtubeUrl: created.item.youtubeUrl,
      city: created.item.city,
      requestId: crypto.randomUUID(),
    });
    setSubmittingBackend(false);

    const alreadyInFeed = publishedFeedMap[created.item.youtubeId];
    const nextItem: AdminShortsImportItem = alreadyInFeed
      ? {
          ...created.item,
          placeName: alreadyInFeed.title,
          status: 'en_feed_real',
          pipelineStage: 'publicado',
        }
      : {
          ...created.item,
          status: backendRes.ok ? 'pendiente_revision' : 'pendiente_backend',
          pipelineStage: backendRes.ok ? 'revision_editorial' : created.item.pipelineStage,
        };

    setQueue((prev) => [nextItem, ...prev]);
    setYoutubeUrl('');
    setAdditionalInstructions('');
    setEditingId(nextItem.id);
    setEditDraft(nextItem);
    if (backendRes.ok && backendRes.data) {
      onAuditNotice(
        `Short ${nextItem.youtubeId} enviado a cola de importación (${backendRes.data.jobId.slice(0, 8)} · ${backendRes.data.status}).`
      );
      void loadRemoteContent();
    } else {
      onAuditNotice(
        backendRes.error?.message
          ? `Guardado en bandeja local (${backendRes.error.message}).`
          : `Short ${nextItem.youtubeId} registrado en bandeja local.`
      );
    }
  };

  const handleStartEdit = (item: AdminShortsImportItem) => {
    setEditingId(item.id);
    setEditDraft({
      placeName: item.placeName,
      category: item.category,
      description: item.description,
      address: item.address,
      postalCode: item.postalCode,
      phone: item.phone,
      website: item.website,
      city: item.city,
    });
  };

  const handleSaveEdit = (id: string) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              placeName: editDraft.placeName?.trim() ?? item.placeName,
              category: editDraft.category?.trim() || item.category,
              description: editDraft.description?.trim() ?? item.description,
              address: editDraft.address?.trim() ?? item.address,
              postalCode: editDraft.postalCode?.trim() ?? item.postalCode,
              phone: editDraft.phone?.trim() ?? item.phone,
              website: editDraft.website?.trim() ?? item.website,
              city: editDraft.city?.trim() || item.city,
              status:
                item.status === 'pendiente_backend'
                  ? 'pendiente_revision'
                  : item.status,
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
    setEditingId(null);
    onAuditNotice('Ficha editorial actualizada en la bandeja de revisión.');
  };

  const handleApproveItem = (id: string) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'aprobado',
              pipelineStage: 'revision_editorial',
              rejectionReason: undefined,
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
    onAuditNotice(
      'Ficha aprobada en revisión local. Requiere endpoint administrativo del Gateway para publicar en Supabase.'
    );
  };

  const handleRejectItem = (id: string) => {
    const reason = (rejectReasonMap[id] || '').trim() || 'Requiere revisión de datos o derechos.';
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'rechazado',
              rejectionReason: reason,
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
    onAuditNotice('Elemento marcado como rechazado en la bandeja editorial.');
  };

  const handleReprocessItem = (id: string) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'pendiente_backend',
              pipelineStage: 'transcripcion_gemini',
              rejectionReason: undefined,
              updatedAt: new Date().toISOString(),
            }
          : item
      )
    );
    onAuditNotice(
      'Marcado para reproceso en pipeline n8n (pendiente de conectar webhook en Gateway).'
    );
  };

  const handleRemoveDraft = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
    onAuditNotice('Borrador eliminado de la bandeja local.');
  };

  const filteredQueue = useMemo(() => {
    if (statusFilter === 'all') return queue;
    return queue.filter((item) => item.status === statusFilter);
  }, [queue, statusFilter]);

  return (
    <div className="space-y-5">
      <PrivateAdminImport />
      <div className="rounded-[16px] border border-[#E8E8EC] bg-white p-4 flex flex-wrap items-start justify-between gap-3 shadow-sm">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#24965B]" aria-hidden="true">
              hub
            </span>
            <h2 className="text-[14px] font-bold text-[#202024]">
              Ingesta automática (WF26 n8n + Groq + OpenRouter + Supabase)
            </h2>
          </div>
          <p className="text-[12.5px] text-[#72727A] leading-relaxed">
            Envía enlaces de YouTube Shorts a <code>POST /api/admin/imports</code>, valida coincidencias contra <code>GET /api/feed</code> y publica o rechaza piezas directamente en Supabase vía <code>POST /api/admin/content/:id/review</code>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold shrink-0 ${
              feedCheckState === 'ready'
                ? 'bg-[#EAF7F0] text-[#065F46]'
                : 'bg-white border border-[#E8E8EC] text-[#72727A]'
            }`}
          >
            {feedCheckState === 'ready'
              ? `Feed conectado (${Object.keys(publishedFeedMap).length})`
              : feedCheckState === 'loading'
                ? 'Consultando /api/feed…'
                : 'Feed sin conexión'}
          </span>
          <span
            className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold shrink-0 ${
              remoteContentStatus === 'ready'
                ? 'bg-[#EAF7F0] text-[#065F46]'
                : 'bg-[#FFF0F1] text-[#BE1F23]'
            }`}
          >
            {remoteContentStatus === 'ready'
              ? `Supabase contenido (${remoteContent.length})`
              : remoteContentStatus === 'loading'
                ? 'Cargando /api/admin/content…'
                : 'Pendiente env Admin'}
          </span>
        </div>
      </div>

      {/* Formulario de importación de YouTube Shorts */}
      <section
        aria-label="Importar YouTube Short"
        className="bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm space-y-4"
      >
        <div>
          <h3 className="text-[16px] font-bold text-[#202024]">
            Importar contenido desde YouTube Shorts
          </h3>
          <p className="text-[12.5px] text-[#72727A] mt-0.5">
            Flujo de 5 etapas: transcripción Gemini, investigación Exa, estructuración de ficha, revisión editorial y publicación.
          </p>
        </div>

        <form onSubmit={handleSubmitImport} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 space-y-3">
            <label className="block">
              <span className="block text-[12px] font-semibold text-[#202024] mb-1">
                Enlace de YouTube Shorts
              </span>
              <input
                type="url"
                required
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/shorts/rQE1R1DkdRY"
                className="w-full rounded-xl border border-[#E8E8EC] bg-[#F7F7F8] px-3.5 py-2.5 text-[13px] text-[#202024] focus:outline-none focus:border-[#FF4D5A]"
              />
            </label>

            <label className="block">
              <span className="block text-[12px] font-semibold text-[#202024] mb-1">
                Ciudad
              </span>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Guanajuato, Gto."
                className="w-full rounded-xl border border-[#E8E8EC] bg-[#F7F7F8] px-3.5 py-2.5 text-[13px] text-[#202024] focus:outline-none focus:border-[#FF4D5A]"
              />
            </label>

            <label className="block">
              <span className="block text-[12px] font-semibold text-[#202024] mb-1">
                Instrucciones adicionales (opcional)
              </span>
              <textarea
                rows={3}
                value={additionalInstructions}
                onChange={(e) => setAdditionalInstructions(e.target.value)}
                placeholder="Ej. Confirmar si cuenta con rampa de acceso y sanitario adaptado; enfatizar horarios de fin de semana."
                className="w-full rounded-xl border border-[#E8E8EC] bg-[#F7F7F8] px-3.5 py-2 text-[13px] text-[#202024] focus:outline-none focus:border-[#FF4D5A]"
              />
            </label>

            {formError && (
              <p role="alert" className="text-[12.5px] font-semibold text-[#BE1F23]">
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submittingBackend}
              className="px-4 py-2.5 rounded-xl bg-[#FF4D5A] hover:bg-[#BE1F23] disabled:opacity-50 text-white text-[13px] font-semibold transition-colors"
            >
              {submittingBackend ? 'Enviando a Gateway…' : 'Enviar a revisión e importación'}
            </button>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-[#E8E8EC] bg-[#F7F7F8] p-4 flex flex-col justify-between gap-3">
            {detectedPreviewId ? (
              <div className="flex items-start gap-3.5">
                <img
                  src={`https://i.ytimg.com/vi/${detectedPreviewId}/hqdefault.jpg`}
                  alt={`Vista previa ${detectedPreviewId}`}
                  className="w-24 aspect-[9/16] rounded-xl object-cover bg-[#121214] border border-[#E8E8EC] shrink-0"
                />
                <div className="min-w-0 space-y-1.5">
                  <span className="inline-flex px-2 py-0.5 rounded bg-[#EAF7F0] text-[#065F46] font-mono text-[10.5px] font-semibold">
                    YouTube ID: {detectedPreviewId}
                  </span>
                  <p className="text-[13px] font-semibold text-[#202024]">
                    Video detectado listo para encolar
                  </p>
                  {publishedFeedMap[detectedPreviewId] ? (
                    <p className="text-[12px] text-[#065F46]">
                      Ya publicado en feed real como:{' '}
                      <strong>{publishedFeedMap[detectedPreviewId].title}</strong>
                    </p>
                  ) : (
                    <p className="text-[12px] text-[#72727A]">
                      No aparece aún en el primer lote de <code>GET /api/feed</code>.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-center py-8 text-[#72727A] gap-2">
                <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
                  smart_display
                </span>
                <p className="text-[12.5px] max-w-xs">
                  Pega un enlace de YouTube Shorts para validar el identificador y previsualizar el video antes de procesarlo.
                </p>
              </div>
            )}

            <div className="border-t border-[#E8E8EC] pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#72727A] mb-1.5">
                Etapas del flujo automatizado
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PIPELINE_STAGES.map((stage) => (
                  <span
                    key={stage.id}
                    className="px-2 py-1 rounded-lg bg-white border border-[#E8E8EC] text-[11px] text-[#202024]"
                  >
                    {stage.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </form>
      </section>

      {/* Bandeja de revisión editorial */}
      <section
        aria-label="Bandeja de revisión de contenido importado"
        className="bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-bold text-[#202024]">
              Bandeja de revisión editorial ({filteredQueue.length})
            </h3>
            <p className="text-[12.5px] text-[#72727A]">
              Revisa video, metadatos del establecimiento, accesibilidad y hallazgos antes de aprobar o reprocesar.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'pendiente_backend', label: 'En espera backend' },
                { id: 'pendiente_revision', label: 'Por revisar' },
                { id: 'aprobado', label: 'Aprobados' },
                { id: 'rechazado', label: 'Rechazados' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors ${
                  statusFilter === f.id
                    ? 'bg-[#121214] text-white border-[#121214]'
                    : 'bg-[#F7F7F8] text-[#52525B] border-[#E8E8EC] hover:border-[#FF4D5A]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredQueue.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D4D4D8] bg-[#F7F7F8] p-8 text-center space-y-1.5">
            <p className="text-[14px] font-semibold text-[#202024]">
              No hay importaciones en esta vista
            </p>
            <p className="text-[12.5px] text-[#72727A]">
              Agrega un enlace de YouTube Shorts arriba para preparar y revisar su ficha editorial.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredQueue.map((item) => {
              const liveMatch = publishedFeedMap[item.youtubeId];
              const badge = STATUS_META[liveMatch ? 'en_feed_real' : item.status];
              const isEditing = editingId === item.id;
              const isPlayerOpen = activePlayerId === item.id;

              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#E8E8EC] bg-[#FAFAFB] p-4 grid grid-cols-1 lg:grid-cols-12 gap-4"
                >
                  {/* Preview de YouTube */}
                  <div className="lg:col-span-3 flex flex-col gap-2">
                    <div className="w-full max-w-[200px] aspect-[9/16] rounded-xl overflow-hidden bg-[#121214] border border-[#E8E8EC] relative mx-auto lg:mx-0">
                      {isPlayerOpen ? (
                        <iframe
                          title={`Short ${item.youtubeId}`}
                          src={`https://www.youtube.com/embed/${item.youtubeId}?rel=0`}
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                        />
                      ) : (
                        <>
                          <img
                            src={`https://i.ytimg.com/vi/${item.youtubeId}/hqdefault.jpg`}
                            alt={item.placeName || item.youtubeId}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setActivePlayerId(item.id)}
                            className="absolute inset-0 flex items-center justify-center bg-black/35 text-white hover:bg-black/20 transition-colors"
                            aria-label="Reproducir Short en vista previa"
                          >
                            <span className="material-symbols-outlined text-[42px]">
                              play_circle
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                    <a
                      href={item.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11.5px] font-semibold text-[#BE1F23] hover:underline text-center lg:text-left"
                    >
                      Abrir en YouTube ({item.youtubeId})
                    </a>
                  </div>

                  {/* Metadatos, accesibilidad y acciones */}
                  <div className="lg:col-span-9 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-[16px] font-bold text-[#202024]">
                            {item.placeName || `Establecimiento pendiente (${item.youtubeId})`}
                          </h4>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badge.bg} ${badge.text}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="text-[12px] text-[#72727A] mt-0.5">
                          {item.category} · {item.city}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveDraft(item.id)}
                        className="text-[11.5px] font-semibold text-[#72727A] hover:text-[#BE1F23]"
                      >
                        Quitar de bandeja
                      </button>
                    </div>

                    {isEditing ? (
                      <div className="rounded-xl bg-white border border-[#E8E8EC] p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="text-[11.5px] font-semibold text-[#202024]">
                          Nombre del establecimiento
                          <input
                            type="text"
                            value={editDraft.placeName ?? ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, placeName: e.target.value }))
                            }
                            className="mt-1 w-full rounded-lg border border-[#E8E8EC] px-2.5 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11.5px] font-semibold text-[#202024]">
                          Categoría
                          <input
                            type="text"
                            value={editDraft.category ?? ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, category: e.target.value }))
                            }
                            className="mt-1 w-full rounded-lg border border-[#E8E8EC] px-2.5 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="sm:col-span-2 text-[11.5px] font-semibold text-[#202024]">
                          Descripción editorial
                          <textarea
                            rows={2}
                            value={editDraft.description ?? ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, description: e.target.value }))
                            }
                            className="mt-1 w-full rounded-lg border border-[#E8E8EC] px-2.5 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11.5px] font-semibold text-[#202024]">
                          Dirección
                          <input
                            type="text"
                            value={editDraft.address ?? ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, address: e.target.value }))
                            }
                            className="mt-1 w-full rounded-lg border border-[#E8E8EC] px-2.5 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11.5px] font-semibold text-[#202024]">
                          Código postal
                          <input
                            type="text"
                            value={editDraft.postalCode ?? ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, postalCode: e.target.value }))
                            }
                            className="mt-1 w-full rounded-lg border border-[#E8E8EC] px-2.5 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11.5px] font-semibold text-[#202024]">
                          Teléfono
                          <input
                            type="text"
                            value={editDraft.phone ?? ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, phone: e.target.value }))
                            }
                            className="mt-1 w-full rounded-lg border border-[#E8E8EC] px-2.5 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <label className="text-[11.5px] font-semibold text-[#202024]">
                          Sitio web
                          <input
                            type="url"
                            value={editDraft.website ?? ''}
                            onChange={(e) =>
                              setEditDraft((d) => ({ ...d, website: e.target.value }))
                            }
                            className="mt-1 w-full rounded-lg border border-[#E8E8EC] px-2.5 py-1.5 text-[12.5px]"
                          />
                        </label>
                        <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(item.id)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
                          >
                            Guardar cambios
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-lg border border-[#E8E8EC] text-[#52525B] text-[12px] font-semibold"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-white border border-[#E8E8EC] p-3.5 space-y-2 text-[12.5px]">
                        <p className="text-[#202024]">
                          {item.description || 'Descripción pendiente de extracción automática (Gemini / Exa).'}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[12px] text-[#52525B]">
                          <p>
                            <strong>Dirección:</strong> {item.address || 'Por confirmar'}
                            {item.postalCode ? ` · CP ${item.postalCode}` : ''}
                          </p>
                          <p>
                            <strong>Teléfono:</strong> {item.phone || 'Por confirmar'}
                          </p>
                          <p className="sm:col-span-2">
                            <strong>Sitio web:</strong> {item.website || 'Por confirmar'}
                          </p>
                        </div>
                        <div className="pt-1 border-t border-[#E8E8EC]">
                          <p className="text-[11.5px] font-semibold text-[#202024]">
                            Accesibilidad y hallazgos de investigación
                          </p>
                          {item.accessibilityTraits.length > 0 ? (
                            <ul className="mt-1 space-y-1 text-[12px] text-[#52525B]">
                              {item.accessibilityTraits.map((t, idx) => (
                                <li key={idx}>
                                  · {t.label}: {t.summary} ({t.status})
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-[12px] text-[#72727A] mt-0.5">
                              Sin hallazgos automáticos aún; completa manualmente o espera respuesta del flujo n8n.
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {item.rejectionReason && (
                      <p className="text-[12px] font-semibold text-[#991B1B] bg-[#FEF2F2] rounded-lg px-3 py-1.5">
                        Motivo de rechazo: {item.rejectionReason}
                      </p>
                    )}

                    {/* Controles editoriales */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(item)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#E8E8EC] hover:border-[#121214] text-[12px] font-semibold text-[#202024]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveItem(item.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#24965B] hover:opacity-90 text-white text-[12px] font-semibold"
                      >
                        Aprobar
                      </button>
                      <input
                        type="text"
                        value={rejectReasonMap[item.id] ?? ''}
                        onChange={(e) =>
                          setRejectReasonMap((m) => ({ ...m, [item.id]: e.target.value }))
                        }
                        placeholder="Motivo de rechazo (opcional)"
                        aria-label="Motivo de rechazo"
                        className="rounded-lg border border-[#E8E8EC] bg-white px-2.5 py-1.5 text-[12px] w-48"
                      />
                      <button
                        type="button"
                        onClick={() => handleRejectItem(item.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[12px] font-semibold hover:bg-[#FEE2E2]"
                      >
                        Rechazar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReprocessItem(item.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#F7F7F8] border border-[#E8E8EC] text-[#52525B] text-[12px] font-semibold hover:text-[#121214]"
                      >
                        Reprocesar
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Contenido real en Supabase para revisión y publicación */}
      <section
        aria-label="Contenido real en Supabase"
        className="bg-white rounded-[16px] p-6 border border-[#E8E8EC] shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[16px] font-bold text-[#202024]">
              Catálogo editorial en Supabase ({remoteContent.length})
            </h3>
            <p className="text-[12.5px] text-[#72727A]">
              Aprueba, publica al feed público, pasa a borrador o rechaza piezas directamente en base de datos.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadRemoteContent()}
            className="px-3 py-1.5 rounded-lg border border-[#E8E8EC] bg-[#F7F7F8] text-[12px] font-semibold text-[#202024] hover:border-[#FF4D5A]"
          >
            Actualizar lista
          </button>
        </div>

        {remoteContent.length === 0 ? (
          <p className="text-[12.5px] text-[#72727A]">
            {remoteContentStatus === 'error'
              ? 'Sin acceso a /api/admin/content (requiere sesión Superadmin y variables de servidor activas).'
              : 'No hay elementos en content_items todavía.'}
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
                  <th className="py-2 pl-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E8EC]">
                {remoteContent.slice(0, 30).map((row) => (
                  <tr key={row.id} className="hover:bg-[#F7F7F8]/60">
                    <td className="py-2.5 pr-3 font-semibold text-[#202024]">{row.title}</td>
                    <td className="py-2.5 px-3 text-[#72727A]">{row.kind}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{row.status}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{row.visibility}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{row.rights_status}</td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        disabled={reviewingContentId === row.id}
                        onClick={() => void handleRemoteReview(row.id, 'approve')}
                        className="px-2.5 py-1 rounded bg-[#EAF7F0] text-[#065F46] font-semibold hover:opacity-80 disabled:opacity-40"
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        disabled={reviewingContentId === row.id}
                        onClick={() => void handleRemoteReview(row.id, 'publish')}
                        className="px-2.5 py-1 rounded bg-[#24965B] text-white font-semibold hover:opacity-90 disabled:opacity-40"
                      >
                        Publicar
                      </button>
                      <button
                        type="button"
                        disabled={reviewingContentId === row.id}
                        onClick={() => void handleRemoteReview(row.id, 'reject')}
                        className="px-2.5 py-1 rounded bg-[#FEF2F2] text-[#991B1B] font-semibold hover:bg-[#FEE2E2] disabled:opacity-40"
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
      </section>
    </div>
  );
};
