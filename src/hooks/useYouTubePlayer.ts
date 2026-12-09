import { useCallback, useEffect, useRef, useState } from 'react';
import { playbackMetricsService } from '../services/playbackMetricsService';

export type YouTubePlayerLifecycleState =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'ended'
  | 'blocked'
  | 'error';

export interface YouTubePlayerErrorDetail {
  code: number;
  title: string;
  message: string;
  canRetry: boolean;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  getIframe: () => HTMLIFrameElement | null;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      host?: string;
      width?: string | number;
      height?: string | number;
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
        onError?: (event: { target: YTPlayerInstance; data: number }) => void;
        onAutoplayBlocked?: (event: { target: YTPlayerInstance }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: -1;
    ENDED: 0;
    PLAYING: 1;
    PAUSED: 2;
    BUFFERING: 3;
    CUED: 5;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YOUTUBE_IFRAME_API_URL = 'https://www.youtube.com/iframe_api';
let ytApiPromise: Promise<YTNamespace> | null = null;

export function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requiere navegador.'));
  }

  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    let settled = false;

    const finishResolve = () => {
      if (settled) return;
      if (window.YT?.Player) {
        settled = true;
        resolve(window.YT);
      }
    };

    const finishReject = (reason: Error) => {
      if (settled) return;
      settled = true;
      ytApiPromise = null;
      reject(reason);
    };

    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousReady === 'function') {
        try {
          previousReady();
        } catch {
          // ignore external callback failures
        }
      }
      finishResolve();
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${YOUTUBE_IFRAME_API_URL}"]`
    );

    if (existingScript) {
      if (window.YT?.Player) {
        finishResolve();
      } else {
        existingScript.addEventListener('error', () => {
          finishReject(new Error('No se pudo cargar la API oficial de YouTube.'));
        });
      }
      return;
    }

    const script = document.createElement('script');
    script.src = YOUTUBE_IFRAME_API_URL;
    script.async = true;
    script.referrerPolicy = 'strict-origin-when-cross-origin';
    script.onerror = () => {
      finishReject(new Error('No se pudo cargar el script de YouTube IFrame API.'));
    };

    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript?.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else {
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export function getYouTubeErrorInfo(code: number): YouTubePlayerErrorDetail {
  switch (code) {
    case 2:
      return {
        code,
        title: 'Identificador o parámetros no válidos',
        message:
          'No podemos reproducir este video dentro de Diezd10 porque el identificador o los parámetros no son válidos.',
        canRetry: false,
      };
    case 5:
      return {
        code,
        title: 'Problema de reproducción HTML5',
        message:
          'Ocurrió un problema de reproducción HTML5 en este navegador. Puedes reintentar o abrirlo directamente en YouTube.',
        canRetry: true,
      };
    case 100:
      return {
        code,
        title: 'Video no disponible',
        message:
          'Este video fue eliminado, es privado o no se encuentra disponible temporalmente.',
        canRetry: false,
      };
    case 101:
    case 150:
      return {
        code,
        title: 'Reproducción integrada restringida',
        message:
          'No podemos reproducir este video dentro de Diezd10 porque su propietario no permite la reproducción integrada.',
        canRetry: false,
      };
    case 153:
      return {
        code,
        title: 'Error de configuración de origen (153)',
        message:
          'Falta la identificación del cliente o el encabezado HTTP Referer requerido por YouTube. Puedes abrir el video directamente en YouTube.',
        canRetry: true,
      };
    default:
      return {
        code,
        title: 'No se pudo cargar el reproductor',
        message:
          'No podemos reproducir este video dentro de Diezd10 en este momento. Puedes reintentar o abrirlo directamente en YouTube.',
        canRetry: true,
      };
  }
}

export interface UseYouTubePlayerOptions {
  videoId: string;
  placeId?: string;
  title: string;
  active: boolean;
  autoplay?: boolean;
  muted?: boolean;
  onReady?: () => void;
  onPlaying?: () => void;
  onPaused?: () => void;
  onEnded?: () => void;
  onError?: (code: number) => void;
  onProgress?: (currentTime: number, duration: number) => void;
  onStateChange?: (state: YouTubePlayerLifecycleState) => void;
}

function applyOfficialIframeAttributes(iframe: HTMLIFrameElement | null, title: string) {
  if (!iframe) return;
  iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
  iframe.setAttribute('allowFullScreen', 'true');
  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  iframe.setAttribute('title', title);
  iframe.className = 'w-full h-full border-0 block';
}

export function useYouTubePlayer({
  videoId,
  placeId = 'unknown',
  title,
  active,
  autoplay = false,
  muted = true,
  onReady,
  onPlaying,
  onPaused,
  onEnded,
  onError,
  onProgress,
  onStateChange,
}: UseYouTubePlayerOptions) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const loadedVideoIdRef = useRef<string>('');
  const requestIdRef = useRef(0);
  const progressTimerRef = useRef<number | null>(null);

  const [lifecycleState, setLifecycleState] = useState<YouTubePlayerLifecycleState>('idle');
  const [errorDetail, setErrorDetail] = useState<YouTubePlayerErrorDetail | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);

  const callbacksRef = useRef({
    onReady,
    onPlaying,
    onPaused,
    onEnded,
    onError,
    onProgress,
    onStateChange,
  });
  callbacksRef.current = {
    onReady,
    onPlaying,
    onPaused,
    onEnded,
    onError,
    onProgress,
    onStateChange,
  };

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const autoplayRef = useRef(autoplay);
  autoplayRef.current = autoplay;
  const titleRef = useRef(title);
  titleRef.current = title;
  const activeRef = useRef(active);
  activeRef.current = active;
  const videoIdRef = useRef(videoId);
  videoIdRef.current = videoId;

  const updateLifecycle = useCallback((next: YouTubePlayerLifecycleState) => {
    setLifecycleState(next);
    callbacksRef.current.onStateChange?.(next);
  }, []);

  const clearProgressTimer = useCallback(() => {
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  }, []);

  const readAndEmitProgress = useCallback((player: YTPlayerInstance | null) => {
    if (!player) return;
    try {
      const ct = Number(player.getCurrentTime?.() || 0);
      const dur = Number(player.getDuration?.() || 0);
      if (Number.isFinite(ct) && Number.isFinite(dur)) {
        setCurrentTime(ct);
        setDuration(dur);
        callbacksRef.current.onProgress?.(ct, dur);
      }
    } catch {
      // ignore transient getter failures before ready
    }
  }, []);

  const destroyPlayerInstance = useCallback(() => {
    clearProgressTimer();
    playerReadyRef.current = false;
    loadedVideoIdRef.current = '';
    const currentPlayer = playerRef.current;
    playerRef.current = null;
    if (currentPlayer) {
      try {
        currentPlayer.pauseVideo?.();
      } catch {
        // ignore
      }
      try {
        currentPlayer.stopVideo?.();
      } catch {
        // ignore
      }
      try {
        currentPlayer.destroy?.();
      } catch {
        // ignore
      }
    }
    if (hostRef.current) {
      hostRef.current.innerHTML = '';
    }
  }, [clearProgressTimer]);

  // Limpieza definitiva únicamente al desmontar o cuando se fuerza reloadNonce
  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      destroyPlayerInstance();
    };
  }, [destroyPlayerInstance, reloadNonce]);

  useEffect(() => {
    const reqId = ++requestIdRef.current;

    if (!active || !videoId) {
      clearProgressTimer();
      try {
        playerRef.current?.pauseVideo?.();
      } catch {
        // ignore
      }
      if (!videoId) {
        setErrorDetail(null);
        setCurrentTime(0);
        setDuration(0);
      }
      updateLifecycle('idle');
      return;
    }

    setErrorDetail(null);
    setCurrentTime(0);
    setDuration(0);

    // Reutilizar la instancia existente de YT.Player si ya está lista
    if (playerRef.current && playerReadyRef.current) {
      if (loadedVideoIdRef.current === videoId) {
        try {
          if (mutedRef.current) playerRef.current.mute?.();
          else playerRef.current.unMute?.();
          if (autoplayRef.current) {
            playerRef.current.playVideo?.();
          } else {
            updateLifecycle('ready');
          }
          readAndEmitProgress(playerRef.current);
        } catch {
          // ignore
        }
        return;
      }

      updateLifecycle('loading');
      loadedVideoIdRef.current = videoId;
      playbackMetricsService.recordReuseTransition(placeId, videoId);
      applyOfficialIframeAttributes(
        playerRef.current.getIframe?.() || hostRef.current?.querySelector('iframe') || null,
        titleRef.current
      );
      try {
        if (mutedRef.current) playerRef.current.mute?.();
        else playerRef.current.unMute?.();
        if (autoplayRef.current) {
          playerRef.current.loadVideoById(videoId);
        } else {
          playerRef.current.cueVideoById(videoId);
        }
      } catch {
        // Si falla la reutilización directa, reinicializar abajo
        destroyPlayerInstance();
      }
      if (playerRef.current) return;
    }

    updateLifecycle('loading');
    loadedVideoIdRef.current = videoId;
    playbackMetricsService.recordInit();
    playbackMetricsService.recordLoadStart(placeId, videoId);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (requestIdRef.current !== reqId || !hostRef.current || !activeRef.current) return;

        // Evitar doble instancia si otra promesa resolvió antes
        if (playerRef.current) return;

        hostRef.current.innerHTML = '';
        const targetEl = document.createElement('div');
        targetEl.className = 'w-full h-full';
        hostRef.current.appendChild(targetEl);

        const origin =
          typeof window !== 'undefined' && window.location.origin
            ? window.location.origin
            : '';

        const playerVars: Record<string, string | number> = {
          playsinline: 1,
          controls: 1,
          enablejsapi: 1,
          rel: 0,
          autoplay: autoplayRef.current ? 1 : 0,
        };
        if (origin && origin !== 'null') {
          playerVars.origin = origin;
        }

        const instance = new YT.Player(targetEl, {
          host: 'https://www.youtube.com',
          width: '100%',
          height: '100%',
          videoId,
          playerVars,
          events: {
            onReady: (event) => {
              playerReadyRef.current = true;
              playbackMetricsService.recordReady(videoIdRef.current);
              applyOfficialIframeAttributes(
                event.target.getIframe?.() || hostRef.current?.querySelector('iframe') || null,
                titleRef.current
              );
              try {
                if (mutedRef.current) {
                  event.target.mute();
                } else {
                  event.target.unMute();
                }
              } catch {
                // ignore
              }
              if (!activeRef.current) {
                try {
                  event.target.pauseVideo();
                } catch {
                  // ignore
                }
                return;
              }
              // Si durante el boot cambió videoId, conmutar sin recrear el iframe
              const targetId = videoIdRef.current;
              if (targetId && loadedVideoIdRef.current !== targetId) {
                loadedVideoIdRef.current = targetId;
                playbackMetricsService.recordReuseTransition(placeId, targetId);
                try {
                  if (autoplayRef.current) event.target.loadVideoById(targetId);
                  else event.target.cueVideoById(targetId);
                } catch {
                  // ignore
                }
                return;
              }

              updateLifecycle('ready');
              readAndEmitProgress(event.target);
              callbacksRef.current.onReady?.();

              if (autoplayRef.current) {
                try {
                  event.target.playVideo();
                } catch {
                  // handled by onAutoplayBlocked if browser blocks
                }
              }
            },
            onStateChange: (event) => {
              if (!activeRef.current) return;
              const stateCode = event.data;

              if (stateCode === YT.PlayerState.PLAYING) {
                playbackMetricsService.recordFirstPlay(videoIdRef.current);
                updateLifecycle('playing');
                readAndEmitProgress(event.target);
                callbacksRef.current.onPlaying?.();
                clearProgressTimer();
                progressTimerRef.current = window.setInterval(() => {
                  readAndEmitProgress(playerRef.current);
                }, 250);
              } else if (stateCode === YT.PlayerState.PAUSED) {
                clearProgressTimer();
                readAndEmitProgress(event.target);
                updateLifecycle('paused');
                callbacksRef.current.onPaused?.();
              } else if (stateCode === YT.PlayerState.BUFFERING) {
                playbackMetricsService.recordBuffering();
                updateLifecycle('buffering');
              } else if (stateCode === YT.PlayerState.ENDED) {
                clearProgressTimer();
                readAndEmitProgress(event.target);
                updateLifecycle('ended');
                callbacksRef.current.onEnded?.();
              } else if (stateCode === YT.PlayerState.CUED) {
                clearProgressTimer();
                playbackMetricsService.recordReady(videoIdRef.current);
                updateLifecycle('ready');
              }
            },
            onAutoplayBlocked: () => {
              if (!activeRef.current) return;
              clearProgressTimer();
              updateLifecycle('blocked');
            },
            onError: (event) => {
              if (!activeRef.current) return;
              clearProgressTimer();
              playbackMetricsService.recordError();
              const code = Number(event.data || -1);
              setErrorDetail(getYouTubeErrorInfo(code));
              updateLifecycle('error');
              callbacksRef.current.onError?.(code);
            },
          },
        });

        playerRef.current = instance;
        applyOfficialIframeAttributes(
          instance.getIframe?.() || hostRef.current?.querySelector('iframe') || null,
          titleRef.current
        );
      })
      .catch(() => {
        if (requestIdRef.current !== reqId) return;
        clearProgressTimer();
        playbackMetricsService.recordError();
        setErrorDetail(getYouTubeErrorInfo(-1));
        updateLifecycle('error');
        callbacksRef.current.onError?.(-1);
      });
  }, [
    active,
    videoId,
    placeId,
    reloadNonce,
    destroyPlayerInstance,
    clearProgressTimer,
    readAndEmitProgress,
    updateLifecycle,
  ]);

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      if (muted) {
        player.mute();
      } else {
        player.unMute();
      }
    } catch {
      // ignore if player not ready yet
    }
  }, [muted]);

  const play = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      player.playVideo();
    } catch {
      // handled via API events
    }
  }, []);

  const pause = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      player.pauseVideo();
    } catch {
      // ignore
    }
  }, []);

  const mute = useCallback(() => {
    try {
      playerRef.current?.mute();
    } catch {
      // ignore
    }
  }, []);

  const unMute = useCallback(() => {
    try {
      playerRef.current?.unMute();
    } catch {
      // ignore
    }
  }, []);

  const retry = useCallback(() => {
    setErrorDetail(null);
    destroyPlayerInstance();
    setReloadNonce((n) => n + 1);
  }, [destroyPlayerInstance]);

  return {
    hostRef,
    lifecycleState,
    errorDetail,
    currentTime,
    duration,
    play,
    pause,
    mute,
    unMute,
    retry,
  };
}
