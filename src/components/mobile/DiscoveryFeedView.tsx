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
  visitorRemaining?: number | null;
  visitorLimit?: number;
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
  visitorRemaining = null,
  visitorLimit = 10,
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
  const slot1Ref = useRef<HTMLDivElement | null>(null);
  const isResettingScrollRef = useRef(false);
  const isUserScrollingRef = useRef(false);
  const snapPendingRef = useRef(false);
  const scrollSettleTimerRef = useRef<number | null>(null);
  const snapFallbackTimerRef = useRef<number | null>(null);
  const placeIdRef = useRef(place?.id);
  placeIdRef.current = place?.id;

  const wasPlayingBeforeOverlayRef = useRef(false);
  const prevPausedByOverlayRef = useRef(false);

  const gesturesDisabled = !active || commentsOpen || pausedByOverlay;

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

  // Centrado exacto por offsetTop real del Slot 1
  const resetScrollToCenter = useCallback(() => {
    const el = scrollContainerRef.current;
    const slot1 = slot1Ref.current;
    if (!el || !slot1) return;
    const targetTop = slot1.offsetTop;
    if (targetTop <= 0 && el.clientHeight <= 0) return;

    isResettingScrollRef.current = true;
    snapPendingRef.current = false;
    isUserScrollingRef.current = false;
    el.scrollTo({ top: targetTop || el.clientHeight, behavior: 'auto' });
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
      // No interferir si hay scroll activo o inercia en curso o el tab está inactivo
      if (
        !active ||
        snapPendingRef.current ||
        isUserScrollingRef.current ||
        isResettingScrollRef.current
      ) {
        return;
      }
      resetScrollToCenter();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [active, resetScrollToCenter]);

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
    const slot1 = slot1Ref.current;
    if (
      !el ||
      !slot1 ||
      isResettingScrollRef.current ||
      snapPendingRef.current ||
      gesturesDisabled
    ) {
      isUserScrollingRef.current = false;
      return;
    }
    const centerTop = slot1.offsetTop || el.clientHeight;
    const h = el.clientHeight;
    if (h <= 0) return;

    const top = el.scrollTop;
    const delta = top - centerTop;

    const triggerWithBounceFallback = (cb: () => void) => {
      snapPendingRef.current = true;
      isUserScrollingRef.current = false;
      const originId = placeIdRef.current;
      cb();
      if (snapFallbackTimerRef.current !== null) {
        window.clearTimeout(snapFallbackTimerRef.current);
      }
      snapFallbackTimerRef.current = window.setTimeout(() => {
        if (placeIdRef.current === originId && scrollContainerRef.current && slot1Ref.current) {
          isResettingScrollRef.current = true;
          scrollContainerRef.current.scrollTo({
            top: slot1Ref.current.offsetTop || el.clientHeight,
            behavior: 'smooth',
          });
          window.setTimeout(() => {
            isResettingScrollRef.current = false;
            snapPendingRef.current = false;
          }, 260);
        } else {
          snapPendingRef.current = false;
        }
      }, 150);
    };

    if (delta >= h * 0.62) {
      triggerWithBounceFallback(onSwipeUp);
    } else if (delta <= -h * 0.62) {
      triggerWithBounceFallback(onSwipeDown);
    } else {
      isUserScrollingRef.current = false;
      if (Math.abs(delta) > 4) {
        isResettingScrollRef.current = true;
        el.scrollTo({ top: centerTop, behavior: 'smooth' });
        window.setTimeout(() => {
          isResettingScrollRef.current = false;
        }, 200);
      }
    }
  }, [gesturesDisabled, onSwipeUp, onSwipeDown]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const onNativeScrollEnd = () => {
      if (scrollSettleTimerRef.current !== null) {
        window.clearTimeout(scrollSettleTimerRef.current);
        scrollSettleTimerRef.current = null;
      }
      evaluateSnapResolution();
    };
    el.addEventListener('scrollend', onNativeScrollEnd);
    return () => el.removeEventListener('scrollend', onNativeScrollEnd);
  }, [evaluateSnapResolution]);

  const handleContainerScroll = () => {
    if (isResettingScrollRef.current || snapPendingRef.current) return;
    isUserScrollingRef.current = true;
    if (visualIntroActive) {
      onDismissVisualIntro();
    }
    if (scrollSettleTimerRef.current !== null) {
      window.clearTimeout(scrollSettleTimerRef.current);
    }
    scrollSettleTimerRef.current = window.setTimeout(() => {
      evaluateSnapResolution();
    }, 160);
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
  const hasVisibleLikes = Boolean(place.likesDisplay) || place.isDemoMetrics === true;
  const displayLikes = hasVisibleLikes
    ? isLiked
      ? (place.likes + 1).toLocaleString('en-US')
      : place.likesDisplay
    : isLiked
      ? '1'
      : '';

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
    <div className="relative w-full flex-1 min-h-0 bg-[#121214] flex flex-col justify-between overflow-hidden select-none">
      {/* Buscador contextual ligero (sin contador visible de visitante) */}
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

      {/* Contenedor común CSS Scroll Snap */}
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
        {/* Slot 0 (Anterior) */}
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
                <p className="font-body text-[11px] text-white/75">Publicación anterior</p>
              </div>
            </div>
          ) : (
            <p className="font-body text-[12.5px] text-white/60">
              Inicio de tu recorrido en Diezd10
            </p>
          )}
        </div>

        {/* Slot 1 (Slide activo principal: sin transform animation en el contenedor de snap) */}
        <div
          ref={slot1Ref}
          className="h-full w-full snap-start snap-always shrink-0 flex flex-col justify-between relative"
        >
          <div
            className={`flex-1 min-h-0 w-full flex flex-col justify-between relative ${transitionClass} ${
              showNudgeAnimation ? 'd10-intro-nudge' : ''
            }`}
            style={{
              transform:
                dragOffset.x !== 0 ? `translate3d(${dragOffset.x}px, 0, 0)` : undefined,
              transition:
                dragOffset.x === 0 ? 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
            }}
          >
            {/* Escenario audiovisual protagonista + laterales */}
            <div
              className="relative flex-1 min-h-0 w-full flex items-stretch justify-center"
              style={{ containerType: 'size' }}
            >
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

              {/* Reproductor reutilizable por provider: YT.Player se reutiliza entre videos */}
              <div className="relative aspect-[9/16] w-[min(calc(100cqw-56px),calc(100cqh*9/16))] h-[min(100cqh,calc(calc(100cqw-56px)*16/9))] self-center bg-[#121214] overflow-hidden shrink-0">
                <D10MediaPlayer
                  key={place.video?.provider || 'none'}
                  ref={playerRef}
                  source={
                    place.video
                      ? { ...place.video, profileId: place.id }
                      : undefined
                  }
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

              {/* Distintivo D10 temporal */}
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

              {visualIntroActive && (
                <div
                  role="status"
                  aria-live="polite"
                  className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[#121214]/92 backdrop-blur-md text-white font-body text-[12px] font-semibold border border-[#FFADB5]/50 shadow-lg whitespace-nowrap flex items-center gap-1.5"
                >
                  <span
                    className="material-symbols-outlined text-[15px] text-[#FF4D5A]"
                    aria-hidden="true"
                  >
                    swipe_vertical
                  </span>
                  <span>Desliza para descubrir más</span>
                </div>
              )}

              {directionalNotice && !visualIntroActive && (
                <div
                  role="status"
                  aria-live="polite"
                  className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-[#121214]/90 backdrop-blur-md text-white font-body text-[12px] font-semibold border border-white/20 shadow-lg whitespace-nowrap"
                >
                  {directionalNotice}
                </div>
              )}

              {/* Acciones laterales ligeras (iconos lineales limpios 20-24px con hit area >=44px) */}
              <aside
                aria-label="Acciones sociales"
                className="absolute right-1.5 bottom-6 z-20 flex flex-col items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => onOpenCompatibility(place)}
                  aria-haspopup="dialog"
                  aria-label={`Compatibilidad D10 ${compatibility?.score ?? place.score}% (${compatibility?.statusLabel || 'Calculada'}). Toca para ver detalle.`}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-full"
                >
                  <span className="d10-ring-halo relative w-9 h-9 rounded-full bg-[#121214]/85 border border-[#FF4D5A]/75 flex flex-col items-center justify-center leading-none">
                    <span className="font-headline text-[8.5px] font-extrabold text-white">
                      D10
                    </span>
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
                    className={`min-w-[44px] min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] ${
                      isMuted ? 'text-white/95' : 'text-[#FF4D5A]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      {isMuted ? 'volume_off' : 'volume_up'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLikeClick}
                  aria-label="Me encanta"
                  aria-pressed={isLiked}
                  className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                >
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
                  {displayLikes && (
                    <span className="font-mono text-[10.5px] font-semibold text-white tabular-nums">
                      {displayLikes}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onOpenComments}
                  aria-label={`Comentarios (${commentCount})`}
                  aria-expanded={commentsOpen}
                  className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] ${
                    commentsOpen ? 'text-[#FF4D5A]' : 'text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    chat_bubble_outline
                  </span>
                  <span className="font-mono text-[10.5px] font-semibold text-white tabular-nums">
                    {commentCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleSave(place.id)}
                  aria-label={isSaved ? 'Gestionar destinos o guardados' : 'Guardar lugar'}
                  aria-pressed={isSaved}
                  className={`min-w-[44px] min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] ${
                    isSaved ? 'text-[#FF4D5A]' : 'text-white'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-[23px]"
                    style={isSaved ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    aria-hidden="true"
                  >
                    {isSaved ? 'bookmark' : 'bookmark_border'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onShare(place)}
                  aria-label="Compartir"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                >
                  <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                    share
                  </span>
                </button>
              </aside>

              {(showNavigationControls || Boolean(interfacePrefs?.accessibleNavigation)) && (
                <nav
                  aria-label="Controles alternativos de navegación en 4 direcciones"
                  className="absolute left-2.5 bottom-6 z-20 grid grid-cols-3 gap-1 bg-[#121214]/85 backdrop-blur-md p-1.5 rounded-2xl border border-white/15 shadow-lg"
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

            {/* Franja informativa simplificada y clicable: foto circular + nombre/categoría/descripción -> abre perfil público */}
            <section
              aria-label="Información del lugar"
              className="w-full px-3.5 pt-1.5 pb-2 z-20 shrink-0 bg-gradient-to-t from-[#121214] via-[#121214]/95 to-[#121214]/80 flex flex-col gap-1"
            >
              {/* Reserva altura estable para barra de progreso para evitar saltos en Slot 1 */}
              <div
                className={`flex items-center gap-2 h-4 transition-opacity ${
                  duration > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
                aria-hidden={duration <= 0}
              >
                <div className="flex-1 h-1 bg-white/15 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#FF4D5A] transition-[width] duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] text-white/75 tabular-nums shrink-0">
                  {formatMediaTime(currentTime)} / {formatMediaTime(duration)}
                </span>
              </div>

              {interfacePrefs?.subtitles && place.creatorCaption && (
                <p className="font-body text-[11px] text-white/90 bg-white/10 rounded-lg px-2.5 py-1 border border-white/10 line-clamp-2">
                  Subtítulo descriptivo: {place.creatorCaption}
                </p>
              )}

              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenProfile(place.id)}
                  aria-label={`Abrir perfil público de ${place.title}`}
                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left rounded-xl p-1 -ml-1 hover:bg-white/10 active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
                >
                  <div className="w-11 h-11 rounded-full overflow-hidden border border-white/25 bg-[#252529] shrink-0">
                    <SmartImage
                      src={place.image}
                      alt={place.title}
                      fallbackLabel={place.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h1 className="font-headline text-[19px] font-bold text-white leading-tight truncate">
                        {place.title}
                      </h1>
                      {mode !== 'general' && collectionLabel && (
                        <span className="font-body text-[11px] font-semibold text-[#FFADB5] shrink-0">
                          · {collectionLabel}
                        </span>
                      )}
                    </div>
                    <p className="font-body text-[12px] font-medium text-white/80 truncate mt-0.5">
                      {place.categoryLabel}
                    </p>
                    <p className="font-body text-[12px] text-white/75 leading-snug line-clamp-2 mt-0.5 min-h-[32px]">
                      {place.shortDesc || place.fullDesc}
                    </p>
                  </div>
                </button>

                <div className="flex flex-col items-end gap-1 shrink-0 pt-1">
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

                  {onOpenExperienceProfiles && (
                    <button
                      type="button"
                      onClick={onOpenExperienceProfiles}
                      className="font-body text-[10.5px] font-semibold text-[#FFADB5] hover:underline px-1.5 py-0.5 rounded bg-white/5"
                    >
                      {activeProfileName}
                    </button>
                  )}

                  {descExpanded && (
                    <span className="sr-only">Descripción expandida</span>
                  )}
                </div>
              </div>

              {visitorRemaining !== null &&
                visitorRemaining !== undefined &&
                visitorRemaining <= 3 && (
                  <p
                    role="status"
                    className="font-mono text-[10.5px] text-white/75 pt-0.5 flex items-center justify-between gap-2"
                  >
                    <span>
                      {visitorRemaining === 0
                        ? `Límite de ${visitorLimit} contenidos gratuitos alcanzado`
                        : `Te ${visitorRemaining === 1 ? 'queda' : 'quedan'} ${visitorRemaining} de ${visitorLimit} contenidos gratuitos`}
                    </span>
                  </p>
                )}
            </section>
          </div>
        </div>

        {/* Slot 2 (Siguiente) */}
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
                <p className="font-body text-[11px] text-white/75">Siguiente contenido</p>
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
