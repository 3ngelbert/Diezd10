import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { YouTubePlayerLifecycleState } from '../../hooks/useYouTubePlayer';
import { SmartImage } from '../SmartImage';

export interface NativeVideoPlayerHandle {
  play: () => void;
  pause: () => void;
  mute: () => void;
  unMute: () => void;
  retry: () => void;
  getState: () => YouTubePlayerLifecycleState;
}

export interface NativeVideoPlayerProps {
  src: string;
  title: string;
  active: boolean;
  autoplay?: boolean;
  muted?: boolean;
  posterUrl?: string;
  className?: string;
  showNativeControls?: boolean;
  onReady?: () => void;
  onPlaying?: () => void;
  onPaused?: () => void;
  onEnded?: () => void;
  onError?: () => void;
  onProgress?: (currentTime: number, duration: number) => void;
  onStateChange?: (state: YouTubePlayerLifecycleState) => void;
  onNext?: () => void;
}

export const NativeVideoPlayer = forwardRef<
  NativeVideoPlayerHandle,
  NativeVideoPlayerProps
>(
  (
    {
      src,
      title,
      active,
      autoplay = false,
      muted = true,
      posterUrl,
      className = '',
      showNativeControls = false,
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
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const [lifecycleState, setLifecycleState] =
      useState<YouTubePlayerLifecycleState>('idle');
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const updateState = useCallback(
      (next: YouTubePlayerLifecycleState) => {
        setLifecycleState(next);
        onStateChange?.(next);
      },
      [onStateChange]
    );

    const play = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      const promise = el.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          updateState('blocked');
        });
      }
    }, [updateState]);

    const pause = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      el.pause();
    }, []);

    const mute = useCallback(() => {
      if (videoRef.current) videoRef.current.muted = true;
    }, []);

    const unMute = useCallback(() => {
      if (videoRef.current) videoRef.current.muted = false;
    }, []);

    const retry = useCallback(() => {
      const el = videoRef.current;
      if (!el) return;
      setErrorMessage(null);
      updateState('loading');
      el.load();
      if (active && autoplay) {
        play();
      }
    }, [active, autoplay, play, updateState]);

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

    useEffect(() => {
      const el = videoRef.current;
      if (!el) return;
      el.muted = muted;
    }, [muted]);

    useEffect(() => {
      const el = videoRef.current;
      if (!el) return;

      if (!active || !src) {
        el.pause();
        if (lifecycleState !== 'idle') {
          updateState('paused');
        }
        return;
      }

      setErrorMessage(null);
      if (autoplay) {
        play();
      }
    }, [active, autoplay, src, play]);

    useEffect(() => {
      return () => {
        if (videoRef.current) {
          videoRef.current.pause();
          videoRef.current.removeAttribute('src');
          videoRef.current.load();
        }
      };
    }, []);

    const handleSurfaceTogglePlay = (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, [data-no-gesture="true"]')) return;
      const el = videoRef.current;
      if (!el || lifecycleState === 'error') return;
      if (el.paused) {
        play();
      } else {
        pause();
      }
    };

    return (
      <div
        onClick={handleSurfaceTogglePlay}
        className={`relative w-full h-full bg-[#121214] overflow-hidden select-none ${className}`}
      >
        <video
          ref={videoRef}
          src={active ? src : undefined}
          poster={posterUrl}
          playsInline
          muted={muted}
          preload="metadata"
          controls={showNativeControls}
          aria-label={`Reproductor de video: ${title}`}
          className="w-full h-full object-cover block"
          onLoadStart={() => {
            if (active) updateState('loading');
          }}
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            onProgress?.(el.currentTime || 0, el.duration || 0);
          }}
          onCanPlay={() => {
            if (lifecycleState === 'loading' || lifecycleState === 'idle') {
              updateState('ready');
            }
            onReady?.();
          }}
          onPlaying={() => {
            updateState('playing');
            onPlaying?.();
          }}
          onPause={() => {
            if (lifecycleState !== 'ended' && lifecycleState !== 'error') {
              updateState('paused');
              onPaused?.();
            }
          }}
          onWaiting={() => {
            if (active) updateState('buffering');
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            onProgress?.(el.currentTime || 0, el.duration || 0);
          }}
          onEnded={() => {
            updateState('ended');
            onEnded?.();
          }}
          onError={() => {
            setErrorMessage(
              'No pudimos reproducir este archivo de video. Verifica el formato o selecciona otro archivo.'
            );
            updateState('error');
            onError?.();
          }}
        />

        {/* Portada cuando aún no está activo */}
        {!active && posterUrl && (
          <div className="pointer-events-none absolute inset-0 z-10 bg-[#121214]">
            <SmartImage
              src={posterUrl}
              alt={`Portada de ${title}`}
              fallbackLabel={title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Indicador discreto de pausa / toque para reproducir (no bloquea gestos) */}
        {active && (lifecycleState === 'paused' || lifecycleState === 'blocked') && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#121214]/25">
            <button
              type="button"
              data-no-gesture="true"
              onClick={play}
              aria-label={`Reproducir ${title}`}
              className="pointer-events-auto w-14 h-14 rounded-full bg-[#FF4D5A] text-white inline-flex items-center justify-center shadow-xl hover:bg-[#BE1F23] active:scale-95 transition-transform"
            >
              <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
                play_arrow
              </span>
            </button>
          </div>
        )}

        {active && lifecycleState === 'buffering' && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span
              className="w-8 h-8 rounded-full border-2 border-white/30 border-t-[#FF4D5A] animate-spin"
              aria-hidden="true"
            />
          </div>
        )}

        {active && lifecycleState === 'error' && (
          <div
            role="alert"
            data-no-gesture="true"
            className="absolute inset-0 z-30 bg-[#121214]/95 px-5 py-6 flex flex-col items-center justify-center text-center gap-3"
          >
            <span className="material-symbols-outlined text-[32px] text-[#FF4D5A]" aria-hidden="true">
              error_outline
            </span>
            <p className="font-headline text-[14px] font-bold text-white">
              Error de reproducción local/HTML5
            </p>
            <p className="font-body text-[12px] text-white/80 max-w-[250px]">
              {errorMessage || 'Ocurrió un error al cargar el video.'}
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              <button
                type="button"
                onClick={retry}
                className="px-3.5 py-2 rounded-lg bg-[#FF4D5A] text-white text-[12px] font-semibold"
              >
                Reintentar
              </button>
              {onNext && (
                <button
                  type="button"
                  onClick={onNext}
                  className="px-3.5 py-2 rounded-lg bg-white/10 text-white text-[12px] font-semibold border border-white/20"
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

NativeVideoPlayer.displayName = 'NativeVideoPlayer';
