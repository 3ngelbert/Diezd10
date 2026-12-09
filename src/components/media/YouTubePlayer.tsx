import React, { forwardRef, useImperativeHandle } from 'react';
import {
  useYouTubePlayer,
  YouTubePlayerLifecycleState,
} from '../../hooks/useYouTubePlayer';
import { SmartImage } from '../SmartImage';

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  mute: () => void;
  unMute: () => void;
  retry: () => void;
  getState: () => YouTubePlayerLifecycleState;
}

export interface YouTubePlayerProps {
  videoId: string;
  placeId?: string;
  title: string;
  active: boolean;
  autoplay?: boolean;
  muted?: boolean;
  thumbnailUrl?: string;
  videoUrl?: string;
  className?: string;
  onReady?: () => void;
  onPlaying?: () => void;
  onPaused?: () => void;
  onEnded?: () => void;
  onError?: (code: number) => void;
  onProgress?: (currentTime: number, duration: number) => void;
  onStateChange?: (state: YouTubePlayerLifecycleState) => void;
  onNext?: () => void;
}

export const YouTubePlayer = forwardRef<YouTubePlayerHandle, YouTubePlayerProps>(
  (
    {
      videoId,
      placeId,
      title,
      active,
      autoplay = false,
      muted = true,
      thumbnailUrl,
      videoUrl,
      className = '',
      onReady,
      onPlaying,
      onPaused,
      onEnded,
      onError,
      onProgress,
      onStateChange,
      onNext,
    },
    ref
  ) => {
    const {
      hostRef,
      lifecycleState,
      errorDetail,
      play,
      pause,
      mute,
      unMute,
      retry,
    } = useYouTubePlayer({
      videoId,
      placeId,
      title,
      active,
      autoplay,
      muted,
      onReady,
      onPlaying,
      onPaused,
      onEnded,
      onError,
      onProgress,
      onStateChange,
    });

    useImperativeHandle(
      ref,
      () => ({
        play,
        pause,
        mute,
        unMute,
        retry,
        getState: () => lifecycleState,
      }),
      [play, pause, mute, unMute, retry, lifecycleState]
    );

    const watchUrl = videoUrl || `https://www.youtube.com/watch?v=${videoId}`;
    const posterSrc =
      thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    const showPosterCover =
      !active || lifecycleState === 'idle' || lifecycleState === 'loading';

    return (
      <div
        className={`relative w-full h-full bg-[#121214] overflow-hidden select-none ${className}`}
      >
        {/* Host DOM para el iframe oficial de YouTube (sin capas transparentes bloqueando controles) */}
        <div
          ref={hostRef}
          className="w-full h-full"
          aria-label={`Reproductor de YouTube: ${title}`}
        />

        {/* Portada / estado de carga mientras el reproductor aún no está listo */}
        {showPosterCover && lifecycleState !== 'error' && (
          <div className="pointer-events-none absolute inset-0 z-10 bg-[#121214]">
            <SmartImage
              src={posterSrc}
              alt={`Portada de ${title}`}
              fallbackLabel={title}
              className="w-full h-full object-cover"
            />
            {active && lifecycleState === 'loading' && (
              <div className="absolute inset-0 bg-[#121214]/45 flex flex-col items-center justify-center gap-2 px-4 text-center">
                <span
                  className="w-8 h-8 rounded-full border-2 border-white/30 border-t-[#FF4D5A] animate-spin"
                  aria-hidden="true"
                />
                <span className="font-body text-[12px] font-medium text-white">
                  Cargando reproductor…
                </span>
              </div>
            )}
          </div>
        )}

        {/* Reproducción automática bloqueada por el navegador: botón manual explícito */}
        {active && lifecycleState === 'blocked' && (
          <div className="absolute inset-0 z-20 bg-[#121214]/60 flex flex-col items-center justify-center gap-2.5 px-4 text-center">
            <button
              type="button"
              onClick={play}
              aria-label={`Reproducir video de ${title}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#FF4D5A] text-white font-body text-[13px] font-semibold shadow-lg hover:bg-[#BE1F23] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <polygon points="6 3 20 12 6 21 6 3" />
              </svg>
              <span>Reproducir video</span>
            </button>
            <p className="font-body text-[11.5px] text-white/85 max-w-[230px]">
              El navegador solicitó un toque para iniciar la reproducción.
            </p>
          </div>
        )}

        {/* Manejo de errores oficiales de YouTube (2, 5, 100, 101, 150, 153) */}
        {active && lifecycleState === 'error' && errorDetail && (
          <div
            role="alert"
            className="absolute inset-0 z-20 bg-[#121214]/95 px-4 py-5 flex flex-col items-center justify-center text-center gap-3"
          >
            <SmartImage
              src={posterSrc}
              alt={title}
              fallbackLabel={title}
              className="w-20 h-20 rounded-xl object-cover border border-white/15 opacity-80"
            />
            <div className="space-y-1 max-w-[250px]">
              <p className="font-headline text-[14px] font-bold text-white">
                {errorDetail.title}
              </p>
              <p className="font-body text-[12px] text-white/80 leading-snug">
                {errorDetail.message}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FF4D5A] text-white font-body text-[12px] font-semibold hover:bg-[#BE1F23] transition-colors"
              >
                <span>Abrir en YouTube</span>
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  open_in_new
                </span>
              </a>
              {errorDetail.canRetry && (
                <button
                  type="button"
                  onClick={retry}
                  className="px-3 py-2 rounded-lg bg-white/10 text-white font-body text-[12px] font-semibold border border-white/20 hover:bg-white/20 transition-colors"
                >
                  Reintentar
                </button>
              )}
              {onNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="px-3 py-2 rounded-lg bg-white/10 text-white font-body text-[12px] font-semibold border border-white/20 hover:bg-white/20 transition-colors"
                >
                  Siguiente publicación
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }
);

YouTubePlayer.displayName = 'YouTubePlayer';
