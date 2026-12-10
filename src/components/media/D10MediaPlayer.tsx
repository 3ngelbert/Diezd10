import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { VideoSource } from '../../data/diezd10Data';
import { YouTubePlayerLifecycleState } from '../../hooks/useYouTubePlayer';
import { SmartImage } from '../SmartImage';
import {
  NativeVideoPlayer,
  NativeVideoPlayerHandle,
} from './NativeVideoPlayer';
import { YouTubePlayer, YouTubePlayerHandle } from './YouTubePlayer';

export interface D10MediaPlayerHandle {
  play: () => void;
  pause: () => void;
  mute: () => void;
  unMute: () => void;
  retry: () => void;
  getState: () => YouTubePlayerLifecycleState;
}

export interface D10MediaPlayerProps {
  source?: VideoSource;
  title: string;
  fallbackImage: string;
  active: boolean;
  autoplay?: boolean;
  muted?: boolean;
  className?: string;
  showNativeControls?: boolean;
  onReady?: () => void;
  onPlaying?: () => void;
  onPaused?: () => void;
  onEnded?: () => void;
  onError?: (code?: number) => void;
  onProgress?: (currentTime: number, duration: number) => void;
  onStateChange?: (state: YouTubePlayerLifecycleState) => void;
  onNext?: () => void;
}

export const D10MediaPlayer = forwardRef<D10MediaPlayerHandle, D10MediaPlayerProps>(
  (
    {
      source,
      title,
      fallbackImage,
      active,
      autoplay = false,
      muted = true,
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
    const youtubeRef = useRef<YouTubePlayerHandle | null>(null);
    const nativeRef = useRef<NativeVideoPlayerHandle | null>(null);

    const provider = source?.provider || 'none';
    const html5Src = source?.playbackUrl || source?.videoUrl || '';

    useImperativeHandle(
      ref,
      () => ({
        play: () => {
          if (provider === 'youtube') youtubeRef.current?.play();
          else if (provider === 'html5') nativeRef.current?.play();
        },
        pause: () => {
          if (provider === 'youtube') youtubeRef.current?.pause();
          else if (provider === 'html5') nativeRef.current?.pause();
        },
        mute: () => {
          if (provider === 'youtube') youtubeRef.current?.mute();
          else if (provider === 'html5') nativeRef.current?.mute();
        },
        unMute: () => {
          if (provider === 'youtube') youtubeRef.current?.unMute();
          else if (provider === 'html5') nativeRef.current?.unMute();
        },
        retry: () => {
          if (provider === 'youtube') youtubeRef.current?.retry();
          else if (provider === 'html5') nativeRef.current?.retry();
        },
        getState: () => {
          if (provider === 'youtube') return youtubeRef.current?.getState() || 'idle';
          if (provider === 'html5') return nativeRef.current?.getState() || 'idle';
          return 'idle';
        },
      }),
      [provider]
    );

    if (provider === 'youtube' && source?.youtubeId) {
      return (
        <YouTubePlayer
          ref={youtubeRef}
          videoId={source.youtubeId}
          placeId={source.profileId}
          title={title}
          active={active}
          autoplay={autoplay}
          muted={muted}
          thumbnailUrl={source.thumbnailUrl || fallbackImage}
          videoUrl={source.videoUrl || source.originalUrl}
          className={className}
          onReady={onReady}
          onPlaying={onPlaying}
          onPaused={onPaused}
          onEnded={onEnded}
          onError={(code) => onError?.(code)}
          onProgress={onProgress}
          onStateChange={onStateChange}
          onNext={onNext}
        />
      );
    }

    if (provider === 'html5' && html5Src) {
      return (
        <NativeVideoPlayer
          ref={nativeRef}
          src={html5Src}
          title={title}
          active={active}
          autoplay={autoplay}
          muted={muted}
          posterUrl={source?.thumbnailUrl || fallbackImage}
          className={className}
          showNativeControls={showNativeControls}
          onReady={onReady}
          onPlaying={onPlaying}
          onPaused={onPaused}
          onEnded={onEnded}
          onError={onError}
          onProgress={onProgress}
          onStateChange={onStateChange}
          onNext={onNext}
        />
      );
    }

    if (provider === 'facebook' || provider === 'tiktok') {
      return (
        <div className={`relative w-full h-full bg-[#121214] overflow-hidden ${className}`}>
          <SmartImage
            src={source?.thumbnailUrl || fallbackImage}
            alt={title}
            fallbackLabel={title}
            className="w-full h-full object-cover opacity-50"
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center gap-2 bg-[#121214]/55">
            <span className="font-headline text-[14px] font-bold text-white">
              Contrato preparado para {provider === 'facebook' ? 'Facebook' : 'TikTok'}
            </span>
            <p className="font-body text-[12px] text-white/80 max-w-[240px]">
              Reproductor no habilitado en esta etapa. Usa YouTube o video HTML5 propio.
            </p>
            {(source?.originalUrl || source?.videoUrl) && (
              <a
                href={source.originalUrl || source.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-lg bg-[#FF4D5A] text-white text-[12px] font-semibold"
              >
                Abrir enlace externo
              </a>
            )}
          </div>
        </div>
      );
    }

    return (
      <SmartImage
        src={fallbackImage}
        alt={title}
        fallbackLabel={title}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }
);

D10MediaPlayer.displayName = 'D10MediaPlayer';
