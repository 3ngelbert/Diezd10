import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DiscoveryPlace,
  PlaceCategory,
  SEARCH_FILTER_CATEGORIES,
} from '../../data/diezd10Data';
import { PlaceCompatibilityEvaluation } from '../../services/compatibilityEngine';
import { CompatibilityRing } from '../CompatibilityRing';
import { SmartImage } from '../SmartImage';

interface SearchResultsViewProps {
  places: DiscoveryPlace[];
  compatibilityByPlaceId?: Record<string, PlaceCompatibilityEvaluation>;
  activeProfileName?: string;
  query: string;
  savedIds: string[];
  focusTrigger?: number;
  searching?: boolean;
  searchError?: string | null;
  isRealBackendMode?: boolean;
  geoActive?: boolean;
  onRetrySearch?: () => void;
  onUseNearMe?: () => void;
  onQueryChange: (q: string) => void;
  onBack: () => void;
  onSelectPlace: (placeId: string) => void;
  onToggleSave: (placeId: string) => void;
  onOpenCompatibility: (place: DiscoveryPlace) => void;
  onOpenProfiles?: () => void;
}

const SUGGESTED_QUERIES = [
  '¿Qué puedo hacer cerca de aquí?',
  'Restaurantes y brunch en Guanajuato',
  'Museos y cultura',
  'Accesibilidad confirmada',
];

