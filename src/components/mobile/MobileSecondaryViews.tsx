import React from 'react';
import { D10_IMAGES, DiscoveryPlace } from '../../data/diezd10Data';
import { CompatibilityRing } from '../CompatibilityRing';
import { SmartImage } from '../SmartImage';

export interface UserPreferences {
  accessibleRoutes: boolean;
  quietSpaces: boolean;
  audioDescription: boolean;
  brailleMenus: boolean;
  outdoorMiradores: boolean;
  culturalEvents: boolean;
}

interface PreferencesViewProps {
  prefs: UserPreferences;
  onTogglePref: (key: keyof UserPreferences) => void;
  onApplyAndSearch: () => void;
}

export const PreferencesView: React.FC<PreferencesViewProps> = ({
  prefs,
  onTogglePref,
  onApplyAndSearch,
}) => {
  const items: Array<{ key: keyof UserPreferences; label: string; desc: string }> = [
    {
      key: 'accessibleRoutes',
      label: 'Rutas con acceso confirmado',
      desc: 'Priorizar plataformas amplias, rampas o funicular.',
    },
    {
      key: 'quietSpaces',
      label: 'Espacios tranquilos',
      desc: 'Terrazas y recintos con bajo nivel de ruido.',
    },
    {
      key: 'audioDescription',
      label: 'Audiodescripción disponible',
      desc: 'Tours y contenidos con narración descriptiva.',
    },
    {
      key: 'brailleMenus',
      label: 'Menús en braille o lectura accesible',
      desc: 'Cafeterías y servicios con carta adaptada.',
    },
    {
      key: 'outdoorMiradores',
      label: 'Senderismo y miradores panorámicos',
      desc: 'Rutas con puntos de descanso señalizados.',
    },
    {
      key: 'culturalEvents',
      label: 'Cultura, historia y conciertos',
      desc: 'Monumentos, teatros y actividades de fin de semana.',
    },
  ];

  return (
    <div
      className="flex-1 bg-[#F7F7F8] px-4 flex flex-col gap-4 min-h-[100dvh] md:min-h-[calc(100dvh-44px)]"
      style={{
        paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(92px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div>
        <h1 className="font-headline text-[22px] font-extrabold text-[#121214]">
          Tus preferencias D10
        </h1>
        <p className="font-body text-[13px] text-[#5E5E66] mt-0.5">
          Ajusta qué criterios priorizamos para calcular tu compatibilidad personalizada.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-[#E4E4E7] divide-y divide-[#E4E4E7] shadow-sm">
        {items.map((item) => {
          const enabled = prefs[item.key];
          return (
            <div key={item.key} className="p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-body text-[14px] font-semibold text-[#121214]">{item.label}</p>
                <p className="font-body text-[12px] text-[#5E5E66]">{item.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => onTogglePref(item.key)}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
                  enabled ? 'bg-[#FF4D5A]' : 'bg-[#D4D4D8]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                    enabled ? 'translate-x-5.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onApplyAndSearch}
        className="w-full py-3 rounded-xl bg-[#121214] text-white font-body text-[14px] font-semibold hover:bg-[#252529] transition-colors"
      >
        Explorar recomendaciones compatibles
      </button>
    </div>
  );
};

interface SavedPlacesViewProps {
  places: DiscoveryPlace[];
  savedIds: string[];
  onSelectPlace: (placeId: string) => void;
  onRemoveSaved: (placeId: string) => void;
  onExplore: () => void;
}

export const SavedPlacesView: React.FC<SavedPlacesViewProps> = ({
  places,
  savedIds,
  onSelectPlace,
  onRemoveSaved,
  onExplore,
}) => {
  const savedPlaces = places.filter((p) => savedIds.includes(p.id));

  return (
    <div
      className="flex-1 bg-[#F7F7F8] px-4 flex flex-col gap-3 min-h-[100dvh] md:min-h-[calc(100dvh-44px)]"
      style={{
        paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(92px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div>
        <h1 className="font-headline text-[22px] font-extrabold text-[#121214]">Guardados</h1>
        <p className="font-body text-[13px] text-[#5E5E66]">
          Tu biblioteca de lugares, rutas y eventos en Guanajuato
        </p>
      </div>

      {savedPlaces.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 text-center flex flex-col items-center gap-3 mt-4">
          <span className="material-symbols-outlined text-[32px] text-[#FF4D5A]">
            bookmark_border
          </span>
          <p className="font-body text-[14px] font-semibold text-[#121214]">
            Aún no tienes lugares guardados
          </p>
          <p className="font-body text-[12.5px] text-[#5E5E66]">
            Toca el ícono de marcador en cualquier resultado o perfil para guardarlo aquí.
          </p>
          <button
            type="button"
            onClick={onExplore}
            className="px-4 py-2 rounded-xl bg-[#FF4D5A] text-white text-[13px] font-semibold"
          >
            Descubrir lugares
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {savedPlaces.map((place) => (
            <article
              key={place.id}
              className="bg-white rounded-xl border border-[#E4E4E7] p-2.5 shadow-sm flex items-center gap-2.5"
            >
              <button
                type="button"
                onClick={() => onSelectPlace(place.id)}
                className="shrink-0 w-16 aspect-[4/5] rounded-lg overflow-hidden bg-[#121214]"
              >
                <SmartImage
                  src={place.image}
                  alt={place.title}
                  className="w-full h-full object-cover"
                />
              </button>
              <button
                type="button"
                onClick={() => onSelectPlace(place.id)}
                className="flex-1 min-w-0 text-left"
              >
                <h2 className="font-headline text-[14px] font-bold text-[#121214] truncate">
                  {place.title}
                </h2>
                <p className="font-body text-[12px] text-[#5E5E66]">{place.categoryLabel}</p>
                <span
                  className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                    place.accessBadge.confirmed
                      ? 'bg-[#ECFDF5] text-[#065F46]'
                      : 'bg-[#FEF3C7] text-[#92400E]'
                  }`}
                >
                  {place.accessBadge.label}
                </span>
              </button>
              <div className="flex flex-col items-center gap-1 shrink-0">
                <CompatibilityRing score={place.score} size="sm" theme="light" />
                <button
                  type="button"
                  onClick={() => onRemoveSaved(place.id)}
                  aria-label={`Quitar ${place.title}`}
                  className="text-[11px] font-semibold text-[#5E5E66] hover:text-[#FF4D5A]"
                >
                  Quitar
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

interface UserProfileTabViewProps {
  savedCount: number;
  likedCount: number;
  showNavigationControls: boolean;
  largeText: boolean;
  onToggleShowNavigationControls: () => void;
  onToggleLargeText: () => void;
  onOpenPreferences: () => void;
  onOpenTutorial: () => void;
  onSwitchWorkspace: (ws: 'mobile' | 'business' | 'admin') => void;
}

export const UserProfileTabView: React.FC<UserProfileTabViewProps> = ({
  savedCount,
  likedCount,
  showNavigationControls,
  largeText,
  onToggleShowNavigationControls,
  onToggleLargeText,
  onOpenPreferences,
  onOpenTutorial,
  onSwitchWorkspace,
}) => {
  return (
    <div
      className="flex-1 bg-[#F7F7F8] px-4 flex flex-col gap-4 min-h-[100dvh] md:min-h-[calc(100dvh-44px)]"
      style={{
        paddingTop: 'calc(20px + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(96px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex items-center gap-3.5">
        <SmartImage
          src={D10_IMAGES.avatar}
          alt="Sofía Ramírez"
          className="w-14 h-14 rounded-full object-cover border border-[#E4E4E7]"
        />
        <div className="min-w-0">
          <h1 className="font-headline text-[18px] font-extrabold text-[#121214]">
            Sofía Ramírez
          </h1>
          <p className="font-body text-[12.5px] text-[#5E5E66]">
            Exploradora D10 · Guanajuato, México
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border border-[#E4E4E7] p-3.5">
          <span className="text-[12px] text-[#5E5E66]">Lugares guardados</span>
          <p className="font-headline text-[24px] font-bold text-[#121214] tabular-nums mt-0.5">
            {savedCount}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E4E4E7] p-3.5">
          <span className="text-[12px] text-[#5E5E66]">Me encanta</span>
          <p className="font-headline text-[24px] font-bold text-[#FF4D5A] tabular-nums mt-0.5">
            {likedCount}
          </p>
        </div>
      </div>

      {/* Accesibilidad */}
      <section
        aria-label="Accesibilidad"
        className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-3"
      >
        <div>
          <h2 className="font-headline text-[15px] font-bold text-[#121214]">
            Accesibilidad
          </h2>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Opciones alternativas de navegación y lectura cómoda
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 py-1 border-t border-[#E4E4E7] pt-3">
          <div className="min-w-0">
            <p className="font-body text-[13.5px] font-semibold text-[#121214]">
              Mostrar controles de navegación
            </p>
            <p className="font-body text-[11.5px] text-[#5E5E66]">
              Muestra botones en 4 direcciones sobre el feed además de los gestos.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={showNavigationControls}
            onClick={onToggleShowNavigationControls}
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
              showNavigationControls ? 'bg-[#FF4D5A]' : 'bg-[#D4D4D8]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                showNavigationControls ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 py-1 border-t border-[#E4E4E7] pt-3">
          <div className="min-w-0">
            <p className="font-body text-[13.5px] font-semibold text-[#121214]">
              Ampliación de texto
            </p>
            <p className="font-body text-[11.5px] text-[#5E5E66]">
              Aumenta la escala tipográfica para facilitar la lectura.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={largeText}
            onClick={onToggleLargeText}
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
              largeText ? 'bg-[#FF4D5A]' : 'bg-[#D4D4D8]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                largeText ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenPreferences}
          className="w-full py-2.5 px-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[13px] font-semibold flex items-center justify-between hover:border-[#FF4D5A]"
        >
          <span>Editar preferencias D10</span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            tune
          </span>
        </button>
      </section>

      {/* Ayuda */}
      <section
        aria-label="Ayuda"
        className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-2.5"
      >
        <h2 className="font-headline text-[15px] font-bold text-[#121214]">Ayuda</h2>
        <button
          type="button"
          onClick={onOpenTutorial}
          className="w-full py-2.5 px-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[13px] font-semibold flex items-center justify-between hover:border-[#FF4D5A]"
        >
          <span>Ver guía de gestos en 4 direcciones</span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            swipe
          </span>
        </button>
      </section>

      {/* Configuración -> Entorno de desarrollo */}
      <section
        aria-label="Configuración"
        className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-2.5"
      >
        <div>
          <h2 className="font-headline text-[15px] font-bold text-[#121214]">
            Configuración · Entorno de desarrollo
          </h2>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Cambia entre la aplicación pública y los paneles de gestión de la demostración.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSwitchWorkspace('business')}
          className="w-full py-2.5 px-3 rounded-xl bg-[#121214] text-white text-[13px] font-semibold flex items-center justify-between hover:bg-[#252529]"
        >
          <span>Abrir D10 Business Dashboard</span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_forward
          </span>
        </button>
        <button
          type="button"
          onClick={() => onSwitchWorkspace('admin')}
          className="w-full py-2.5 px-3 rounded-xl bg-[#FFF0F1] border border-[#FFADB5] text-[#BE1F23] text-[13px] font-semibold flex items-center justify-between hover:bg-[#FFE6E8]"
        >
          <span>Abrir D10 Admin Panel</span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </section>
    </div>
  );
};
