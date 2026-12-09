import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { DiscoveryPlace } from '../../data/diezd10Data';
import { useDiscoveryGestures } from '../../hooks/useDiscoveryGestures';
import { YouTubePlayerLifecycleState } from '../../hooks/useYouTubePlayer';
import { PlaceCompatibilityEvaluation } from '../../services/compatibilityEngine';
import { DiscoveryMode } from '../../services/discoveryNavigationService';
import { InterfacePreferences } from '../../services/preferencesService';
import { D10MediaPlayer, D10MediaPlayerHandle } from '../media/D10MediaPlayer';
import { SmartImage } from '../SmartImage';
import { TemporalDistintivoD10 } from './TemporalDistintivoD10';

interface DiscoveryFeedViewProps {
  place: DiscoveryPlace | undefined;
  prevPreviewPlace?: DiscoveryPlace | null;
  nextPreviewPlace?: DiscoveryPlace | null;
  compatibility?: PlaceCompatibilityEvaluation;
  activeProfileName?: string;
  interfacePrefs?: InterfacePreferences;
  active: boolean;
  mode: DiscoveryMode;
  collectionLabel?: string;
  directionalNotice: string | null;
  likedIds: string[];
  savedIds: string[];
  commentCount: number;
  commentsOpen: boolean;
  pausedByOverlay?: boolean;
  showNavigationControls: boolean;
  visualIntroActive: boolean;
  onDismissVisualIntro: () => void;
  onSwipeUp: () => void;
  onSwipeDown: () => void;
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
  onResetGeneralFeed: () => void;
  onToggleLike: (placeId: string) => void;
  onToggleSave: (placeId: string) => void;
  onOpenComments: () => void;
  onOpenContextualSearch: () => void;
  onOpenProfile: (placeId: string) => void;
  onOpenCompatibility: (place: DiscoveryPlace) => void;
  onOpenExperienceProfiles?: () => void;
  onShare: (place: DiscoveryPlace) => void;
  onPlaybackStateChange?: (isPlaying: boolean) => void;
}

