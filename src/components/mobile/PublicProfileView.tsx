import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { D10_IMAGES, DiscoveryPlace } from '../../data/diezd10Data';
import { YouTubePlayerLifecycleState } from '../../hooks/useYouTubePlayer';
import {
  COMMENT_KIND_LABELS,
  COMMUNITY_PENDING_KINDS,
  Comment,
  formatRelativeCommentDate,
  getComments,
} from '../../services/commentsService';
import { PlaceCompatibilityEvaluation } from '../../services/compatibilityEngine';
import { fetchPlaceCommentsCloud } from '../../services/discoveryApiService';
import {
  getPopularVideosForPlace,
  PlacePopularVideoItem,
  ReactionsState,
} from '../../services/reactionsService';
import { isDemoPreviewMode } from '../../services/visitorAuthService';
import { CompatibilityRing } from '../CompatibilityRing';
import { D10MediaPlayer } from '../media/D10MediaPlayer';
import { SmartImage } from '../SmartImage';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface PublicProfileViewProps {
  place: DiscoveryPlace;
  compatibility?: PlaceCompatibilityEvaluation;
  activeProfileName?: string;
  readAloudEnabled?: boolean;
  isLiked: boolean;
  isSaved: boolean;
  reactions: ReactionsState;
  commentsVersion?: number;
  onBack: () => void;
  onToggleLike: (placeId: string) => void;
  onToggleContentLike: (contentId: string) => void;
  onToggleSave: (placeId: string) => void;
  onOpenCompatibility: (place: DiscoveryPlace) => void;
  onOpenComments: (contentId?: string) => void;
  onOpenProfiles?: () => void;
  onOpenEvidences?: (placeId: string) => void;
  onShare: (place: DiscoveryPlace) => void;
  onNotify: (message: string) => void;
}

interface ActiveModalVideo {
  title: string;
  source: NonNullable<DiscoveryPlace['video']>;
  fallbackImage: string;
}

