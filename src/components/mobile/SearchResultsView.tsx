import React, { useMemo, useState } from 'react';
import {
  DiscoveryPlace,
  PlaceCategory,
  SEARCH_FILTER_CATEGORIES,
} from '../../data/diezd10Data';
import { CompatibilityRing } from '../CompatibilityRing';
import { SmartImage } from '../SmartImage';

interface SearchResultsViewProps {
  places: DiscoveryPlace[];
  query: string;
  savedIds: string[];
  onQueryChange: (q: string) => void;
  onBack: () => void;
  onSelectPlace: (placeId: string) => void;
  onToggleSave: (placeId: string) => void;
  onOpenCompatibility: (place: DiscoveryPlace) => void;
}

export const SearchResultsView: React.FC<SearchResultsViewProps> = ({
  places,
  query,
  savedIds,
  onQueryChange,
  onBack,
  onSelectPlace,
  onToggleSave,
  onOpenCompatibility,
}) => {
  const [activeCategory, setActiveCategory] = useState<'Todos' | PlaceCategory>('Todos');

  const filteredPlaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    const isDefaultPrompt =
      q === '' ||
      q.includes('qué puedo hacer este fin de semana') ||
      q.includes('que puedo hacer este fin de semana');

    return places.filter((place) => {
      const catMatch =
        activeCategory === 'Todos' ||
        place.filterCategories.includes(activeCategory);

      if (!catMatch) return false;
      if (isDefaultPrompt) return true;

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
  }, [places, query, activeCategory]);

  return (
    <div className="flex-1 bg-[#121214] flex flex-col min-h-[calc(100vh-44px)]">
      {/* Encabezado oscuro #121214 con flecha de regreso, buscador editable y micrófono */}
      <header className="bg-[#121214] px-3 pt-3 pb-3.5 flex items-center gap-2 sticky top-0 z-30">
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
            type="search"
            aria-label="Buscar lugares, rutas, eventos o servicios"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="¿Qué quieres descubrir hoy?"
            className="w-full bg-transparent border-0 p-0 text-[14px] text-[#121214] placeholder:text-[#52525B] focus:ring-0 focus:outline-none"
          />
          <button
            type="button"
            onClick={() =>
              onQueryChange('¿Qué puedo hacer este fin de semana en Guanajuato?')
            }
            aria-label="Buscar por voz"
            className="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-full text-[#121214] hover:bg-[#F7F7F8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              mic
            </span>
          </button>
        </div>
      </header>

      {/* Área de resultados clara #F7F7F8 */}
      <main className="flex-1 bg-[#F7F7F8] rounded-t-2xl px-3.5 pt-3.5 pb-24 flex flex-col gap-3">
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
            {filteredPlaces.length > 0
              ? `Encontré ${filteredPlaces.length} lugares y actividades que podrían interesarte según tus preferencias.`
              : 'No encontré coincidencias exactas para esa búsqueda, prueba con otra categoría o término.'}
          </p>
        </section>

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

        {/* Encabezado de conteo */}
        <div className="flex items-center justify-between">
          <h1 className="font-headline text-[18px] font-bold text-[#121214]">Resultados</h1>
          <span className="font-mono text-[11px] font-semibold text-[#52525B]">
            Compatibilidad D10
          </span>
        </div>

        {/* Listado de tarjetas horizontales compactas */}
        {filteredPlaces.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-6 text-center flex flex-col items-center gap-2.5">
            <span className="material-symbols-outlined text-[28px] text-[#52525B]">
              search_off
            </span>
            <p className="text-[14px] font-semibold text-[#121214]">
              Sin resultados en esta categoría
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('Todos');
                onQueryChange('¿Qué puedo hacer este fin de semana en Guanajuato?');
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
              return (
                <article
                  key={place.id}
                  className="bg-white rounded-lg border border-[#E4E4E7] p-2.5 shadow-sm flex items-center gap-2.5 hover:border-[#FF4D5A]/50 transition-colors"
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
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                        {place.accessBadge.confirmed ? 'check_circle' : 'help'}
                      </span>
                      <span>{place.accessBadge.label}</span>
                    </span>
                  </button>

                  <div className="shrink-0 flex flex-col items-center gap-1.5">
                    <CompatibilityRing
                      score={place.score}
                      size="sm"
                      theme="light"
                      onClick={() => onOpenCompatibility(place)}
                      ariaLabel={`${place.score}% de compatibilidad personal D10`}
                    />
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
      </main>
    </div>
  );
};