function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const DiscoveryFeedView: React.FC<DiscoveryFeedViewProps> = ({
  place,
  prevPreviewPlace,
  nextPreviewPlace,
  compatibility,
  activeProfileName = 'Solo',
  interfacePrefs,
  active,
  mode,
  collectionLabel,
  directionalNotice,
  likedIds,
  savedIds,
  commentCount,
  commentsOpen,
  pausedByOverlay = false,
  showNavigationControls,
  visualIntroActive,
  onDismissVisualIntro,
  onSwipeUp,
  onSwipeDown,
  onSwipeLeft,
  onSwipeRight,
  onResetGeneralFeed,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onOpenContextualSearch,
  onOpenProfile,
  onOpenCompatibility,
  onOpenExperienceProfiles,
  onShare,
  onPlaybackStateChange,
}) => {
  const [isMuted, setIsMuted] = useState(!(interfacePrefs?.soundEnabled ?? false));
  const [playerState, setPlayerState] = useState<YouTubePlayerLifecycleState>('idle');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [beatActive, setBeatActive] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [readingAloud, setReadingAloud] = useState(false);

  const playerRef = useRef<D10MediaPlayerHandle | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isResettingScrollRef = useRef(false);
  const snapPendingRef = useRef(false);
  const scrollSettleTimerRef = useRef<number | null>(null);
  const snapFallbackTimerRef = useRef<number | null>(null);
  const placeIdRef = useRef(place?.id);
  placeIdRef.current = place?.id;

  const wasPlayingBeforeOverlayRef = useRef(false);
  const prevPausedByOverlayRef = useRef(false);

  const gesturesDisabled = !active || commentsOpen || pausedByOverlay;

  // CSS Scroll Snap controla el eje vertical de forma nativa;
  // useDiscoveryGestures se encarga del eje horizontal (izquierda/derecha) y teclado accesible.
  const { gestureHandlers, dragOffset, activeTransition, triggerDirection } =
    useDiscoveryGestures({
      disabled: gesturesDisabled,
      axisMode: 'horizontal-only',
      minDistance: 54,
      axisRatio: 1.25,
      cooldownMs: 280,
      onSwipeUp,
      onSwipeDown,
      onSwipeLeft,
      onSwipeRight,
    });

  // Ayuda visual breve de ~3 segundos en el primer acceso al feed (sin cambiar publicación ni reiniciar video)
  useEffect(() => {
    if (!visualIntroActive || !active || pausedByOverlay) return;
    const hideTimer = window.setTimeout(() => {
      onDismissVisualIntro();
    }, 3100);
    return () => window.clearTimeout(hideTimer);
  }, [visualIntroActive, active, pausedByOverlay, onDismissVisualIntro]);

  useEffect(() => {
    if (interfacePrefs) {
      setIsMuted(!interfacePrefs.soundEnabled);
    }
  }, [interfacePrefs?.soundEnabled]);

  useEffect(() => {
    setPlayerState('idle');
    setCurrentTime(0);
    setDuration(0);
    setDescExpanded(false);
    wasPlayingBeforeOverlayRef.current = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setReadingAloud(false);
    }
  }, [place?.id]);

  // Posicionar siempre el contenedor común Scroll Snap en el slide central activo (índice 1)
  const resetScrollToCenter = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const h = el.clientHeight;
    if (h <= 0) return;
    isResettingScrollRef.current = true;
    snapPendingRef.current = false;
    el.scrollTo({ top: h, behavior: 'auto' });
    window.requestAnimationFrame(() => {
      isResettingScrollRef.current = false;
    });
  }, []);

  useLayoutEffect(() => {
    resetScrollToCenter();
  }, [place?.id, active, resetScrollToCenter]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!snapPendingRef.current) {
        resetScrollToCenter();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [resetScrollToCenter]);

  useEffect(() => {
    return () => {
      if (scrollSettleTimerRef.current !== null) {
        window.clearTimeout(scrollSettleTimerRef.current);
      }
      if (snapFallbackTimerRef.current !== null) {
        window.clearTimeout(snapFallbackTimerRef.current);
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    const wasPaused = prevPausedByOverlayRef.current;
    prevPausedByOverlayRef.current = pausedByOverlay;

    if (!wasPaused && pausedByOverlay) {
      wasPlayingBeforeOverlayRef.current = playerState === 'playing';
      if (playerState === 'playing') {
        playerRef.current?.pause();
      }
    } else if (wasPaused && !pausedByOverlay) {
      if (wasPlayingBeforeOverlayRef.current) {
        playerRef.current?.play();
      }
      wasPlayingBeforeOverlayRef.current = false;
    }
  }, [pausedByOverlay, playerState]);

  useEffect(() => {
    onPlaybackStateChange?.(playerState === 'playing');
  }, [playerState, onPlaybackStateChange]);

  const evaluateSnapResolution = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el || isResettingScrollRef.current || snapPendingRef.current || gesturesDisabled) {
      return;
    }
    const h = el.clientHeight;
    if (h <= 0) return;
    const top = el.scrollTop;

    const triggerWithBounceFallback = (cb: () => void) => {
      snapPendingRef.current = true;
      const originId = placeIdRef.current;
      cb();
      if (snapFallbackTimerRef.current !== null) {
        window.clearTimeout(snapFallbackTimerRef.current);
      }
      snapFallbackTimerRef.current = window.setTimeout(() => {
        if (placeIdRef.current === originId && scrollContainerRef.current) {
          isResettingScrollRef.current = true;
          scrollContainerRef.current.scrollTo({ top: h, behavior: 'smooth' });
          window.setTimeout(() => {
            isResettingScrollRef.current = false;
            snapPendingRef.current = false;
          }, 260);
        } else {
          snapPendingRef.current = false;
        }
      }, 110);
    };

    if (top >= h * 1.62) {
      triggerWithBounceFallback(onSwipeUp);
    } else if (top <= h * 0.38) {
      triggerWithBounceFallback(onSwipeDown);
    }
  }, [gesturesDisabled, onSwipeUp, onSwipeDown]);

  const handleContainerScroll = () => {
    if (isResettingScrollRef.current || snapPendingRef.current) return;
    if (visualIntroActive) {
      onDismissVisualIntro();
    }
    if (scrollSettleTimerRef.current !== null) {
      window.clearTimeout(scrollSettleTimerRef.current);
    }
    // Si ya alcanzó prácticamente el snap superior o inferior, esperar breve asentamiento (90ms)
    scrollSettleTimerRef.current = window.setTimeout(() => {
      evaluateSnapResolution();
    }, 90);
  };

  if (!place) {
    return (
      <div className="flex-1 bg-[#121214] text-white flex items-center justify-center p-6 text-center">
        <p className="font-body text-[14px] text-white/75">
          No hay videos disponibles en el feed por el momento.
        </p>
      </div>
    );
  }

  const isLiked = likedIds.includes(place.id);
  const isSaved = savedIds.includes(place.id);
  const displayLikes = isLiked
    ? (place.likes + 1).toLocaleString('en-US')
    : place.likesDisplay;

  const hasAudioCapableVideo =
    (place.video?.provider === 'youtube' && Boolean(place.video.youtubeId)) ||
    (place.video?.provider === 'html5' &&
      Boolean(place.video.playbackUrl || place.video.videoUrl));

  const handleLikeClick = () => {
    onToggleLike(place.id);
    if (!isLiked) {
      setBeatActive(true);
      window.setTimeout(() => setBeatActive(false), 380);
    }
  };

  const handleToggleSound = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (nextMuted) {
      playerRef.current?.mute();
    } else {
      playerRef.current?.unMute();
      if (playerState === 'blocked' || playerState === 'paused' || playerState === 'ready') {
        playerRef.current?.play();
      }
    }
  };

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  const transitionClass =
    activeTransition === 'up'
      ? 'd10-transition-up'
      : activeTransition === 'down'
      ? 'd10-transition-down'
      : activeTransition === 'left'
      ? 'd10-transition-left'
      : activeTransition === 'right'
      ? 'd10-transition-right'
      : '';

  const showNudgeAnimation = visualIntroActive && !interfacePrefs?.reduceMotion;

  return (
    <div
      className="relative w-full flex-1 min-h-0 bg-[#121214] flex flex-col justify-between overflow-hidden select-none"
      style={{
        height: 'calc(100dvh - 62px - env(safe-area-inset-bottom, 0px))',
      }}
    >
      {/* Nivel Superior: Buscador contextual ligero (sin contador visible de visitante) */}
      <header
        className="w-full px-3 pb-1.5 z-30 shrink-0 flex items-center gap-2 bg-gradient-to-b from-[#121214]/95 to-[#121214]/75"
        style={{
          paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))',
        }}
      >
        <button
          type="button"
          onClick={onOpenContextualSearch}
          aria-label="¿Qué quieres descubrir hoy? Abrir buscador"
          className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-[#1F1F24]/90 backdrop-blur-md border border-white/15 text-white/90 flex items-center gap-2.5 text-left hover:bg-[#27272D] active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
        >
          <span
            className="material-symbols-outlined text-[18px] text-white/80 shrink-0"
            aria-hidden="true"
          >
            search
          </span>
          <span className="font-body text-[13.5px] text-white/80 truncate">
            ¿Qué quieres descubrir hoy?
          </span>
        </button>

        {mode !== 'general' && (
          <button
            type="button"
            onClick={onResetGeneralFeed}
            aria-label="Volver al feed general"
            className="h-10 px-3 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white font-body text-[11.5px] font-semibold inline-flex items-center gap-1 hover:bg-white/25 shrink-0 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              restart_alt
            </span>
            <span>General</span>
          </button>
        )}
      </header>

      {/* Contenedor común CSS Scroll Snap para desplazamiento vertical natural + Pointer Events horizontales */}
      <div
        ref={scrollContainerRef}
        onScroll={handleContainerScroll}
        {...gestureHandlers}
        aria-label="Feed vertical de descubrimiento"
        className={`relative flex-1 min-h-0 w-full snap-y snap-mandatory no-scrollbar ${
          gesturesDisabled ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
        style={{
          touchAction: 'pan-y',
          overscrollBehaviorY: 'contain',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {/* Slot 0 (Snap anterior ligero sin reproductor activo) */}
        <div
          aria-hidden="true"
          className="h-full w-full snap-start snap-always shrink-0 flex flex-col items-center justify-center bg-[#121214] px-6 text-center"
        >
          {prevPreviewPlace ? (
            <div className="w-full max-w-[260px] aspect-[9/16] rounded-2xl overflow-hidden border border-white/10 relative opacity-75">
              <SmartImage
                src={prevPreviewPlace.video?.thumbnailUrl || prevPreviewPlace.image}
                alt={prevPreviewPlace.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/90 to-transparent text-left">
                <p className="font-headline text-[14px] font-bold text-white truncate">
                  {prevPreviewPlace.title}
                </p>
                <p className="font-body text-[11px] text-white/75">
                  Publicación anterior
                </p>
              </div>
            </div>
          ) : (
            <p className="font-body text-[12.5px] text-white/60">
              Inicio de tu recorrido en Diezd10
            </p>
          )}
        </div>

        {/* Slot 1 (Slide activo principal con el reproductor y ambas superficies laterales) */}
        <div
          className={`h-full w-full snap-start snap-always shrink-0 flex flex-col justify-between relative ${transitionClass} ${
            showNudgeAnimation ? 'd10-intro-nudge' : ''
          }`}
          style={{
            transform:
              dragOffset.x !== 0
                ? `translate3d(${dragOffset.x}px, 0, 0)`
                : undefined,
            transition:
              dragOffset.x === 0
                ? 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)'
                : 'none',
          }}
        >
          {/* Escenario audiovisual protagonista + dos superficies laterales cómodas y bidireccionales */}
          <div
            className="relative flex-1 min-h-0 w-full flex items-stretch justify-center"
            style={{ containerType: 'size' }}
          >
            {/* Superficie lateral izquierda (deslizar arriba/abajo e izquierda/derecha) */}
            <div
              aria-hidden="true"
              className={`flex-1 min-w-[28px] h-full flex flex-col items-center justify-center gap-1.5 transition-colors ${
                visualIntroActive
                  ? 'bg-[#FF4D5A]/20 border-r border-[#FFADB5]/45'
                  : 'bg-transparent'
              }`}
            >
              {visualIntroActive && (
                <>
                  <span className="material-symbols-outlined text-[18px] text-white/90">
                    keyboard_arrow_up
                  </span>
                  <span className="material-symbols-outlined text-[18px] text-white/90">
                    keyboard_arrow_down
                  </span>
                </>
              )}
            </div>

            {/* Reproductor híbrido 9:16 sin capas encima de los controles oficiales de YouTube */}
            <div className="relative aspect-[9/16] w-[min(calc(100cqw-56px),calc(100cqh*9/16))] h-[min(100cqh,calc(calc(100cqw-56px)*16/9))] self-center bg-[#121214] overflow-hidden shrink-0">
              <D10MediaPlayer
                key={place.id}
                ref={playerRef}
                source={place.video}
                title={place.title}
                fallbackImage={place.image}
                active={active}
                autoplay={interfacePrefs?.autoplay ?? true}
                muted={isMuted}
                onProgress={(ct, dur) => {
                  setCurrentTime(ct);
                  setDuration(dur);
                }}
                onStateChange={setPlayerState}
                onNext={onSwipeUp}
              />
            </div>

            {/* Superficie lateral derecha (mismas capacidades de avance y retroceso) */}
            <div
              aria-hidden="true"
              className={`flex-1 min-w-[28px] h-full flex flex-col items-center justify-center gap-1.5 transition-colors ${
                visualIntroActive
                  ? 'bg-[#FF4D5A]/20 border-l border-[#FFADB5]/45'
                  : 'bg-transparent'
              }`}
            >
              {visualIntroActive && (
                <>
                  <span className="material-symbols-outlined text-[18px] text-white/90">
                    keyboard_arrow_up
                  </span>
                  <span className="material-symbols-outlined text-[18px] text-white/90">
                    keyboard_arrow_down
                  </span>
                </>
              )}
            </div>

            {/* Distintivo D10 temporal (2,000 ms al cambiar de lugar, luego se desmonta) */}
            <div className="absolute top-2 left-3 z-20 pointer-events-none">
              <div className="pointer-events-auto">
                <TemporalDistintivoD10
                  triggerKey={`${place.id}-${activeProfileName}-${compatibility?.score ?? place.score}`}
                  score={compatibility?.score ?? place.score}
                  compatibilityStatus={compatibility?.status}
                  compatibilityStatusLabel={compatibility?.statusLabel}
                  verifiedInfoStatus={compatibility?.verifiedInfoStatus}
                  subtitle={place.distintivoSubtitle}
                  onOpenDetails={() => onOpenCompatibility(place)}
                />
              </div>
            </div>

            {/* Mensaje temporal de introducción visual (~3 s) */}
            {visualIntroActive && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[#121214]/92 backdrop-blur-md text-white font-body text-[12px] font-semibold border border-[#FFADB5]/50 shadow-lg whitespace-nowrap flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[15px] text-[#FF4D5A]" aria-hidden="true">
                  swipe_vertical
                </span>
                <span>Desliza para descubrir más</span>
              </div>
            )}

            {/* Notificación breve de navegación horizontal / contexto (1.5 s) */}
            {directionalNotice && !visualIntroActive && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[#121214]/90 backdrop-blur-md text-white font-body text-[12px] font-semibold border border-white/20 shadow-lg whitespace-nowrap"
              >
                {directionalNotice}
              </div>
            )}

            {/* Columna compacta de acciones sociales */}
            <aside
              aria-label="Acciones sociales"
              className="absolute right-2 bottom-10 z-20 flex flex-col items-center gap-2"
            >
              <button
                type="button"
                onClick={() => onOpenCompatibility(place)}
                aria-haspopup="dialog"
                aria-label={`Compatibilidad D10 ${compatibility?.score ?? place.score}% (${compatibility?.statusLabel || 'Calculada'}). Toca para ver detalle.`}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-full"
              >
                <span className="d10-ring-halo relative w-9 h-9 rounded-full bg-[#121214]/85 border border-[#FF4D5A]/75 flex flex-col items-center justify-center leading-none">
                  <span className="font-headline text-[8.5px] font-extrabold text-white">D10</span>
                  <span className="font-mono text-[8.5px] font-semibold text-[#FFADB5] tabular-nums">
                    {compatibility?.score ?? place.score}%
                  </span>
                </span>
              </button>

              {hasAudioCapableVideo && (
                <button
                  type="button"
                  onClick={handleToggleSound}
                  aria-label={isMuted ? 'Activar sonido del video' : 'Silenciar video'}
                  aria-pressed={!isMuted}
                  className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg"
                >
                  <span
                    className={`w-9 h-9 rounded-full border inline-flex items-center justify-center transition-colors ${
                      isMuted
                        ? 'bg-[#121214]/75 border-white/25 text-white'
                        : 'bg-[#FF4D5A] border-[#FF4D5A] text-white'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {isMuted ? 'volume_off' : 'volume_up'}
                    </span>
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleLikeClick}
                aria-label="Me encanta"
                aria-pressed={isLiked}
                className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg"
              >
                <span className="w-9 h-9 rounded-full bg-[#121214]/65 inline-flex items-center justify-center">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill={isLiked ? '#FF4D5A' : 'none'}
                    stroke={isLiked ? '#FF4D5A' : 'currentColor'}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={beatActive ? 'd10-heart-beat' : ''}
                    aria-hidden="true"
                  >
                    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                  </svg>
                </span>
                <span className="font-mono text-[10.5px] font-semibold text-white drop-shadow tabular-nums">
                  {displayLikes}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenComments}
                aria-label={`Comentarios (${commentCount})`}
                aria-expanded={commentsOpen}
                className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg"
              >
                <span
                  className={`w-9 h-9 rounded-full inline-flex items-center justify-center transition-colors ${
                    commentsOpen
                      ? 'bg-[#FF4D5A] text-white'
                      : 'bg-[#121214]/65 text-white hover:bg-[#121214]/85'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    chat_bubble_outline
                  </span>
                </span>
                <span className="font-mono text-[10.5px] font-semibold text-white drop-shadow tabular-nums">
                  {commentCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onToggleSave(place.id)}
                aria-label={isSaved ? 'Quitar de guardados' : 'Guardar lugar'}
                aria-pressed={isSaved}
                className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg"
              >
                <span
                  className={`w-9 h-9 rounded-full inline-flex items-center justify-center ${
                    isSaved ? 'bg-[#FF4D5A] text-white' : 'bg-[#121214]/65 text-white'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-[20px]"
                    style={isSaved ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    aria-hidden="true"
                  >
                    {isSaved ? 'bookmark' : 'bookmark_border'}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => onShare(place)}
                aria-label="Compartir"
                className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg"
              >
                <span className="w-9 h-9 rounded-full bg-[#121214]/65 inline-flex items-center justify-center">
                  <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                    share
                  </span>
                </span>
              </button>
            </aside>

            {/* Controles alternativos en 4 direcciones cuando está habilitado en Accesibilidad */}
            {(showNavigationControls || Boolean(interfacePrefs?.accessibleNavigation)) && (
              <nav
                aria-label="Controles alternativos de navegación en 4 direcciones"
                className="absolute left-2.5 bottom-12 z-20 grid grid-cols-3 gap-1 bg-[#121214]/85 backdrop-blur-md p-1.5 rounded-2xl border border-white/15 shadow-lg"
              >
                <span />
                <button
                  type="button"
                  onClick={() => triggerDirection('up')}
                  aria-label="Siguiente contenido (Arriba)"
                  className="w-11 h-11 rounded-xl bg-white/10 text-white hover:bg-[#FF4D5A] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    keyboard_arrow_up
                  </span>
                </button>
                <span />
                <button
                  type="button"
                  onClick={() => triggerDirection('left')}
                  aria-label="Misma categoría (Izquierda)"
                  className="w-11 h-11 rounded-xl bg-white/10 text-white hover:bg-[#FF4D5A] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    keyboard_arrow_left
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDirection('down')}
                  aria-label="Contenido anterior (Abajo)"
                  className="w-11 h-11 rounded-xl bg-white/10 text-white hover:bg-[#FF4D5A] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    keyboard_arrow_down
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDirection('right')}
                  aria-label="Zona e intereses (Derecha)"
                  className="w-11 h-11 rounded-xl bg-white/10 text-white hover:bg-[#FF4D5A] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    keyboard_arrow_right
                  </span>
                </button>
              </nav>
            )}
          </div>

          {/* Información contextual compacta en superficie oscura (también permite iniciar gestos) */}
          <section
            aria-label="Información del lugar"
            className="w-full px-3.5 pt-2 pb-2 z-20 shrink-0 bg-gradient-to-t from-[#121214] via-[#121214]/95 to-[#121214]/80 flex flex-col gap-1"
          >
            {duration > 0 && (
              <div className="flex items-center gap-2 pb-0.5">
                <div className="flex-1 h-1 bg-white/15 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#FF4D5A] transition-[width] duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="font-mono text-[10.5px] text-white/75 tabular-nums shrink-0">
                  {formatMediaTime(currentTime)} / {formatMediaTime(duration)}
                </span>
              </div>
            )}

            {interfacePrefs?.subtitles && place.creatorCaption && (
              <p className="font-body text-[11.5px] text-white/90 bg-white/10 rounded-lg px-2.5 py-1 border border-white/10">
                Subtítulo descriptivo: {place.creatorCaption}
              </p>
            )}

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h1 className="font-headline text-[21px] font-bold text-white leading-tight truncate">
                    {place.title}
                  </h1>
                  {mode !== 'general' && collectionLabel && (
                    <span className="font-body text-[11px] font-semibold text-[#FFADB5] shrink-0">
                      · {collectionLabel}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                  <p className="font-body text-[12px] font-medium text-white/80 truncate">
                    {place.categoryLabel}
                  </p>
                  {onOpenExperienceProfiles && (
                    <button
                      type="button"
                      onClick={onOpenExperienceProfiles}
                      className="font-body text-[11px] font-semibold text-[#FFADB5] hover:underline"
                    >
                      · Perfil: {activeProfileName}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {interfacePrefs?.readAloud &&
                  typeof window !== 'undefined' &&
                  'speechSynthesis' in window && (
                    <button
                      type="button"
                      onClick={() => {
                        if (readingAloud) {
                          window.speechSynthesis.cancel();
                          setReadingAloud(false);
                          return;
                        }
                        window.speechSynthesis.cancel();
                        const utterance = new SpeechSynthesisUtterance(
                          `${place.title}. ${place.categoryLabel}. ${place.shortDesc}. ${compatibility?.statusLabel || ''}, ${compatibility?.score ?? place.score} por ciento.`
                        );
                        utterance.lang = 'es-MX';
                        utterance.onend = () => setReadingAloud(false);
                        utterance.onerror = () => setReadingAloud(false);
                        setReadingAloud(true);
                        window.speechSynthesis.speak(utterance);
                      }}
                      aria-label={
                        readingAloud ? 'Detener lectura en voz alta' : 'Escuchar ficha'
                      }
                      className="w-9 h-9 rounded-lg bg-white/10 text-white hover:bg-white/20 inline-flex items-center justify-center"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {readingAloud ? 'stop_circle' : 'volume_up'}
                      </span>
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => onOpenProfile(place.id)}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 font-body text-[12px] font-semibold text-[#FF4D5A] hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] whitespace-nowrap"
                >
                  <span>Ver perfil</span>
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDescExpanded((v) => !v)}
              aria-expanded={descExpanded}
              className="text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FF4D5A] rounded"
            >
              <p
                className={`font-body text-[13px] text-white/80 leading-snug ${
                  descExpanded ? '' : 'line-clamp-2'
                }`}
              >
                {place.shortDesc || place.fullDesc}
              </p>
            </button>
          </section>
        </div>

        {/* Slot 2 (Snap siguiente ligero sin reproductor activo) */}
        <div
          aria-hidden="true"
          className="h-full w-full snap-start snap-always shrink-0 flex flex-col items-center justify-center bg-[#121214] px-6 text-center"
        >
          {nextPreviewPlace ? (
            <div className="w-full max-w-[260px] aspect-[9/16] rounded-2xl overflow-hidden border border-white/10 relative opacity-75">
              <SmartImage
                src={nextPreviewPlace.video?.thumbnailUrl || nextPreviewPlace.image}
                alt={nextPreviewPlace.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/90 to-transparent text-left">
                <p className="font-headline text-[14px] font-bold text-white truncate">
                  {nextPreviewPlace.title}
                </p>
                <p className="font-body text-[11px] text-white/75">
                  Siguiente contenido
                </p>
              </div>
            </div>
          ) : (
            <p className="font-body text-[12.5px] text-white/60">
              Sigue explorando en Diezd10
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
