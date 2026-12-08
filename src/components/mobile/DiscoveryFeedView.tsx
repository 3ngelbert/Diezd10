import React, { useEffect, useState } from 'react';
import { D10_IMAGES, DiscoveryPlace } from '../../data/diezd10Data';
import { SmartImage } from '../SmartImage';

interface DiscoveryFeedViewProps {
  places: DiscoveryPlace[];
  currentIndex: number;
  likedIds: string[];
  onChangeIndex: (index: number) => void;
  onToggleLike: (placeId: string) => void;
  onSearchSubmit: (query: string) => void;
  onOpenProfile: (placeId: string) => void;
  onOpenCompatibility: (place: DiscoveryPlace) => void;
  onShare: (place: DiscoveryPlace) => void;
}

export const DiscoveryFeedView: React.FC<DiscoveryFeedViewProps> = ({
  places,
  currentIndex,
  likedIds,
  onChangeIndex,
  onToggleLike,
  onSearchSubmit,
  onOpenProfile,
  onOpenCompatibility,
  onShare,
}) => {
  const [searchText, setSearchText] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(18);
  const [beatActive, setBeatActive] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);

  const place = places[currentIndex] || places[0];
  const isLiked = likedIds.includes(place.id);
  const displayLikes = isLiked
    ? (place.likes + 1).toLocaleString('en-US')
    : place.likesDisplay;

  useEffect(() => {
    setIsPlaying(false);
    setProgress(12);
  }, [place.id]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setProgress((prev) => (prev >= 100 ? 0 : prev + 2));
    }, 300);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const handleLikeClick = () => {
    onToggleLike(place.id);
    if (!isLiked) {
      setBeatActive(true);
      window.setTimeout(() => setBeatActive(false), 400);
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

  return (
    <div className="relative flex-1 bg-[#121214] flex flex-col justify-between pb-20 overflow-hidden min-h-[calc(100vh-44px)]">
      {/* Encabezado flotante sobre el video con buscador de fondo claro */}
      <header className="absolute top-0 left-0 right-0 px-3.5 pt-3 pb-2 z-30">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit(
              searchText.trim() || '¿Qué puedo hacer este fin de semana en Guanajuato?'
            );
          }}
          className="flex items-center gap-2 bg-white/95 rounded-full px-3.5 min-h-[44px] border border-[#E4E4E7] shadow-md"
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

      {/* Contenedor de video protagonista */}
      <div className="absolute inset-0 bg-[#121214] overflow-hidden">
        <SmartImage
          src={place.image}
          alt={`Video de ${place.title}`}
          fallbackLabel={place.title}
          className={`w-full h-full object-cover transition-transform duration-700 ${
            isPlaying ? 'scale-105' : 'scale-100'
          }`}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121214] via-[#121214]/35 to-transparent" />
      </div>

      {/* Subtítulos accesibles en vivo cuando el video está en reproducción */}
      {isPlaying && (
        <div className="absolute top-[56%] left-1/2 -translate-x-1/2 z-20 w-[85%] max-w-[320px] px-3 py-1.5 rounded-lg bg-[#121214]/85 border border-white/15 text-center">
          <p className="text-[12px] text-white font-medium leading-snug">
            {place.creatorCaption}
          </p>
          <div className="mt-1.5 h-1 w-full bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#FF4D5A] transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Botón central de reproducción */}
      <button
        type="button"
        onClick={() => setIsPlaying((p) => !p)}
        aria-label={isPlaying ? 'Pausar video' : 'Reproducir video'}
        className={`absolute top-[42%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#121214]/65 text-white border border-white/85 hover:bg-[#121214]/85 active:scale-95 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
          isPlaying ? 'opacity-70' : 'opacity-100'
        }`}
      >
        {isPlaying ? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="6" y="4" width="4" height="16" rx="1" />
            <rect x="14" y="4" width="4" height="16" rx="1" />
          </svg>
        ) : (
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
        )}
      </button>

      {/* Controles accesibles alternativos al swipe vertical */}
      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => onChangeIndex((currentIndex - 1 + places.length) % places.length)}
          aria-label="Video anterior"
          className="w-9 h-9 rounded-full bg-[#121214]/55 text-white/90 border border-white/25 inline-flex items-center justify-center hover:bg-[#121214]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            keyboard_arrow_up
          </span>
        </button>
        <button
          type="button"
          onClick={() => onChangeIndex((currentIndex + 1) % places.length)}
          aria-label="Siguiente video"
          className="w-9 h-9 rounded-full bg-[#121214]/55 text-white/90 border border-white/25 inline-flex items-center justify-center hover:bg-[#121214]/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            keyboard_arrow_down
          </span>
        </button>
      </div>

      {/* Columna lateral derecha de acciones */}
      <aside
        aria-label="Acciones del video"
        className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-5"
      >
        <button
          type="button"
          onClick={() => onOpenCompatibility(place)}
          aria-haspopup="dialog"
          aria-label={`${place.score}% de compatibilidad D10. Toca para consultar por qué coincide contigo.`}
          className="d10-ring-halo relative w-[52px] h-[52px] rounded-full bg-[#121214]/80 flex items-center justify-center active:scale-95 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
        >
          <svg viewBox="0 0 36 36" className="w-[52px] h-[52px] -rotate-90" aria-hidden="true">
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
            <span className="font-headline text-[11px] font-extrabold text-white tracking-tight">D10</span>
            <span className="font-mono text-[10.5px] font-semibold text-white tabular-nums">
              {place.score}%
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenProfile(place.id)}
          aria-label={`Ver perfil de ${place.creatorHandle}`}
          className="w-12 h-12 rounded-full border-2 border-white overflow-hidden shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
        >
          <SmartImage
            src={D10_IMAGES.avatar}
            alt={`Avatar del creador ${place.creatorHandle}`}
            className="w-full h-full object-cover"
          />
        </button>

        <button
          type="button"
          onClick={handleLikeClick}
          aria-label="Me encanta"
          aria-pressed={isLiked}
          className="flex flex-col items-center gap-1 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg p-1"
        >
          <svg
            width="30"
            height="30"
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
          <span className="font-mono text-[11px] font-semibold text-white tabular-nums">
            {displayLikes}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onShare(place)}
          aria-label="Compartir video"
          className="flex flex-col items-center gap-1 text-white hover:text-[#FF4D5A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg p-1"
        >
          <svg
            width="30"
            height="30"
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

      {/* Información inferior izquierda del video */}
      <section
        aria-label="Detalles del lugar"
        className="absolute left-3.5 right-20 bottom-24 z-20 flex flex-col gap-1.5"
      >
        <button
          type="button"
          onClick={() => onOpenCompatibility(place)}
          aria-haspopup="dialog"
          className="d10-capsule self-start inline-flex items-center gap-2 h-10 px-2.5 rounded-full border border-[#FFADB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
        >
          <span className="d10-circle w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0">
            <img
              src={D10_IMAGES.logoD10}
              alt="D10"
              referrerPolicy="no-referrer"
              className="w-[18px] h-auto object-contain brightness-0 invert"
            />
          </span>
          <span className="flex flex-col text-left leading-none gap-0.5">
            <span className="font-body text-[12px] font-bold text-[#202024]">Distintivo D10</span>
            <span className="font-body text-[10.5px] font-medium text-[#95545C]">
              {place.distintivoSubtitle}
            </span>
          </span>
        </button>

        <h1 className="font-headline text-[20px] font-bold text-white leading-tight text-balance">
          {place.title}
        </h1>
        <p className="font-body text-[12px] font-medium text-white/90">{place.categoryLabel}</p>
        <p className="font-body text-[12px] text-white/80 text-pretty">
          <span className="font-semibold text-white">{place.creatorHandle}</span> ·{' '}
          {place.creatorCaption}
        </p>

        <button
          type="button"
          onClick={() => onOpenProfile(place.id)}
          className="self-start inline-flex items-center gap-1 font-body text-[12px] font-semibold text-[#FF4D5A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded"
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
      </section>
    </div>
  );
};