export const SearchResultsView: React.FC<SearchResultsViewProps> = ({
  places,
  compatibilityByPlaceId,
  activeProfileName = 'Solo',
  query,
  savedIds,
  focusTrigger = 0,
  searching = false,
  searchError = null,
  isRealBackendMode = false,
  geoActive = false,
  onRetrySearch,
  onUseNearMe,
  onQueryChange,
  onBack,
  onSelectPlace,
  onToggleSave,
  onOpenCompatibility,
  onOpenProfiles,
}) => {
  const [activeCategory, setActiveCategory] = useState<'Todos' | PlaceCategory>('Todos');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusTrigger <= 0) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [focusTrigger]);

  const filteredPlaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isDefaultPrompt =
      q === '' ||
      q.includes('qué puedo hacer este fin de semana') ||
      q.includes('que puedo hacer este fin de semana') ||
      q.includes('qué puedo hacer cerca') ||
      q.includes('que puedo hacer cerca');

    return places.filter((place) => {
      const catMatch =
        activeCategory === 'Todos' ||
        place.filterCategories.includes(activeCategory);

      if (!catMatch) return false;
      if (isRealBackendMode || isDefaultPrompt) return true;

      const haystack = [
        place.title,
        place.categoryLabel,
        place.city,
        place.shortDesc,
        place.fullDesc,
        place.accessBadge.label,
        ...(place.tags || []),
      ]
        .join(' ')
        .toLowerCase();

      return q
        .split(/\s+/)
        .filter((w) => w.length > 2)
        .some((word) => haystack.includes(word));
    });
  }, [places, query, activeCategory, isRealBackendMode]);

  return (
    <div className="flex-1 min-h-0 bg-[#121214] flex flex-col overflow-hidden">
      {/* Encabezado oscuro #121214 con flecha de regreso y buscador editable */}
      <header
        className="bg-[#121214] px-3 pb-3.5 flex items-center gap-2 shrink-0 z-30"
        style={{ paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))' }}
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Regresar a la pantalla principal"
          className="shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
        </button>

        <div className="flex-1 flex items-center gap-1.5 bg-white rounded-full px-3 min-h-[44px] border border-[#E4E4E7]">
          <span
            className="material-symbols-outlined text-[#52525B] text-[18px] shrink-0"
            aria-hidden="true"
          >
            search
          </span>
          <input
            ref={inputRef}
            type="search"
            aria-label="Buscar lugares, rutas, eventos o servicios"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="¿Qué quieres descubrir hoy?"
            className="w-full bg-transparent border-0 p-0 text-[14px] text-[#121214] placeholder:text-[#52525B] focus:ring-0 focus:outline-none"
          />
          {query.trim() !== '' && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                inputRef.current?.focus();
              }}
              aria-label="Limpiar búsqueda"
              className="shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-full text-[#52525B] hover:bg-[#F7F7F8]"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Área de resultados clara #F7F7F8 */}
      <div className="flex-1 min-h-0 overflow-y-auto bg-[#F7F7F8] rounded-t-2xl px-3.5 pt-3.5 pb-6 flex flex-col gap-3">
        {/* Respuesta discreta de inteligencia artificial */}
        <section
          aria-label="Respuesta del asistente inteligente"
          className="bg-white rounded-lg border border-[#E4E4E7] px-3 py-2.5 shadow-sm flex items-start gap-2.5"
        >
          <span
            className="shrink-0 w-7 h-7 rounded-full bg-[#FFF0F1] text-[#FF4D5A] inline-flex items-center justify-center mt-0.5"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
          </span>
          <p className="font-body text-[14px] text-[#121214] text-pretty">
            {searching
              ? 'Buscando lugares y accesibilidad publicada…'
              : searchError
                ? searchError
                : filteredPlaces.length > 0
                  ? `Encontré ${filteredPlaces.length} lugares y actividades que podrían interesarte según tus preferencias.`
                  : 'No encontré lugares publicados que coincidan con esa búsqueda todavía.'}
          </p>
        </section>

        {/* Sugerencias rápidas de búsqueda */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {onUseNearMe && (
            <button
              type="button"
              onClick={onUseNearMe}
              className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full border font-body text-[11.5px] font-semibold ${
                geoActive
                  ? 'bg-[#FF4D5A] text-white border-[#FF4D5A]'
                  : 'bg-white text-[#121214] border-[#E4E4E7] hover:border-[#FF4D5A]'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                my_location
              </span>
              <span>Cerca de mí</span>
            </button>
          )}
          {SUGGESTED_QUERIES.map((suggested) => (
            <button
              key={suggested}
              type="button"
              onClick={() => onQueryChange(suggested)}
              className="shrink-0 px-3 py-1.5 rounded-full bg-white border border-[#E4E4E7] font-body text-[11.5px] font-medium text-[#121214] hover:border-[#FF4D5A]"
            >
              {suggested}
            </button>
          ))}
        </div>

        {/* Filtros horizontales desplazables exclusivos de resultados */}
        <nav
          aria-label="Filtros de categoría"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
        >
          {SEARCH_FILTER_CATEGORIES.map((category) => {
            const active = activeCategory === category;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveCategory(category)}
                className={`shrink-0 min-h-[36px] px-3 py-1.5 rounded-full font-body text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#121214] text-white border border-[#FF4D5A]'
                    : 'bg-white text-[#121214] border border-[#E4E4E7] hover:border-[#FF4D5A]/50'
                }`}
              >
                {category}
              </button>
            );
          })}
        </nav>

        {/* Encabezado de conteo y perfil activo */}
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-headline text-[18px] font-bold text-[#121214]">Resultados</h1>
          {onOpenProfiles ? (
            <button
              type="button"
              onClick={onOpenProfiles}
              className="font-mono text-[11px] font-semibold text-[#BE1F23] hover:underline"
            >
              Perfil: {activeProfileName}
            </button>
          ) : (
            <span className="font-mono text-[11px] font-semibold text-[#52525B]">
              Compatibilidad D10
            </span>
          )}
        </div>

        {/* Listado de tarjetas horizontales compactas */}
        {searching ? (
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-6 text-center flex flex-col items-center gap-2.5">
            <span
              className="w-7 h-7 rounded-full border-2 border-[#E4E4E7] border-t-[#FF4D5A] animate-spin"
              aria-hidden="true"
            />
            <p className="text-[13.5px] font-medium text-[#52525B]">
              Consultando catálogo publicado en Diezd10…
            </p>
          </div>
        ) : searchError ? (
          <div className="bg-white rounded-xl border border-[#FFADB5] p-6 text-center flex flex-col items-center gap-2.5">
            <span className="material-symbols-outlined text-[28px] text-[#BE1F23]">
              cloud_off
            </span>
            <p className="text-[14px] font-semibold text-[#121214]">{searchError}</p>
            {onRetrySearch && (
              <button
                type="button"
                onClick={onRetrySearch}
                className="px-4 py-2 rounded-lg bg-[#121214] text-white text-[12.5px] font-semibold"
              >
                Reintentar búsqueda
              </button>
            )}
          </div>
        ) : filteredPlaces.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-6 text-center flex flex-col items-center gap-2.5">
            <span className="material-symbols-outlined text-[28px] text-[#52525B]">
              search_off
            </span>
            <p className="text-[14px] font-semibold text-[#121214]">
              {isRealBackendMode
                ? 'Aún no hay lugares publicados para esta búsqueda'
                : 'Sin resultados en esta categoría'}
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('Todos');
                onQueryChange('');
              }}
              className="px-4 py-2 rounded-lg bg-[#121214] text-white text-[12.5px] font-semibold"
            >
              Restablecer filtros
            </button>
          </div>
        ) : (
          <section aria-label="Listado de resultados" className="flex flex-col gap-2.5">
            {filteredPlaces.map((place) => {
              const isSaved = savedIds.includes(place.id);
              const evalData = compatibilityByPlaceId?.[place.id];
              const cardStatus = evalData?.status ?? (place.characteristics.accessConfirmed ? 'verified' : 'insufficient');
              return (
                <article
                  key={place.id}
                  className="bg-white rounded-lg border border-[#E4E4E7] p-2.5 shadow-sm flex items-center gap-2 hover:border-[#FF4D5A]/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectPlace(place.id)}
                    className="relative shrink-0 w-20 aspect-[4/5] rounded-md overflow-hidden bg-[#121214] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
                    aria-label={`Ver perfil de ${place.title}`}
                  >
                    <SmartImage
                      src={place.image}
                      alt={`Portada de ${place.title}`}
                      fallbackLabel={place.title}
                      className="w-full h-full object-cover"
                    />
                    {place.duration ? (
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-[#121214]/85 text-white font-mono text-[11px] font-semibold tabular-nums">
                        {place.duration}
                      </span>
                    ) : place.video?.provider === 'youtube' ? (
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-[#FF4D5A] text-white font-body text-[10px] font-semibold">
                        Video
                      </span>
                    ) : (
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-[#121214]/85 text-white font-body text-[10px] font-semibold">
                        Foto
                      </span>
                    )}
                  </button>

                  {/* Distintivo circular D10 con halo entre imagen y descripción */}
                  <div className="shrink-0 -ml-5 z-10">
                    <CompatibilityRing
                      status={cardStatus}
                      size="sm"
                      theme="light"
                      onClick={() => onOpenCompatibility(place)}
                      ariaLabel={`Distintivo D10 de ${place.title}: ${
                        evalData?.statusLabel || 'Información insuficiente'
                      }. Toca para ver las características documentadas.`}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectPlace(place.id)}
                    className="flex-1 min-w-0 flex flex-col gap-0.5 text-left focus-visible:outline-none"
                  >
                    <h2 className="font-headline text-[14px] font-semibold text-[#121214] leading-snug">
                      {place.title}
                    </h2>
                    <p className="font-body text-[12px] font-semibold text-[#52525B]">
                      {place.categoryLabel}
                    </p>
                    <p className="font-body text-[12px] text-[#121214] line-clamp-2">
                      {place.shortDesc}
                    </p>
                    <span
                      className={`mt-0.5 inline-flex items-center gap-1 self-start px-1.5 py-0.5 rounded font-body text-[11px] font-semibold ${
                        place.accessBadge.confirmed
                          ? 'bg-[#ECFDF5] text-[#065F46]'
                          : 'bg-[#F4F4F5] text-[#3F3F46]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                        {place.accessBadge.confirmed ? 'check_circle' : 'help'}
                      </span>
                      <span>{place.accessBadge.label}</span>
                    </span>
                    {evalData && (
                      <span className="font-body text-[11px] font-medium text-[#5E5E66]">
                        {evalData.statusLabel}
                      </span>
                    )}
                  </button>

                  <div className="shrink-0 flex flex-col items-center justify-center">
                    <button
                      type="button"
                      onClick={() => onToggleSave(place.id)}
                      aria-pressed={isSaved}
                      aria-label={
                        isSaved ? `Quitar ${place.title} de guardados` : `Guardar ${place.title}`
                      }
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-[#F7F7F8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
                        isSaved ? 'text-[#FF4D5A]' : 'text-[#52525B]'
                      }`}
                    >
                      <span
                        className="material-symbols-outlined text-[18px]"
                        style={isSaved ? { fontVariationSettings: "'FILL' 1" } : undefined}
                        aria-hidden="true"
                      >
                        {isSaved ? 'bookmark' : 'bookmark_border'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
};
