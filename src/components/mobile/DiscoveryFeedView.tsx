import React, { useCallback, useEffect, useRef, useState } from 'react';
import { D10_IMAGES, DiscoveryPlace } from '../../data/diezd10Data';
import { YouTubePlayerLifecycleState } from '../../hooks/useYouTubePlayer';
import { YouTubePlayer, YouTubePlayerHandle } from '../media/YouTubePlayer';
import { SmartImage } from '../SmartImage';

interface DiscoveryFeedViewProps {
  places: DiscoveryPlace[];
  currentIndex: number;
  active: boolean;
  likedIds: string[];
  onChangeIndex: (index: number) => void;
  onToggleLike: (placeId: string) => void;
  onSearchSubmit: (query: string) => void;
  onOpenProfile: (placeId: string) => void;
  onOpenCompatibility: (place: DiscoveryPlace) => void;
  onShare: (place: DiscoveryPlace) => void;
}

function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const DiscoveryFeedView: React.FC<DiscoveryFeedViewProps> = ({
  places,
  currentIndex,
  active,
  likedIds,
  onChangeIndex,
  onToggleLike,
  onSearchSubmit,
  onOpenProfile,
  onOpenCompatibility,
  onShare,
}) => {
  const [searchText, setSearchText] = useState('');
  const [isMuted, setIsMuted] = useState(true);
  const [playerState, setPlayerState] = useState<YouTubePlayerLifecycleState>('idle');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [beatActive, setBeatActive] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);

  const playerRef = useRef<YouTubePlayerHandle | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const lastWheelNavRef = useRef<number>(0);

  const safePlaces = places.length > 0 ? places : [];
  const safeIndex =
    safePlaces.length > 0 ? ((currentIndex % safePlaces.length) + safePlaces.length) % safePlaces.length : 0;
  const place = safePlaces[safeIndex];

  const goPrev = useCallback(() => {
    if (safePlaces.length <= 1) return;
    onChangeIndex((safeIndex - 1 + safePlaces.length) % safePlaces.length);
  }, [onChangeIndex, safeIndex, safePlaces.length]);

  const goNext = useCallback(() => {
    if (safePlaces.length <= 1) return;
    onChangeIndex((safeIndex + 1) % safePlaces.length);
  }, [onChangeIndex, safeIndex, safePlaces.length]);

  useEffect(() => {
    setPlayerState('idle');
    setCurrentTime(0);
    setDuration(0);
  }, [place?.id]);

  useEffect(() => {
    if (!active) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, goNext, goPrev]);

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
  const displayLikes = isLiked
    ? (place.likes + 1).toLocaleString('en-US')
    : place.likesDisplay;

  const hasYouTubeVideo =
    place.video?.provider === 'youtube' && Boolean(place.video.youtubeId);

  const handleLikeClick = () => {
    onToggleLike(place.id);
    if (!isLiked) {
      setBeatActive(true);
      window.setTimeout(() => setBeatActive(false), 400);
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

  const handleVoiceClick = () => {
    setVoiceActive(true);
    const sampleQuery = '¿Qué puedo hacer este fin de semana en Guanajuato?';
    setSearchText(sampleQuery);
    window.setTimeout(() => {
      setVoiceActive(false);
      onSearchSubmit(sampleQuery);
    }, 450);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1) {
      touchStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || e.changedTouches.length === 0) return;
    const deltaY = touchStartYRef.current - e.changedTouches[0].clientY;
    touchStartYRef.current = null;
    if (Math.abs(deltaY) < 48) return;
    if (deltaY > 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 30) return;
    const now = Date.now();
    if (now - lastWheelNavRef.current < 550) return;
    lastWheelNavRef.current = now;
    if (e.deltaY > 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  const progressPct =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onWheel={handleWheel}
      className="flex-1 bg-[#121214] flex flex-col justify-between pb-[76px] overflow-hidden h-[calc(100dvh-44px)] min-h-[560px]"
    >
      {/* Buscador superior con contraste claro */}
      <header className="px-3.5 pt-2.5 pb-1.5 z-20 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit(
              searchText.trim() || '¿Qué puedo hacer este fin de semana en Guanajuato?'
            );
          }}
          className="flex items-center gap-2 bg-white/95 rounded-full px-3.5 min-h-[42px] border border-[#E4E4E7] shadow-md"
        >
          <button
            type="submit"
            aria-label="Ejecutar búsqueda"
            className="text-[#121214] shrink-0 flex items-center justify-center"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </button>
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            aria-label="¿Qué quieres descubrir hoy?"
            placeholder="¿Qué quieres descubrir hoy?"
            className="w-full bg-transparent border-0 p-0 text-[14px] text-[#121214] placeholder:text-[#5E5E66] focus:ring-0 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleVoiceClick}
            aria-label="Buscar por voz"
            className={`shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
              voiceActive ? 'bg-[#FFF0F1] text-[#FF4D5A]' : 'text-[#121214] hover:bg-[#E4E4E7]/50'
            }`}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" x2="12" y1="19" y2="22" />
            </svg>
          </button>
        </form>
      </header>

      {/* Zona audiovisual central 9:16 + controles laterales sin obstruir YouTube */}
      <div className="flex-1 min-h-0 flex items-center justify-between gap-1.5 px-2 py-1">
        {/* Columna izquierda: navegación vertical entre publicaciones */}
        <div className="w-10 shrink-0 flex flex-col items-center justify-center gap-2.5 z-20">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Video anterior"
            className="w-10 h-10 rounded-full bg-white/10 text-white border border-white/20 inline-flex items-center justify-center hover:bg-white/20 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              keyboard_arrow_up
            </span>
          </button>

          <span
            className="font-mono text-[11px] font-semibold text-white/75 tabular-nums"
            aria-live="polite"
          >
            {safeIndex + 1}/{safePlaces.length}
          </span>

          <button
            type="button"
            onClick={goNext}
            aria-label="Siguiente video"
            className="w-10 h-10 rounded-full bg-white/10 text-white border border-white/20 inline-flex items-center justify-center hover:bg-white/20 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              keyboard_arrow_down
            </span>
          </button>
        </div>

        {/* Escenario central 9:16 respetando dimensiones y controles oficiales */}
        <div
          className="flex-1 h-full min-h-0 flex items-center justify-center"
          style={{ containerType: 'size' }}
        >
          <div
            className="relative aspect-[9/16] w-[min(100cqw,calc(100cqh*9/16))] h-[min(100cqh,calc(100cqw*16/9))] rounded-2xl overflow-hidden border border-white/15 bg-[#121214] shadow-2xl"
          >
            {hasYouTubeVideo && place.video?.youtubeId ? (
              <YouTubePlayer
                key={place.id}
                ref={playerRef}
                videoId={place.video.youtubeId}
                title={place.title}
                active={active}
                autoplay={true}
                muted={isMuted}
                thumbnailUrl={place.video.thumbnailUrl || place.image}
                videoUrl={place.video.videoUrl}
                onProgress={(ct, dur) => {
                  setCurrentTime(ct);
                  setDuration(dur);
                }}
                onStateChange={setPlayerState}
                onNext={goNext}
              />
            ) : (
              <SmartImage
                src={place.image}
                alt={place.title}
                fallbackLabel={place.title}
                className="w-full h-full object-cover"
              />
            )}
          </div>
        </div>

        {/* Columna derecha: Compatibilidad D10, Sonido, Perfil, Me encanta y Compartir */}
        <aside
          aria-label="Acciones de la publicación"
          className="w-[52px] shrink-0 flex flex-col items-center justify-center gap-3.5 z-20"
        >
          <button
            type="button"
            onClick={() => onOpenCompatibility(place)}
            aria-haspopup="dialog"
            aria-label={`${place.score}% de compatibilidad D10 de demostración. Toca para consultar detalles.`}
            className="d10-ring-halo relative w-[48px] h-[48px] rounded-full bg-[#121214]/90 flex items-center justify-center active:scale-95 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <svg viewBox="0 0 36 36" className="w-[48px] h-[48px] -rotate-90" aria-hidden="true">
              <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="3" />
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke="#FF4D5A"
                strokeWidth="3"
                strokeDasharray="94.25"
                strokeDashoffset={+(94.25 * (1 - place.score / 100)).toFixed(2)}
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
              <span className="font-headline text-[10px] font-extrabold text-white tracking-tight">
                D10
              </span>
              <span className="font-mono text-[10px] font-semibold text-white tabular-nums">
                {place.score}%
              </span>
            </span>
          </button>

          {hasYouTubeVideo && (
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={isMuted ? 'Activar sonido del video' : 'Silenciar video'}
              aria-pressed={!isMuted}
              className="flex flex-col items-center gap-0.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg p-1"
            >
              <span
                className={`w-10 h-10 rounded-full border inline-flex items-center justify-center transition-colors ${
                  isMuted
                    ? 'bg-white/10 border-white/25 text-white hover:bg-white/20'
                    : 'bg-[#FF4D5A] border-[#FF4D5A] text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {isMuted ? 'volume_off' : 'volume_up'}
                </span>
              </span>
              <span className="font-body text-[10px] font-medium text-white/85">
                {isMuted ? 'Sonido' : 'Activo'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenProfile(place.id)}
            aria-label={`Abrir perfil público de ${place.title}`}
            className="w-10 h-10 rounded-full border-2 border-white/80 overflow-hidden shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <SmartImage
              src={place.image || D10_IMAGES.avatar}
              alt={place.title}
              fallbackLabel={place.title}
              className="w-full h-full object-cover"
            />
          </button>

          <button
            type="button"
            onClick={handleLikeClick}
            aria-label="Me encanta"
            aria-pressed={isLiked}
            className="flex flex-col items-center gap-0.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg p-1"
          >
            <svg
              width="26"
              height="26"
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
            <span className="font-mono text-[10.5px] font-semibold text-white tabular-nums">
              {displayLikes}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onShare(place)}
            aria-label="Compartir publicación"
            className="flex flex-col items-center gap-0.5 text-white hover:text-[#FF4D5A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg p-1"
          >
            <svg
              width="25"
              height="25"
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
        </aside>
      </div>

      {/* Información del lugar organizada debajo del reproductor (sin cubrir controles de YouTube) */}
      <section
        aria-label="Detalles del lugar"
        className="px-3.5 pt-1.5 pb-1.5 z-20 shrink-0 flex flex-col gap-1 bg-gradient-to-t from-[#121214] via-[#121214]/95 to-transparent"
      >
        {/* Barra de progreso real medida vía getCurrentTime() / getDuration() */}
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

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenCompatibility(place)}
            aria-haspopup="dialog"
            className="d10-capsule inline-flex items-center gap-2 h-9 px-2.5 rounded-full border border-[#FFADB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <span className="d10-circle w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0">
              <img
                src={D10_IMAGES.logoD10}
                alt="D10"
                referrerPolicy="no-referrer"
                className="w-[15px] h-auto object-contain brightness-0 invert"
              />
            </span>
            <span className="flex flex-col text-left leading-none gap-0.5">
              <span className="font-body text-[11.5px] font-bold text-[#202024]">
                Distintivo D10
              </span>
              <span className="font-body text-[10px] font-medium text-[#95545C]">
                {place.distintivoSubtitle}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenProfile(place.id)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 font-body text-[12px] font-semibold text-[#FF4D5A] hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] shrink-0 whitespace-nowrap"
          >
            <span>Ver perfil público</span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <h1 className="font-headline text-[18px] font-bold text-white leading-tight truncate">
            {place.title}
          </h1>
          {playerState === 'playing' && (
            <span className="font-mono text-[10px] font-semibold text-emerald-400 shrink-0">
              En reproducción
            </span>
          )}
        </div>

        <p className="font-body text-[11.5px] font-medium text-white/85 truncate">
          {place.categoryLabel}
        </p>

        <p className="font-body text-[12px] text-white/75 line-clamp-2 leading-snug">
          {place.creatorHandle ? (
            <>
              <span className="font-semibold text-white">{place.creatorHandle}</span> ·{' '}
            </>
          ) : null}
          {place.creatorCaption}
        </p>
      </section>
    </div>
  );
};
