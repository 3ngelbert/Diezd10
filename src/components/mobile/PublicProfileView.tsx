import React, { useState } from 'react';
import { D10_IMAGES, DiscoveryPlace, RelatedVideo } from '../../data/diezd10Data';
import { CompatibilityRing } from '../CompatibilityRing';
import { SmartImage } from '../SmartImage';

interface PublicProfileViewProps {
  place: DiscoveryPlace;
  isLiked: boolean;
  isSaved: boolean;
  onBack: () => void;
  onToggleLike: (placeId: string) => void;
  onToggleSave: (placeId: string) => void;
  onOpenCompatibility: (place: DiscoveryPlace) => void;
  onShare: (place: DiscoveryPlace) => void;
  onNotify: (message: string) => void;
}

export const PublicProfileView: React.FC<PublicProfileViewProps> = ({
  place,
  isLiked,
  isSaved,
  onBack,
  onToggleLike,
  onToggleSave,
  onOpenCompatibility,
  onShare,
  onNotify,
}) => {
  const [isPlayingHero, setIsPlayingHero] = useState(false);
  const [activeRelatedVideo, setActiveRelatedVideo] = useState<RelatedVideo | null>(null);
  const [showDirections, setShowDirections] = useState(false);

  return (
    <div className="flex-1 bg-[#F7F7F8] flex flex-col min-h-[calc(100vh-44px)]">
      {/* Encabezado audiovisual en formato 4:5 */}
      <header className="relative w-full aspect-[4/5] bg-[#121214] overflow-hidden shrink-0">
        <SmartImage
          src={place.image}
          alt={`Vista panorámica de ${place.title}`}
          fallbackLabel={place.title}
          className={`w-full h-full object-cover transition-transform duration-700 ${
            isPlayingHero ? 'scale-105' : 'scale-100'
          }`}
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#121214]/55 to-transparent" />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-36"
          style={{
            background:
              'linear-gradient(to bottom, rgba(247, 247, 248, 0) 0%, rgba(247, 247, 248, 0.22) 38%, rgba(247, 247, 248, 0.72) 74%, #F7F7F8 100%)',
          }}
        />

        {/* Controles superiores: regresar, me encanta y compartir */}
        <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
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
              aria-label="Me encanta"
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

        {/* Botón de reproducción centrado */}
        <button
          type="button"
          onClick={() => {
            setIsPlayingHero((p) => !p);
            if (!isPlayingHero) onNotify(`Reproduciendo video de ${place.title}`);
          }}
          aria-label={`Reproducir video de ${place.title}`}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 inline-flex items-center justify-center w-[60px] h-[60px] rounded-full bg-[#121214]/70 text-white border border-white hover:bg-[#121214]/85 active:scale-95 transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
        >
          {isPlayingHero ? (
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

        {isPlayingHero && (
          <div className="absolute bottom-14 left-4 right-4 z-10 bg-[#121214]/80 text-white text-[12px] px-3 py-1.5 rounded-lg text-center">
            {place.creatorCaption}
          </div>
        )}
      </header>

      {/* Área de información clara #F7F7F8 */}
      <main
        className="relative z-20 -mt-8 flex-1 px-4 pt-6 pb-24 flex flex-col gap-4"
        style={{
          background:
            'linear-gradient(to bottom, rgba(247, 247, 248, 0) 0px, rgba(247, 247, 248, 0.86) 24px, #F7F7F8 52px)',
        }}
      >
        {/* Distintivo D10 flotante sobre la transición portada / ficha descriptiva */}
        <div className="-mt-[48px] self-start z-30">
          <button
            type="button"
            onClick={() => onOpenCompatibility(place)}
            aria-haspopup="dialog"
            aria-label="Distintivo D10: Recomendado para ti. Toca para ver el detalle de compatibilidad."
            className="d10-capsule inline-flex items-center gap-2 h-12 min-w-[210px] px-2.5 rounded-full border border-[#FFADB5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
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
                Distintivo D10
              </span>
              <span className="font-body text-[10.5px] font-medium text-[#95545C]">
                Recomendado para ti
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

        {/* Información principal + Indicador D10 de compatibilidad */}
        <section aria-label="Resumen del lugar y compatibilidad" className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <h1 className="font-headline text-[22px] font-extrabold text-[#121214] leading-tight">
                {place.title}
              </h1>
              <p className="font-body text-[12px] font-medium text-[#52525B]">
                {place.characteristics.placeType.split(' y ')[0]} · {place.city}
              </p>
              <p className="inline-flex items-center gap-1 font-body text-[12px] text-[#5E5E66] pt-0.5">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-[#FF4D5A] shrink-0"
                  aria-hidden="true"
                >
                  <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>{place.address}</span>
              </p>
            </div>

            <CompatibilityRing
              score={place.score}
              size="lg"
              theme="light"
              onClick={() => onOpenCompatibility(place)}
              ariaLabel={`${place.score}% de compatibilidad D10. Coincide con tus intereses. Toca para ver razones y requisitos.`}
            />
          </div>

          <p className="font-body text-[14px] text-[#121214] text-pretty">
            {place.fullDesc}
          </p>

          <button
            type="button"
            onClick={() => onOpenCompatibility(place)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FFF0F1] border border-[#FF4D5A]/35 text-[#121214] hover:bg-[#FF4D5A]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px] text-[#FF4D5A]" aria-hidden="true">
                verified
              </span>
              <span className="font-body text-[12px] font-semibold text-[#121214]">
                Coincide con tus intereses
              </span>
            </span>
            <span className="inline-flex items-center gap-0.5 font-body text-[11px] font-semibold text-[#52525B]">
              <span>Ver detalles</span>
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                chevron_right
              </span>
            </span>
          </button>
        </section>

        {/* Quick Actions Bar */}
        <section aria-label="Quick Actions Bar" className="grid grid-cols-4 gap-2 py-1">
          <button
            type="button"
            onClick={() => {
              setIsPlayingHero(true);
              onNotify(`Reproduciendo video de ${place.title}`);
            }}
            aria-label={`Ver video de ${place.title}`}
            className="group flex flex-col items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] rounded-lg py-1"
          >
            <span className="w-[52px] h-[52px] rounded-full bg-[#FF4D5A] text-white shadow-sm inline-flex items-center justify-center group-active:scale-95 transition-transform duration-200">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" className="ml-0.5" aria-hidden="true">
                <polygon points="6 3 20 12 6 21 6 3" />
              </svg>
            </span>
            <span className="font-body text-[12px] font-bold text-[#202024] text-center leading-none">
              Ver video
            </span>
          </button>

          <button
            type="button"
            onClick={() => onToggleSave(place.id)}
            aria-pressed={isSaved}
            aria-label={isSaved ? 'Quitar de tu biblioteca' : 'Guardar en tu biblioteca'}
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
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-3 text-[13px] text-[#121214] shadow-sm flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-[#121214]">Ruta recomendada</p>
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
                  {place.characteristics.accessConfirmed ? 'Confirmado' : 'Por confirmar'}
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
                  <span>Información no disponible</span>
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

            <div className="py-2 last:pb-0 flex flex-col gap-1">
              <dt className="font-body text-[12px] font-medium text-[#52525B]">
                Información de accesibilidad
              </dt>
              <dd className="font-body text-[14px] text-[#121214]">
                {place.characteristics.accessibility}
              </dd>
            </div>
          </dl>
        </section>

        {/* Videos relacionados: Descubre más */}
        <section aria-label="Videos relacionados" className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[18px] font-bold text-[#121214]">Descubre más</h2>
            <span className="font-body text-[12px] font-medium text-[#52525B]">
              {place.relatedVideos.length} videos
            </span>
          </div>

          <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {place.relatedVideos.map((vid) => (
              <button
                key={vid.id}
                type="button"
                onClick={() => setActiveRelatedVideo(vid)}
                className="shrink-0 w-36 bg-white rounded-xl border border-[#E4E4E7] overflow-hidden shadow-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] hover:border-[#FF4D5A]/50 transition-colors"
              >
                <div className="relative w-full aspect-[4/5] bg-[#121214]">
                  <SmartImage
                    src={vid.image}
                    alt={vid.title}
                    fallbackLabel={vid.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-[#121214]/25 text-white">
                    <span
                      className="material-symbols-outlined text-[24px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                      aria-hidden="true"
                    >
                      play_circle
                    </span>
                  </span>
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-[#121214]/85 text-white font-mono text-[11px] font-semibold tabular-nums">
                    {vid.duration}
                  </span>
                </div>
                <div className="p-2">
                  <p className="font-headline text-[12px] font-semibold text-[#121214] leading-snug">
                    {vid.title}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* Modal ligero de reproducción de video relacionado */}
      {activeRelatedVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeRelatedVideo.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#121214]/80 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveRelatedVideo(null);
          }}
        >
          <div className="w-full max-w-[360px] bg-[#121214] text-white rounded-2xl overflow-hidden border border-white/15 shadow-2xl">
            <div className="relative aspect-[4/5] bg-[#121214]">
              <SmartImage
                src={activeRelatedVideo.image}
                alt={activeRelatedVideo.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#121214] via-transparent to-transparent" />
              <button
                type="button"
                onClick={() => setActiveRelatedVideo(null)}
                aria-label="Cerrar video"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-[#121214]/75 text-white inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
              <div className="absolute bottom-3 left-3 right-3">
                <p className="font-mono text-[11px] text-[#FF4D5A] mb-0.5">
                  Duración {activeRelatedVideo.duration} · Con subtítulos
                </p>
                <h3 className="font-headline text-[16px] font-bold">{activeRelatedVideo.title}</h3>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