export const PublicProfileView: React.FC<PublicProfileViewProps> = ({
  place,
  compatibility,
  activeProfileName = 'Solo',
  readAloudEnabled = false,
  isLiked,
  isSaved,
  reactions,
  commentsVersion = 0,
  onBack,
  onToggleLike,
  onToggleContentLike,
  onToggleSave,
  onOpenCompatibility,
  onOpenComments,
  onOpenProfiles,
  onOpenEvidences,
  onShare,
  onNotify,
}) => {
  const [activeVideoModal, setActiveVideoModal] = useState<ActiveModalVideo | null>(null);
  const [modalPlayerState, setModalPlayerState] = useState<YouTubePlayerLifecycleState>('idle');
  const [showDirections, setShowDirections] = useState(false);
  const [speakingProfile, setSpeakingProfile] = useState(false);

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const notifiedPlayRef = useRef<string | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const hasMainVideo =
    (place.video?.provider === 'youtube' && Boolean(place.video.youtubeId)) ||
    (place.video?.provider === 'html5' &&
      Boolean(place.video.playbackUrl || place.video.videoUrl));

  const openMainVideoModal = useCallback(() => {
    if (!hasMainVideo || !place.video) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    notifiedPlayRef.current = null;
    setModalPlayerState('idle');
    setActiveVideoModal({
      title: place.title,
      source: place.video,
      fallbackImage: place.image,
    });
  }, [hasMainVideo, place]);

  const openPopularVideoModal = useCallback((vid: PlacePopularVideoItem) => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    notifiedPlayRef.current = null;
    setModalPlayerState('idle');
    setActiveVideoModal({
      title: vid.title,
      source: vid.video,
      fallbackImage: vid.thumbnailUrl,
    });
  }, []);

  const closeVideoModal = useCallback(() => {
    setActiveVideoModal(null);
    setModalPlayerState('idle');
    notifiedPlayRef.current = null;
    window.setTimeout(() => {
      previousFocusRef.current?.focus?.();
    }, 0);
  }, []);

  useEffect(() => {
    setActiveVideoModal(null);
    setModalPlayerState('idle');
    setShowDirections(false);
    notifiedPlayRef.current = null;
  }, [place.id]);

  useEffect(() => {
    if (!activeVideoModal) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeVideoModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeVideoModal, closeVideoModal]);

  const handleBackClick = () => {
    if (activeVideoModal) {
      closeVideoModal();
    }
    onBack();
  };

  const handleModalPlaying = () => {
    if (!activeVideoModal) return;
    const key =
      activeVideoModal.source.youtubeId ||
      activeVideoModal.source.id ||
      activeVideoModal.title;
    if (notifiedPlayRef.current !== key) {
      notifiedPlayRef.current = key;
      onNotify(`Reproduciendo video: ${activeVideoModal.title}`);
    }
  };

  const [cloudComments, setCloudComments] = useState<Comment[] | null>(null);
  const isCloudPlace = !isDemoPreviewMode() && UUID_REGEX.test(place.id);

  useEffect(() => {
    if (!isCloudPlace) {
      setCloudComments(null);
      return;
    }
    let cancelled = false;
    fetchPlaceCommentsCloud(place.id).then((res) => {
      if (cancelled || !res.ok || !res.data) return;
      const mapped: Comment[] = [
        ...(res.data.comments || []).map((c) => ({
          id: c.id,
          profileId: c.place_id,
          contentId: c.content_id || undefined,
          parentId: c.parent_id || undefined,
          authorId: 'community',
          authorName: c.author_label || 'Usuario',
          kind: 'general' as const,
          text: c.body,
          status: 'published' as const,
          mentionedUserIds: [],
          helpfulByUserIds: Array.from({ length: c.reaction_count || 0 }, (_, idx) => `c-${idx}`),
          reportedByUserIds: [],
          createdAt: c.created_at,
          updatedAt: c.edited_at || undefined,
        })),
        ...(res.data.myComments || [])
          .filter((mc) => mc.place_id === place.id && mc.status !== 'published')
          .map((mc) => ({
            id: mc.id,
            profileId: mc.place_id,
            contentId: mc.content_id || undefined,
            parentId: mc.parent_id || undefined,
            authorId: 'me',
            authorName: 'Tú (pendiente de moderación)',
            kind: 'general' as const,
            text: mc.body,
            status: 'pending' as const,
            mentionedUserIds: [],
            helpfulByUserIds: [],
            reportedByUserIds: [],
            createdAt: mc.created_at,
          })),
      ];
      setCloudComments(mapped);
    });
    return () => {
      cancelled = true;
    };
  }, [isCloudPlace, place.id, commentsVersion]);

  // Carrusel “Los videos más populares de este lugar” ordenado por corazones Diezd10
  const popularVideos = useMemo(
    () => getPopularVideosForPlace(place, reactions),
    [place, reactions]
  );

  const illustrativeRelatedItems = place.relatedVideos.filter(
    (v) => v.video?.provider !== 'youtube' && v.video?.provider !== 'html5'
  );

  const placeComments = useMemo(() => {
    void commentsVersion;
    if (isCloudPlace) {
      return cloudComments || [];
    }
    return getComments(place.id);
  }, [isCloudPlace, cloudComments, place.id, commentsVersion]);

  const previewComments = useMemo(() => {
    return placeComments
      .filter((c) => !c.parentId)
      .sort((a, b) => {
        const diff = b.helpfulByUserIds.length - a.helpfulByUserIds.length;
        if (diff !== 0) return diff;
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      })
      .slice(0, 3);
  }, [placeComments]);

  const scrollCarouselBy = (delta: number) => {
    carouselRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className="flex-1 bg-[#F7F7F8] flex flex-col overflow-y-auto">
      {/* Encabezado audiovisual en formato 4:5 */}
      <header className="relative w-full aspect-[4/5] bg-[#121214] overflow-hidden shrink-0">
        <SmartImage
          src={place.image}
          alt={`Portada de ${place.title}`}
          fallbackLabel={place.title}
          className="w-full h-full object-cover"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#121214]/55 to-transparent" />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-36"
          style={{
            background:
              'linear-gradient(to bottom, rgba(247, 247, 248, 0) 0%, rgba(247, 247, 248, 0.22) 38%, rgba(247, 247, 248, 0.72) 74%, #F7F7F8 100%)',
          }}
        />

        <div
          className="absolute left-3 right-3 z-10 flex items-center justify-between gap-2"
          style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))' }}
        >
          <button
            type="button"
            onClick={handleBackClick}
            aria-label="Regresar"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#121214]/75 text-white hover:bg-[#121214] active:scale-95 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m12 19-7-7 7-7" />
              <path d="M19 12H5" />
            </svg>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleLike(place.id)}
              aria-label="Me encanta este lugar"
              aria-pressed={isLiked}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/90 text-[#121214] shadow-sm hover:bg-white active:scale-95 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill={isLiked ? '#FF4D5A' : 'none'}
                stroke={isLiked ? '#FF4D5A' : 'currentColor'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
              </svg>
            </button>

            <button
              type="button"
              onClick={() => onShare(place)}
              aria-label="Compartir perfil"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white/90 text-[#121214] shadow-sm hover:bg-white active:scale-95 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" x2="15.42" y1="13.51" y2="17.49" />
                <line x1="15.41" x2="8.59" y1="6.51" y2="10.49" />
              </svg>
            </button>
          </div>
        </div>

        {hasMainVideo && (
          <button
            type="button"
            onClick={openMainVideoModal}
            aria-label={`Ver video de ${place.title}`}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 inline-flex items-center justify-center w-[60px] h-[60px] rounded-full bg-[#121214]/75 text-white border border-white hover:bg-[#FF4D5A] active:scale-95 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="ml-0.5"
              aria-hidden="true"
            >
              <polygon points="6 3 20 12 6 21 6 3" />
            </svg>
          </button>
        )}
      </header>

      <main
        className="relative z-20 -mt-8 flex-1 px-4 pt-6 pb-8 flex flex-col gap-4"
        style={{
          background:
            'linear-gradient(to bottom, rgba(247, 247, 248, 0) 0px, rgba(247, 247, 248, 0.86) 24px, #F7F7F8 52px)',
        }}
      >
        <div className="-mt-[48px] self-start z-30">
          <button
            type="button"
            onClick={() => onOpenCompatibility(place)}
            aria-haspopup="dialog"
            aria-label="Distintivo D10. Toca para ver el detalle de verificación y compatibilidad."
            className="d10-capsule inline-flex items-center gap-2 h-12 min-w-[218px] px-2.5 rounded-full border border-[#FFADB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <span className="d10-circle w-8 h-8 rounded-full bg-[#BE1F23] inline-flex items-center justify-center shrink-0">
              <img
                src={D10_IMAGES.logoD10}
                alt="D10"
                referrerPolicy="no-referrer"
                className="w-5 h-auto object-contain brightness-0 invert"
              />
            </span>
            <span className="flex flex-col text-left gap-1 min-w-0 flex-1">
              <span className="font-body text-[12px] font-bold text-[#202024]">
                {place.characteristics.accessConfirmed
                  ? 'Distintivo D10 · Verificado'
                  : 'Distintivo D10 · Pendiente'}
              </span>
              <span className="font-body text-[10.5px] font-medium text-[#95545C]">
                {place.characteristics.accessConfirmed
                  ? 'Datos de acceso confirmados'
                  : 'Información del lugar por confirmar'}
              </span>
            </span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-[#D94A59] shrink-0 ml-auto"
              aria-hidden="true"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>

        <section aria-label="Resumen del lugar y compatibilidad" className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <h1 className="font-headline text-[22px] font-extrabold text-[#121214] leading-tight">
                {place.title}
              </h1>
              <p className="font-body text-[12px] font-medium text-[#52525B]">
                {place.categoryLabel}
              </p>
              <p className="inline-flex items-start gap-1 font-body text-[12px] text-[#5E5E66] pt-0.5">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-[#FF4D5A] shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>{place.address}</span>
              </p>
            </div>

            <CompatibilityRing
              score={compatibility?.score ?? place.score}
              status={compatibility?.status}
              size="lg"
              theme="light"
              onClick={() => onOpenCompatibility(place)}
              ariaLabel={
                compatibility?.status === 'insufficient'
                  ? 'Compatibilidad D10 con información insuficiente. Toca para ver detalles.'
                  : `${compatibility?.score ?? place.score}% de compatibilidad personal D10 (${compatibility?.statusLabel || 'Compatibilidad declarada'}). Toca para ver detalles.`
              }
            />
          </div>

          <p className="font-body text-[14px] text-[#121214] text-pretty">
            {place.fullDesc}
          </p>

          {readAloudEnabled &&
            typeof window !== 'undefined' &&
            'speechSynthesis' in window && (
              <button
                type="button"
                onClick={() => {
                  if (speakingProfile) {
                    window.speechSynthesis.cancel();
                    setSpeakingProfile(false);
                    return;
                  }
                  window.speechSynthesis.cancel();
                  const utterance = new SpeechSynthesisUtterance(
                    `${place.title}. ${place.fullDesc}. ${place.characteristics.accessInfo}`
                  );
                  utterance.lang = 'es-MX';
                  utterance.onend = () => setSpeakingProfile(false);
                  utterance.onerror = () => setSpeakingProfile(false);
                  setSpeakingProfile(true);
                  window.speechSynthesis.speak(utterance);
                }}
                className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-[12px] font-semibold text-[#121214] hover:border-[#FF4D5A]"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {speakingProfile ? 'stop_circle' : 'volume_up'}
                </span>
                <span>{speakingProfile ? 'Detener lectura' : 'Escuchar descripción'}</span>
              </button>
            )}

          {place.tags && place.tags.length > 0 && (
            <p className="font-body text-[12px] text-[#52525B]">{place.tags.join(' · ')}</p>
          )}

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => onOpenCompatibility(place)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FFF0F1] border border-[#FF4D5A]/35 text-[#121214] hover:bg-[#FF4D5A]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <span className="material-symbols-outlined text-[14px] text-[#FF4D5A]" aria-hidden="true">
                  {compatibility?.status === 'insufficient' ? 'help' : 'verified'}
                </span>
                <span className="font-body text-[12px] font-semibold text-[#121214] truncate">
                  {compatibility?.status === 'insufficient'
                    ? 'Compatibilidad pendiente · Información insuficiente'
                    : `${compatibility?.statusLabel || 'Compatibilidad declarada'} (${compatibility?.score ?? place.score}%)`}
                </span>
              </span>
              <span className="inline-flex items-center gap-0.5 font-body text-[11px] font-semibold text-[#52525B] shrink-0">
                <span>Ver detalles</span>
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  chevron_right
                </span>
              </span>
            </button>

            {onOpenProfiles && (
              <button
                type="button"
                onClick={onOpenProfiles}
                className="self-start font-body text-[11.5px] font-semibold text-[#BE1F23] hover:underline"
              >
                Evaluado con perfil de experiencia: {activeProfileName} (Cambiar)
              </button>
            )}
          </div>
        </section>

        {/* Quick Actions Bar */}
        <section aria-label="Acciones rápidas" className="grid grid-cols-4 gap-2 py-1">
          {hasMainVideo ? (
            <button
              type="button"
              onClick={openMainVideoModal}
              aria-label={`Ver video de ${place.title}`}
              className="group flex flex-col items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg py-1"
            >
              <span className="w-[52px] h-[52px] rounded-full bg-[#FF4D5A] text-white shadow-sm inline-flex items-center justify-center group-active:scale-95 transition-transform duration-200">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="ml-0.5"
                  aria-hidden="true"
                >
                  <polygon points="6 3 20 12 6 21 6 3" />
                </svg>
              </span>
              <span className="font-body text-[12px] font-bold text-[#202024] text-center leading-none">
                Ver video
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              aria-label="Sin video disponible para este perfil"
              className="flex flex-col items-center gap-1.5 rounded-lg py-1 opacity-55 cursor-not-allowed"
            >
              <span className="w-[52px] h-[52px] rounded-full bg-[#E4E4E7] text-[#52525B] inline-flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  videocam_off
                </span>
              </span>
              <span className="font-body text-[12px] font-semibold text-[#52525B] text-center leading-none">
                Sin video
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleSave(place.id)}
            aria-pressed={isSaved}
            aria-label={isSaved ? 'Gestionar destinos de guardado' : 'Guardar lugar'}
            className="group flex flex-col items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg py-1"
          >
            <span className="w-[52px] h-[52px] rounded-full bg-[#FFE5E7] text-[#FF4D5A] inline-flex items-center justify-center group-active:scale-95 transition-transform duration-200">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill={isSaved ? 'currentColor' : 'none'}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
              </svg>
            </span>
            <span className="font-body text-[12px] font-bold text-[#202024] text-center leading-none">
              {isSaved ? 'Guardado' : 'Guardar'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowDirections((d) => !d)}
            aria-label={`Cómo llegar a ${place.title}`}
            className="group flex flex-col items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg py-1"
          >
            <span className="w-[52px] h-[52px] rounded-full bg-[#FFE5E7] text-[#FF4D5A] inline-flex items-center justify-center group-active:scale-95 transition-transform duration-200">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="3 11 22 2 13 21 11 13 3 11" />
              </svg>
            </span>
            <span className="font-body text-[12px] font-bold text-[#202024] text-center leading-none">
              Cómo llegar
            </span>
          </button>

          <button
            type="button"
            onClick={() => onShare(place)}
            aria-label="Compartir perfil"
            className="group flex flex-col items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg py-1"
          >
            <span className="w-[52px] h-[52px] rounded-full bg-[#FFE5E7] text-[#FF4D5A] inline-flex items-center justify-center group-active:scale-95 transition-transform duration-200">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" x2="15.42" y1="13.51" y2="17.49" />
                <line x1="15.41" x2="8.59" y1="6.51" y2="10.49" />
              </svg>
            </span>
            <span className="font-body text-[12px] font-bold text-[#202024] text-center leading-none">
              Compartir
            </span>
          </button>
        </section>

        {showDirections && (
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-3 text-[13px] text-[#121214] shadow-sm flex flex-col gap-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-[#121214]">Ubicación y acceso</p>
                <p className="text-[#5E5E66] mt-0.5">{place.address}</p>
                <p className="text-[#5E5E66] mt-0.5">{place.characteristics.accessInfo}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowDirections(false)}
                className="text-[12px] font-semibold text-[#FF4D5A] shrink-0"
              >
                Cerrar
              </button>
            </div>
            {place.googleMapsUrl && (
              <a
                href={place.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#121214] text-white text-[12px] font-semibold hover:bg-[#27272C] transition-colors self-start"
              >
                <span>Abrir en Google Maps</span>
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  open_in_new
                </span>
              </a>
            )}
          </div>
        )}

        {/* Características del lugar */}
        <section aria-label="Información del lugar" className="flex flex-col gap-3">
          <h2 className="font-headline text-[18px] font-extrabold text-[#121214]">
            Características del lugar
          </h2>

          <dl className="flex flex-col divide-y divide-[#E4E4E7]">
            <div className="py-2 first:pt-0 flex flex-col gap-0.5">
              <dt className="font-body text-[12px] font-medium text-[#52525B]">Ubicación</dt>
              <dd className="font-body text-[14px] text-[#121214]">
                {place.characteristics.location}
              </dd>
              {place.googleMapsUrl && (
                <a
                  href={place.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#FF4D5A] hover:underline self-start mt-1"
                >
                  <span>Ver en Google Maps</span>
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    open_in_new
                  </span>
                </a>
              )}
            </div>

            <div className="py-2 flex flex-col gap-0.5">
              <dt className="font-body text-[12px] font-medium text-[#52525B]">Tipo de lugar</dt>
              <dd className="font-body text-[14px] text-[#121214]">
                {place.characteristics.placeType}
              </dd>
            </div>

            <div className="py-2 flex flex-col gap-1">
              <dt className="font-body text-[12px] font-medium text-[#52525B]">
                Información de acceso
              </dt>
              <dd className="font-body text-[14px] text-[#121214]">
                {place.characteristics.accessInfo}
              </dd>
              <span
                className={`inline-flex items-center gap-1 self-start px-2 py-0.5 rounded font-body text-[11px] font-semibold ${
                  place.characteristics.accessConfirmed
                    ? 'bg-[#ECFDF5] text-[#065F46]'
                    : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                  {place.characteristics.accessConfirmed ? 'check_circle' : 'help'}
                </span>
                <span>
                  {place.characteristics.accessConfirmed ? 'Confirmado' : 'Información pendiente'}
                </span>
              </span>
            </div>

            <div className="py-2 flex flex-col gap-1">
              <dt className="font-body text-[12px] font-medium text-[#52525B]">Horarios</dt>
              {place.characteristics.hours ? (
                <dd className="font-body text-[14px] text-[#121214]">
                  {place.characteristics.hours}
                </dd>
              ) : (
                <dd className="inline-flex items-center gap-1 self-start px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] font-body text-[11px] font-semibold">
                  <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                    help
                  </span>
                  <span>Información pendiente</span>
                </dd>
              )}
            </div>

            <div className="py-2 flex flex-col gap-0.5">
              <dt className="font-body text-[12px] font-medium text-[#52525B]">
                Condiciones del terreno
              </dt>
              <dd className="font-body text-[14px] text-[#121214]">
                {place.characteristics.terrain}
              </dd>
            </div>

            <div className="py-2 last:pb-0 flex flex-col gap-2">
              <dt className="font-body text-[12px] font-medium text-[#52525B]">
                Características de accesibilidad
              </dt>
              {place.accessibilityDetails && place.accessibilityDetails.length > 0 ? (
                <dd className="flex flex-col gap-2">
                  {place.accessibilityDetails.map((obs) => {
                    const textHint = `${obs.code} ${obs.label}`.toLowerCase();
                    const iconName = textHint.includes('bano') || textHint.includes('sanit')
                      ? 'wc'
                      : textHint.includes('estacion') || textHint.includes('park')
                        ? 'local_parking'
                        : textHint.includes('ruid') || textHint.includes('acust') || textHint.includes('calma')
                          ? 'volume_down'
                          : textHint.includes('visual') || textHint.includes('braille') || textHint.includes('senal')
                            ? 'visibility'
                            : textHint.includes('audit') || textHint.includes('lsm')
                              ? 'hearing'
                              : textHint.includes('mascota') || textHint.includes('perro')
                                ? 'pets'
                                : 'accessible';
                    const isVerified =
                      obs.verification_status === 'verified' ||
                      obs.verification_status === 'evidence_reviewed';
                    const isDeclared = obs.verification_status === 'declared';
                    const valueText =
                      obs.public_summary ||
                      (obs.observed_value !== null && obs.observed_value !== undefined
                        ? `${String(obs.observed_value)}${obs.unit ? ` ${obs.unit}` : ''}`
                        : isVerified || isDeclared
                          ? 'Disponible'
                          : 'Pendiente de confirmar');
                    return (
                      <div
                        key={obs.observation_id}
                        className="rounded-xl bg-white border border-[#E4E4E7] p-2.5 flex items-start justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            className="w-8 h-8 rounded-lg bg-[#FFF0F1] text-[#BE1F23] inline-flex items-center justify-center shrink-0"
                            aria-hidden="true"
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              {iconName}
                            </span>
                          </span>
                          <div className="min-w-0">
                            <p className="font-body text-[13px] font-semibold text-[#121214]">
                              {obs.label}
                            </p>
                            <p className="font-body text-[12px] text-[#5E5E66] mt-0.5">
                              {valueText}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold shrink-0 ${
                            isVerified
                              ? 'bg-[#ECFDF5] text-[#065F46]'
                              : isDeclared
                                ? 'bg-[#F4F4F5] text-[#121214]'
                                : 'bg-[#FEF3C7] text-[#92400E]'
                          }`}
                        >
                          {isVerified ? 'Confirmado' : isDeclared ? 'Declarado' : 'Por confirmar'}
                        </span>
                      </div>
                    );
                  })}
                </dd>
              ) : (
                <dd className="rounded-xl bg-white border border-[#E4E4E7] p-2.5 flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className="w-8 h-8 rounded-lg bg-[#FFF0F1] text-[#BE1F23] inline-flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-[18px]">accessible</span>
                    </span>
                    <p className="font-body text-[13px] text-[#121214] leading-snug">
                      {place.characteristics.accessibility}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold shrink-0 ${
                      place.characteristics.accessConfirmed
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {place.characteristics.accessConfirmed ? 'Confirmado' : 'Por confirmar'}
                  </span>
                </dd>
              )}
            </div>
          </dl>
        </section>

        {/* Carrusel horizontal “Los videos más populares de este lugar” */}
        <section
          aria-label="Los videos más populares de este lugar"
          className="flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-[17px] font-extrabold text-[#121214]">
                Los videos más populares de este lugar
              </h2>
              <p className="font-body text-[11px] text-[#5E5E66]">
                Ordenados por corazones en Diezd10
              </p>
            </div>
            {popularVideos.length > 1 && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollCarouselBy(-160)}
                  aria-label="Desplazar carrusel a la izquierda"
                  className="w-8 h-8 rounded-full bg-white border border-[#E4E4E7] text-[#121214] inline-flex items-center justify-center hover:border-[#FF4D5A]"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollCarouselBy(160)}
                  aria-label="Desplazar carrusel a la derecha"
                  className="w-8 h-8 rounded-full bg-white border border-[#E4E4E7] text-[#121214] inline-flex items-center justify-center hover:border-[#FF4D5A]"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            )}
          </div>

          {popularVideos.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E4E4E7] p-4 text-center">
              <p className="font-body text-[12.5px] text-[#5E5E66]">
                Aún no hay videos reales publicados para este perfil.
              </p>
            </div>
          ) : (
            <div
              ref={carouselRef}
              className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1"
            >
              {popularVideos.map((vid) => (
                <article
                  key={vid.contentId}
                  className="shrink-0 w-40 bg-white rounded-xl border border-[#E4E4E7] overflow-hidden shadow-sm flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => openPopularVideoModal(vid)}
                    className="relative w-full aspect-[9/16] bg-[#121214] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
                  >
                    <SmartImage
                      src={vid.thumbnailUrl}
                      alt={vid.title}
                      fallbackLabel={vid.title}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-[#121214]/25 text-white">
                      <span
                        className="material-symbols-outlined text-[30px]"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                        aria-hidden="true"
                      >
                        play_circle
                      </span>
                    </span>
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#121214]/85 text-white font-mono text-[10.5px] font-semibold tabular-nums">
                      {vid.durationLabel}
                    </span>
                  </button>

                  <div className="p-2.5 flex flex-col justify-between gap-2 flex-1">
                    <p className="font-headline text-[12px] font-semibold text-[#121214] leading-snug line-clamp-2">
                      {vid.title}
                    </p>
                    <div className="flex items-center justify-between gap-1 pt-1 border-t border-[#F1F1F4]">
                      <button
                        type="button"
                        onClick={() => onToggleContentLike(vid.contentId)}
                        aria-pressed={vid.userLiked}
                        aria-label={`Me encanta video ${vid.title}`}
                        className={`inline-flex items-center gap-1 text-[11.5px] font-mono font-semibold tabular-nums ${
                          vid.userLiked ? 'text-[#FF4D5A]' : 'text-[#52525B]'
                        }`}
                      >
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill={vid.userLiked ? '#FF4D5A' : 'none'}
                          stroke={vid.userLiked ? '#FF4D5A' : 'currentColor'}
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                        </svg>
                        {(vid.isDemoMetric || vid.totalHearts > 0) && (
                          <span>{vid.totalHearts.toLocaleString('en-US')}</span>
                        )}
                      </button>
                      {vid.isDemoMetric && (
                        <span className="font-mono text-[9px] text-[#5E5E66]">Demo</span>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {illustrativeRelatedItems.length > 0 && (
          <section aria-label="Galería ilustrativa" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[16px] font-bold text-[#121214]">
                Galería ilustrativa
              </h2>
              <span className="font-body text-[11px] font-medium text-[#52525B]">
                Imágenes de apoyo
              </span>
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
              {illustrativeRelatedItems.map((item) => (
                <article
                  key={item.id}
                  className="shrink-0 w-36 bg-white rounded-xl border border-[#E4E4E7] overflow-hidden shadow-sm text-left"
                >
                  <div className="relative w-full aspect-[4/5] bg-[#121214]">
                    <SmartImage
                      src={item.image}
                      alt={`${item.title} (imagen ilustrativa)`}
                      fallbackLabel={item.title}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-[#121214]/85 text-white font-body text-[10px] font-semibold">
                      Imagen
                    </span>
                  </div>
                  <div className="p-2">
                    <p className="font-headline text-[12px] font-semibold text-[#121214] leading-snug">
                      {item.title}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Sección Comunidad sincronizada */}
        <section
          aria-label="Comunidad"
          className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-[18px] font-bold text-[#121214]">Comunidad</h2>
              <p className="font-body text-[12px] text-[#5E5E66]">
                Aportaciones locales y experiencias sobre {place.title}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#F4F4F6] text-[#121214] font-mono text-[12px] font-semibold tabular-nums shrink-0">
              {placeComments.length}
            </span>
          </div>

          {previewComments.length === 0 ? (
            <div className="rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] p-4 text-center">
              <p className="font-body text-[13.5px] font-semibold text-[#121214]">
                Sé la primera persona en compartir información sobre este lugar.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {previewComments.map((comment) => {
                const isPending = COMMUNITY_PENDING_KINDS.includes(comment.kind);
                return (
                  <article
                    key={comment.id}
                    className="rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-[12.5px] font-bold text-[#121214]">
                        {comment.authorName}
                      </span>
                      <span className="font-body text-[11px] text-[#5E5E66]">
                        {formatRelativeCommentDate(comment.createdAt)}
                      </span>
                    </div>

                    {(comment.kind !== 'general' || isPending) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {comment.kind !== 'general' && (
                          <span className="px-2 py-0.5 rounded bg-white border border-[#E4E4E7] text-[10.5px] font-semibold text-[#27272C]">
                            {COMMENT_KIND_LABELS[comment.kind]}
                          </span>
                        )}
                        {isPending && (
                          <span className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10.5px] font-semibold">
                            Aportación de la comunidad · Pendiente de verificación
                          </span>
                        )}
                      </div>
                    )}

                    <p className="font-body text-[13px] text-[#121214] leading-snug line-clamp-3">
                      {comment.text}
                    </p>

                    {comment.helpfulByUserIds.length > 0 && (
                      <p className="font-mono text-[11px] text-[#52525B]">
                        {comment.helpfulByUserIds.length} útil
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onOpenComments()}
              className="flex-1 min-w-[140px] py-2.5 px-3 rounded-xl bg-[#121214] text-white font-body text-[13px] font-semibold hover:bg-[#27272C] transition-colors"
            >
              Ver todos los comentarios
            </button>
            <button
              type="button"
              onClick={() => onOpenComments(place.video?.youtubeId)}
              className="flex-1 min-w-[140px] py-2.5 px-3 rounded-xl bg-[#FFF0F1] border border-[#FFADB5] text-[#BE1F23] font-body text-[13px] font-semibold hover:bg-[#FFE6E8] transition-colors"
            >
              Compartir información
            </button>
            {onOpenEvidences && (
              <button
                type="button"
                onClick={() => onOpenEvidences(place.id)}
                className="w-full py-2 px-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] font-body text-[12.5px] font-semibold hover:border-[#FF4D5A]"
              >
                {isSaved
                  ? 'Aportar evidencia de accesibilidad'
                  : 'Guardar lugar y aportar evidencia'}
              </button>
            )}
          </div>
        </section>
      </main>

      {activeVideoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-video-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#121214]/85 p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeVideoModal();
          }}
        >
          <div className="w-full max-w-[360px] bg-[#121214] text-white rounded-2xl overflow-hidden border border-white/15 shadow-2xl flex flex-col max-h-[92dvh]">
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3
                  id="profile-video-modal-title"
                  className="font-headline text-[14px] font-bold text-white truncate"
                >
                  {activeVideoModal.title}
                </h3>
                <p className="font-body text-[11px] text-white/65">
                  {modalPlayerState === 'playing'
                    ? 'En reproducción vía YouTube'
                    : modalPlayerState === 'paused'
                    ? 'Pausado'
                    : modalPlayerState === 'loading'
                    ? 'Cargando reproductor…'
                    : 'Video oficial en YouTube'}
                </p>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeVideoModal}
                aria-label="Cerrar video"
                className="w-9 h-9 rounded-full bg-white/10 text-white hover:bg-white/20 inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="relative w-full aspect-[9/16] max-h-[75dvh] mx-auto bg-[#121214]">
              <D10MediaPlayer
                key={
                  activeVideoModal.source.youtubeId ||
                  activeVideoModal.source.id ||
                  activeVideoModal.title
                }
                source={activeVideoModal.source}
                title={activeVideoModal.title}
                fallbackImage={activeVideoModal.fallbackImage}
                active={Boolean(activeVideoModal)}
                autoplay={true}
                muted={false}
                showNativeControls={activeVideoModal.source.provider === 'html5'}
                onPlaying={handleModalPlaying}
                onStateChange={setModalPlayerState}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
