import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { gatewayRequest } from '../../services/gatewayClient';
import { YouTubePlayerLifecycleState } from '../../hooks/useYouTubePlayer';
import { D10MediaPlayer } from '../media/D10MediaPlayer';

interface ReviewVideoItem {
  id: string;
  placeName: string;
  municipality: string;
  youtubeId: string;
  youtubeUrl: string;
  publishedInPublicFeed?: boolean;
}

interface PlaybackCheckRecord {
  lifecycle: YouTubePlayerLifecycleState;
  errorCode?: number;
  verifiedPlayable: boolean;
  checkedAt?: string;
}

const YOUTUBE_ERROR_LABELS: Record<number, string> = {
  2: 'Código 2 · Parámetro o ID inválido',
  5: 'Código 5 · Error de reproductor HTML5',
  100: 'Código 100 · Video no encontrado o privado',
  101: 'Código 101 · Reproducción embebida restringida por el propietario',
  150: 'Código 150 · Reproducción embebida restringida en terceros',
  153: 'Código 153 · Error de configuración / Referrer del embed',
  [-1]: 'Error inesperado del reproductor',
};

interface VideoReviewViewProps {
  onExitReview?: () => void;
}

export const VideoReviewView: React.FC<VideoReviewViewProps> = ({ onExitReview }) => {
  const initialKey = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('key') || '';
  }, []);

  const [accessKey, setAccessKey] = useState(initialKey);
  const [keyInput, setKeyInput] = useState(initialKey);
  const [items, setItems] = useState<ReviewVideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [checksById, setChecksById] = useState<Record<string, PlaybackCheckRecord>>({});
  const [editorialApprovedIds, setEditorialApprovedIds] = useState<Record<string, boolean>>({});
  const [copiedSummary, setCopiedSummary] = useState(false);

  const fetchCatalog = useCallback(async (keyToUse: string) => {
    setLoading(true);
    setErrorCode(null);
    setErrorMessage(null);
    const qs = keyToUse.trim() ? `?key=${encodeURIComponent(keyToUse.trim())}` : '';
    const res = await gatewayRequest<{ items: ReviewVideoItem[] }>(
      `/api/review-videos${qs}`,
      { skipAuth: true }
    );
    setLoading(false);

    if (!res.ok || !res.data) {
      setErrorCode(res.error?.code || 'ERROR');
      setErrorMessage(
        res.error?.message || 'No se pudo cargar la lista de revisión de videos.'
      );
      return;
    }

    setItems(res.data.items || []);
    setActiveId((prev) => prev || res.data?.items?.[0]?.id || null);
  }, []);

  useEffect(() => {
    void fetchCatalog(accessKey);
  }, [accessKey, fetchCatalog]);

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeId) || items[0] || null,
    [items, activeId]
  );

  const updateCheck = useCallback(
    (itemId: string, patch: Partial<PlaybackCheckRecord>) => {
      setChecksById((prev) => {
        const current = prev[itemId] || {
          lifecycle: 'idle',
          verifiedPlayable: false,
        };
        return {
          ...prev,
          [itemId]: {
            ...current,
            ...patch,
          },
        };
      });
    },
    []
  );

  const toggleEditorialApproval = (itemId: string) => {
    setEditorialApprovedIds((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const approvedItems = items.filter((item) => editorialApprovedIds[item.id]);
  const playableCount = Object.values(checksById).filter((c) => c.verifiedPlayable).length;
  const erroredCount = Object.values(checksById).filter(
    (c) => c.lifecycle === 'error'
  ).length;

  const handleCopyApprovedList = () => {
    const lines = approvedItems.map(
      (i) =>
        `${i.youtubeId} | ${i.placeName} (${i.municipality}) | Playback: ${
          checksById[i.id]?.verifiedPlayable
            ? 'AVAILABLE'
            : checksById[i.id]?.errorCode
              ? `ERROR_${checksById[i.id]?.errorCode}`
              : 'NOT_TESTED'
        }`
    );
    if (navigator.clipboard && lines.length > 0) {
      navigator.clipboard.writeText(lines.join('\n')).catch(() => {});
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2200);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#121214] text-white flex flex-col">
      <header className="border-b border-white/10 px-4 lg:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-[#18181B]">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-headline text-[16px] font-extrabold tracking-tight">
              Diez<span className="text-[#FF4D5A]">d10</span>
            </span>
            <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10.5px] text-white/85">
              Revisión técnica &amp; editorial (?test_videos=1)
            </span>
          </div>
          <p className="font-body text-[12px] text-white/65 mt-0.5">
            Prueba real de YouTube IFrame API sobre los 15 borradores iniciales. Reproducir aquí no publica en el feed.
          </p>
        </div>

        {onExitReview && (
          <button
            type="button"
            onClick={onExitReview}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[12px] font-semibold text-white"
          >
            Volver al feed público
          </button>
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 lg:p-6 flex flex-col gap-5">
        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-[#18181B] p-8 flex flex-col items-center justify-center gap-3">
            <span className="w-8 h-8 rounded-full border-2 border-white/25 border-t-[#FF4D5A] animate-spin" />
            <p className="text-[13px] text-white/75">Cargando catálogo de revisión…</p>
          </div>
        ) : errorCode === 'REVIEW_KEY_REQUIRED' ? (
          <div className="max-w-md mx-auto w-full rounded-2xl border border-white/15 bg-[#18181B] p-5 space-y-3">
            <h1 className="font-headline text-[16px] font-bold">Clave de revisión requerida</h1>
            <p className="font-body text-[12.5px] text-white/75">
              {errorMessage}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAccessKey(keyInput);
              }}
              className="flex gap-2"
            >
              <input
                type="password"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="Clave D10_REVIEW_ACCESS_KEY"
                className="flex-1 rounded-xl bg-[#121214] border border-white/15 px-3 py-2 text-[13px] text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#FF4D5A] hover:bg-[#BE1F23] text-white text-[12.5px] font-semibold"
              >
                Abrir
              </button>
            </form>
          </div>
        ) : errorMessage ? (
          <div className="rounded-2xl border border-[#FF4D5A]/40 bg-[#18181B] p-6 text-center space-y-3">
            <p className="text-[14px] font-semibold text-white">{errorMessage}</p>
            <button
              type="button"
              onClick={() => void fetchCatalog(accessKey)}
              className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[12.5px] font-semibold"
            >
              Reintentar
            </button>
          </div>
        ) : (
          <>
            {/* Resumen superior */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-white/10 bg-[#18181B] p-3">
                <span className="font-mono text-[10.5px] text-white/60 uppercase">Total borradores</span>
                <p className="font-headline text-[22px] font-bold mt-0.5 tabular-nums">{items.length}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#18181B] p-3">
                <span className="font-mono text-[10.5px] text-[#34D399] uppercase">Reproducción OK</span>
                <p className="font-headline text-[22px] font-bold mt-0.5 text-[#34D399] tabular-nums">
                  {playableCount}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#18181B] p-3">
                <span className="font-mono text-[10.5px] text-[#FF4D5A] uppercase">Con error embed</span>
                <p className="font-headline text-[22px] font-bold mt-0.5 text-[#FF4D5A] tabular-nums">
                  {erroredCount}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#18181B] p-3">
                <span className="font-mono text-[10.5px] text-[#FBBF24] uppercase">Aprobación manual</span>
                <p className="font-headline text-[22px] font-bold mt-0.5 text-[#FBBF24] tabular-nums">
                  {approvedItems.length}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5 items-start">
              {/* Reproductor real aislado */}
              {activeItem && (
                <section className="rounded-2xl border border-white/15 bg-[#18181B] p-4 flex flex-col gap-3 lg:sticky lg:top-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-headline text-[16px] font-bold text-white truncate">
                        {activeItem.placeName}
                      </h2>
                      <p className="font-mono text-[11px] text-white/60">
                        {activeItem.municipality} · ID: {activeItem.youtubeId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-semibold hover:bg-white/20 shrink-0"
                    >
                      {muted ? 'Activar audio' : 'Silenciar'}
                    </button>
                  </div>

                  <div className="relative w-full aspect-[9/16] max-h-[460px] mx-auto rounded-xl overflow-hidden bg-black border border-white/10">
                    <D10MediaPlayer
                      key={activeItem.youtubeId}
                      source={{
                        id: activeItem.id,
                        provider: 'youtube',
                        youtubeId: activeItem.youtubeId,
                        videoUrl: activeItem.youtubeUrl,
                      }}
                      title={activeItem.placeName}
                      fallbackImage={`https://i.ytimg.com/vi/${activeItem.youtubeId}/hqdefault.jpg`}
                      active={true}
                      autoplay={true}
                      muted={muted}
                      onStateChange={(state) => {
                        updateCheck(activeItem.id, {
                          lifecycle: state,
                          verifiedPlayable:
                            state === 'playing' || state === 'ready'
                              ? true
                              : checksById[activeItem.id]?.verifiedPlayable || false,
                          checkedAt: new Date().toISOString(),
                        });
                      }}
                      onPlaying={() => {
                        updateCheck(activeItem.id, {
                          lifecycle: 'playing',
                          errorCode: undefined,
                          verifiedPlayable: true,
                          checkedAt: new Date().toISOString(),
                        });
                      }}
                      onError={(code) => {
                        updateCheck(activeItem.id, {
                          lifecycle: 'error',
                          errorCode: code,
                          verifiedPlayable: false,
                          checkedAt: new Date().toISOString(),
                        });
                      }}
                    />
                  </div>

                  <div className="rounded-xl bg-[#121214] border border-white/10 p-3 space-y-1.5 text-[12px]">
                    <p className="font-semibold text-white">
                      Estado técnico:{' '}
                      <span
                        className={
                          checksById[activeItem.id]?.lifecycle === 'error'
                            ? 'text-[#FF4D5A]'
                            : checksById[activeItem.id]?.verifiedPlayable
                              ? 'text-[#34D399]'
                              : 'text-white/75'
                        }
                      >
                        {checksById[activeItem.id]?.lifecycle === 'error'
                          ? YOUTUBE_ERROR_LABELS[checksById[activeItem.id]?.errorCode ?? -1] ||
                            `Error ${checksById[activeItem.id]?.errorCode ?? ''}`
                          : checksById[activeItem.id]?.verifiedPlayable
                            ? 'Reproducción verificada en iframe'
                            : checksById[activeItem.id]?.lifecycle || 'Pendiente de prueba'}
                      </span>
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <a
                        href={activeItem.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#FF4D5A] font-semibold hover:underline"
                      >
                        Abrir en YouTube ↗
                      </a>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(editorialApprovedIds[activeItem.id])}
                          onChange={() => toggleEditorialApproval(activeItem.id)}
                          className="accent-[#34D399]"
                        />
                        <span className="text-[12px] font-semibold text-white">
                          Autorización editorial
                        </span>
                      </label>
                    </div>
                  </div>
                </section>
              )}

              {/* Lista de los 15 videos */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline text-[15px] font-bold text-white">
                    Catálogo inicial (15 registros en borrador)
                  </h2>
                  {approvedItems.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyApprovedList}
                      className="px-3 py-1.5 rounded-lg bg-[#065F46] hover:bg-[#047857] text-white text-[11.5px] font-semibold"
                    >
                      {copiedSummary
                        ? 'Resumen copiado'
                        : `Copiar lista aprobada (${approvedItems.length})`}
                    </button>
                  )}
                </div>

                <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#18181B] overflow-hidden">
                  {items.map((item, idx) => {
                    const check = checksById[item.id];
                    const isSelected = activeItem?.id === item.id;
                    const approved = Boolean(editorialApprovedIds[item.id]);

                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                          isSelected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] text-white/45">
                              #{String(idx + 1).padStart(2, '0')}
                            </span>
                            <h3 className="font-headline text-[14px] font-bold text-white">
                              {item.placeName}
                            </h3>
                            {item.publishedInPublicFeed && (
                              <span className="px-1.5 py-0.5 rounded bg-[#065F46] text-white font-mono text-[10px]">
                                En feed público
                              </span>
                            )}
                          </div>

                          <p className="font-mono text-[11px] text-white/60 mt-0.5">
                            {item.municipality} · YouTube:{' '}
                            <a
                              href={item.youtubeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-white/85 underline"
                            >
                              {item.youtubeId}
                            </a>
                          </p>

                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            {check?.lifecycle === 'error' ? (
                              <span className="px-2 py-0.5 rounded bg-[#FF4D5A]/20 text-[#FF8A93] font-mono text-[10.5px]">
                                {YOUTUBE_ERROR_LABELS[check.errorCode ?? -1] ||
                                  `Error YouTube ${check.errorCode ?? ''}`}
                              </span>
                            ) : check?.verifiedPlayable ? (
                              <span className="px-2 py-0.5 rounded bg-[#065F46]/40 text-[#34D399] font-mono text-[10.5px]">
                                Reproducible en iframe
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-white/10 text-white/65 font-mono text-[10.5px]">
                                Sin probar
                              </span>
                            )}

                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10.5px] ${
                                approved
                                  ? 'bg-[#FBBF24]/20 text-[#FDE68A]'
                                  : 'bg-white/5 text-white/50'
                              }`}
                            >
                              {approved ? 'Uso editorial autorizado' : 'Derechos pendientes'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveId(item.id)}
                            className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold ${
                              isSelected
                                ? 'bg-[#FF4D5A] text-white'
                                : 'bg-white/10 text-white hover:bg-white/20'
                            }`}
                          >
                            {isSelected ? 'Probando' : 'Probar reproducción'}
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleEditorialApproval(item.id)}
                            aria-pressed={approved}
                            className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border ${
                              approved
                                ? 'bg-[#065F46] border-[#34D399]/40 text-white'
                                : 'bg-transparent border-white/15 text-white/75 hover:border-white/35'
                            }`}
                          >
                            {approved ? 'Aprobado' : 'Aprobar uso'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
