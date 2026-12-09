import React, { useState } from 'react';
import { D10_IMAGES, DiscoveryPlace } from '../../data/diezd10Data';
import { PlaceCompatibilityEvaluation } from '../../services/compatibilityEngine';
import { ExperienceProfile } from '../../services/experienceProfilesService';
import {
  AssistantOutputMode,
  ControlSizeScale,
  DISCOVERY_CATEGORIES,
  DISCOVERY_CRITERIA_CATALOG,
  DiscoveryCategoryKey,
  DiscoveryPreferencesMap,
  InterfacePreferences,
  PreferenceLevel,
  TextSizeScale,
} from '../../services/preferencesService';
import {
  FREE_VISITOR_CONTENT_LIMIT,
  isVisitorRegistered,
  VisitorSessionSnapshot,
} from '../../services/visitorAuthService';
import { CompatibilityRing } from '../CompatibilityRing';
import { SmartImage } from '../SmartImage';
import { CommunityHubTab } from './CommunityHubSheet';

type PreferencesSubTab = 'perfiles' | 'descubrimiento' | 'interfaz';

interface PreferencesViewProps {
  interfacePrefs: InterfacePreferences;
  personalDiscoveryPrefs: DiscoveryPreferencesMap;
  experienceProfiles: ExperienceProfile[];
  activeProfile: ExperienceProfile;
  protectedPersonalIndispensableIds: string[];
  onChangeInterfacePref: <K extends keyof InterfacePreferences>(
    key: K,
    value: InterfacePreferences[K]
  ) => void;
  onChangeDiscoveryPref: (criterionId: string, level: PreferenceLevel) => void;
  onSelectExperienceProfile: (profileId: string) => void;
  onOpenExperienceProfiles: () => void;
  onApplyAndSearch: () => void;
}

const PREF_LEVEL_OPTIONS: Array<{ value: PreferenceLevel; label: string }> = [
  { value: 'indifferent', label: 'Indiferente' },
  { value: 'desirable', label: 'Deseable' },
  { value: 'indispensable', label: 'Indispensable' },
];

const TEXT_SIZE_OPTIONS: Array<{ value: TextSizeScale; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'large', label: 'Grande' },
  { value: 'xlarge', label: 'Muy grande' },
];

const CONTROL_SIZE_OPTIONS: Array<{ value: ControlSizeScale; label: string }> = [
  { value: 'standard', label: 'Estándar' },
  { value: 'large', label: 'Amplio' },
];

const ASSISTANT_OUTPUT_OPTIONS: Array<{ value: AssistantOutputMode; label: string }> = [
  { value: 'text', label: 'Texto' },
  { value: 'audio', label: 'Audio' },
  { value: 'both', label: 'Texto y audio' },
];

const SwitchControl: React.FC<{
  checked: boolean;
  label: string;
  description: string;
  onToggle: () => void;
}> = ({ checked, label, description, onToggle }) => (
  <div className="p-3.5 flex items-center justify-between gap-3">
    <div className="min-w-0">
      <p className="font-body text-[13.5px] font-semibold text-[#121214]">{label}</p>
      <p className="font-body text-[12px] text-[#5E5E66]">{description}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
        checked ? 'bg-[#FF4D5A]' : 'bg-[#D4D4D8]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
          checked ? 'translate-x-5.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  </div>
);

export const PreferencesView: React.FC<PreferencesViewProps> = ({
  interfacePrefs,
  personalDiscoveryPrefs,
  experienceProfiles,
  activeProfile,
  protectedPersonalIndispensableIds,
  onChangeInterfacePref,
  onChangeDiscoveryPref,
  onSelectExperienceProfile,
  onOpenExperienceProfiles,
  onApplyAndSearch,
}) => {
  const [subTab, setSubTab] = useState<PreferencesSubTab>('perfiles');
  const [selectedCategory, setSelectedCategory] = useState<'all' | DiscoveryCategoryKey>('all');

  const visibleCategories =
    selectedCategory === 'all'
      ? DISCOVERY_CATEGORIES
      : DISCOVERY_CATEGORIES.filter((c) => c.key === selectedCategory);

  const protectedLabels = DISCOVERY_CRITERIA_CATALOG.filter((c) =>
    protectedPersonalIndispensableIds.includes(c.id)
  ).map((c) => c.label);

  return (
    <div
      className="flex-1 bg-[#F7F7F8] px-4 flex flex-col gap-3.5 min-h-[100dvh] md:min-h-[calc(100dvh-44px)]"
      style={{
        paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(92px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div>
        <h1 className="font-headline text-[22px] font-extrabold text-[#121214]">
          Preferencias y perfiles D10
        </h1>
        <p className="font-body text-[13px] text-[#5E5E66] mt-0.5">
          Ajusta tu experiencia de interfaz, tus prioridades personales y con quién exploras hoy.
        </p>
      </div>

      {/* Sub-navegación de preferencias */}
      <div
        role="tablist"
        aria-label="Secciones de preferencias"
        className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-xl border border-[#E4E4E7]"
      >
        {(
          [
            { id: 'perfiles', label: 'Perfiles' },
            { id: 'descubrimiento', label: 'Descubrimiento' },
            { id: 'interfaz', label: 'Interfaz' },
          ] as Array<{ id: PreferencesSubTab; label: string }>
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`py-2 px-2 rounded-lg text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
                active
                  ? 'bg-[#121214] text-white'
                  : 'text-[#52525B] hover:bg-[#F7F7F8]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {subTab === 'perfiles' && (
        <div className="flex flex-col gap-3">
          <section className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-wider text-[#5E5E66]">
                  Perfil de experiencia activo
                </p>
                <h2 className="font-headline text-[18px] font-bold text-[#121214] mt-0.5">
                  {activeProfile.name}
                </h2>
                <p className="font-body text-[12.5px] text-[#5E5E66] mt-0.5">
                  {activeProfile.description}
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] font-semibold shrink-0 ${
                  activeProfile.isTemporary
                    ? 'bg-[#FEF3C7] text-[#92400E]'
                    : 'bg-[#ECFDF5] text-[#065F46]'
                }`}
              >
                {activeProfile.isTemporary ? 'Temporal' : 'Guardado'}
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenExperienceProfiles}
              className="w-full py-2.5 px-3 rounded-xl bg-[#121214] text-white font-body text-[13px] font-semibold flex items-center justify-between hover:bg-[#252529]"
            >
              <span>Cambiar, crear o editar perfiles</span>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                group
              </span>
            </button>
          </section>

          <section className="bg-white rounded-2xl border border-[#E4E4E7] p-3.5 shadow-sm space-y-2.5">
            <h3 className="font-headline text-[14px] font-bold text-[#121214]">
              Cambio rápido de contexto
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {experienceProfiles.map((profile) => {
                const isSelected = profile.id === activeProfile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectExperienceProfile(profile.id)}
                    className={`p-2.5 rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
                      isSelected
                        ? 'border-[#FF4D5A] bg-[#FFF0F1]'
                        : 'border-[#E4E4E7] bg-[#F7F7F8] hover:border-[#D4D4D8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-body text-[13px] font-semibold text-[#121214] truncate">
                        {profile.name}
                      </span>
                      {profile.isTemporary && (
                        <span className="font-mono text-[9.5px] text-[#92400E]">Temp</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-[#FFF0F1] rounded-2xl border border-[#FFADB5] p-3.5 space-y-1.5">
            <h3 className="font-headline text-[13px] font-bold text-[#BE1F23]">
              Protección de requisitos personales indispensables
            </h3>
            <p className="font-body text-[12px] text-[#7F1D1D]">
              Al cambiar entre perfiles (Solo, Con familia, En pareja, De viaje, etc.), tus criterios personales marcados como indispensables nunca desaparecen ni se reducen.
            </p>
            {protectedLabels.length > 0 ? (
              <p className="font-body text-[11.5px] font-semibold text-[#121214]">
                Activos y protegidos: {protectedLabels.join(' · ')}
              </p>
            ) : (
              <p className="font-body text-[11.5px] text-[#5E5E66]">
                Aún no has marcado criterios personales como indispensables en la pestaña Descubrimiento.
              </p>
            )}
          </section>
        </div>
      )}

      {subTab === 'descubrimiento' && (
        <div className="flex flex-col gap-3">
          <div className="bg-white rounded-xl border border-[#E4E4E7] px-3 py-2.5 text-[12px] text-[#52525B] font-body">
            Personaliza 9 categorías prácticas con 3 niveles: <strong>Indiferente</strong>,{' '}
            <strong>Deseable</strong> o <strong>Indispensable</strong>. No solicitamos diagnósticos médicos.
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap border ${
                selectedCategory === 'all'
                  ? 'bg-[#121214] text-white border-[#121214]'
                  : 'bg-white text-[#52525B] border-[#E4E4E7]'
              }`}
            >
              Todas (9)
            </button>
            {DISCOVERY_CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap border ${
                  selectedCategory === cat.key
                    ? 'bg-[#FF4D5A] text-white border-[#FF4D5A]'
                    : 'bg-white text-[#52525B] border-[#E4E4E7]'
                }`}
              >
                {cat.shortLabel}
              </button>
            ))}
          </div>

          {visibleCategories.map((category) => {
            const criteria = DISCOVERY_CRITERIA_CATALOG.filter(
              (item) => item.category === category.key
            );
            return (
              <section
                key={category.key}
                className="bg-white rounded-2xl border border-[#E4E4E7] shadow-sm overflow-hidden"
              >
                <div className="px-3.5 py-3 border-b border-[#E4E4E7] bg-[#FAFAFB]">
                  <h2 className="font-headline text-[14px] font-bold text-[#121214]">
                    {category.label}
                  </h2>
                  <p className="font-body text-[11.5px] text-[#5E5E66]">
                    {category.description}
                  </p>
                </div>

                <div className="divide-y divide-[#E4E4E7]">
                  {criteria.map((criterion) => {
                    const currentLevel: PreferenceLevel =
                      personalDiscoveryPrefs[criterion.id] || 'indifferent';
                    return (
                      <div key={criterion.id} className="p-3.5 space-y-2">
                        <div>
                          <p className="font-body text-[13.5px] font-semibold text-[#121214]">
                            {criterion.label}
                          </p>
                          <p className="font-body text-[11.5px] text-[#5E5E66]">
                            {criterion.description}
                          </p>
                        </div>
                        <div
                          role="group"
                          aria-label={`Nivel para ${criterion.label}`}
                          className="grid grid-cols-3 gap-1.5"
                        >
                          {PREF_LEVEL_OPTIONS.map((opt) => {
                            const selected = currentLevel === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => onChangeDiscoveryPref(criterion.id, opt.value)}
                                className={`py-1.5 px-2 rounded-lg text-[11.5px] font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A] ${
                                  selected
                                    ? opt.value === 'indispensable'
                                      ? 'bg-[#BE1F23] text-white border-[#BE1F23]'
                                      : opt.value === 'desirable'
                                      ? 'bg-[#121214] text-white border-[#121214]'
                                      : 'bg-[#E4E4E7] text-[#121214] border-[#D4D4D8]'
                                    : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#F7F7F8]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {subTab === 'interfaz' && (
        <div className="flex flex-col gap-3">
          <section className="bg-white rounded-2xl border border-[#E4E4E7] shadow-sm overflow-hidden divide-y divide-[#E4E4E7]">
            <div className="px-3.5 py-2.5 bg-[#FAFAFB]">
              <h2 className="font-headline text-[14px] font-bold text-[#121214]">
                Lectura, audio y asistente
              </h2>
            </div>

            <SwitchControl
              checked={interfacePrefs.subtitles}
              label="Subtítulos descriptivos"
              description="Muestra subtítulos de apoyo en el feed cuando existan descripciones."
              onToggle={() => onChangeInterfacePref('subtitles', !interfacePrefs.subtitles)}
            />
            <SwitchControl
              checked={interfacePrefs.audioDescription}
              label="Audiodescripción"
              description="Prioriza contenidos y fichas que incluyen apoyo descriptivo."
              onToggle={() =>
                onChangeInterfacePref('audioDescription', !interfacePrefs.audioDescription)
              }
            />
            <SwitchControl
              checked={interfacePrefs.readAloud}
              label="Lectura en voz alta"
              description="Habilita botón directo para escuchar fichas del feed y perfiles."
              onToggle={() => onChangeInterfacePref('readAloud', !interfacePrefs.readAloud)}
            />

            <div className="p-3.5 space-y-2">
              <div>
                <p className="font-body text-[13.5px] font-semibold text-[#121214]">
                  Modo de respuesta del asistente
                </p>
                <p className="font-body text-[11.5px] text-[#5E5E66]">
                  Elige si Diezd10 responde solo por texto, solo por audio o en ambos formatos.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {ASSISTANT_OUTPUT_OPTIONS.map((opt) => {
                  const selected = interfacePrefs.assistantOutputMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onChangeInterfacePref('assistantOutputMode', opt.value)}
                      className={`py-2 px-2 rounded-lg text-[11.5px] font-semibold border ${
                        selected
                          ? 'bg-[#FF4D5A] text-white border-[#FF4D5A]'
                          : 'bg-[#F7F7F8] text-[#121214] border-[#E4E4E7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-[#E4E4E7] shadow-sm overflow-hidden divide-y divide-[#E4E4E7]">
            <div className="px-3.5 py-2.5 bg-[#FAFAFB]">
              <h2 className="font-headline text-[14px] font-bold text-[#121214]">
                Visualización y tamaño
              </h2>
            </div>

            <div className="p-3.5 space-y-2">
              <p className="font-body text-[13.5px] font-semibold text-[#121214]">
                Tamaño de texto
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {TEXT_SIZE_OPTIONS.map((opt) => {
                  const selected = interfacePrefs.textSize === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onChangeInterfacePref('textSize', opt.value)}
                      className={`py-2 px-2 rounded-lg text-[11.5px] font-semibold border ${
                        selected
                          ? 'bg-[#121214] text-white border-[#121214]'
                          : 'bg-[#F7F7F8] text-[#121214] border-[#E4E4E7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <SwitchControl
              checked={interfacePrefs.highContrast}
              label="Alto contraste"
              description="Refuerza bordes y contraste visual en tarjetas e interfaz."
              onToggle={() => onChangeInterfacePref('highContrast', !interfacePrefs.highContrast)}
            />

            <div className="p-3.5 space-y-2">
              <p className="font-body text-[13.5px] font-semibold text-[#121214]">
                Tamaño de controles
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {CONTROL_SIZE_OPTIONS.map((opt) => {
                  const selected = interfacePrefs.controlSize === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onChangeInterfacePref('controlSize', opt.value)}
                      className={`py-2 px-2 rounded-lg text-[12px] font-semibold border ${
                        selected
                          ? 'bg-[#121214] text-white border-[#121214]'
                          : 'bg-[#F7F7F8] text-[#121214] border-[#E4E4E7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <SwitchControl
              checked={interfacePrefs.reduceMotion}
              label="Reducir animaciones"
              description="Minimiza transiciones y efectos de movimiento en la pantalla."
              onToggle={() => onChangeInterfacePref('reduceMotion', !interfacePrefs.reduceMotion)}
            />
          </section>

          <section className="bg-white rounded-2xl border border-[#E4E4E7] shadow-sm overflow-hidden divide-y divide-[#E4E4E7]">
            <div className="px-3.5 py-2.5 bg-[#FAFAFB]">
              <h2 className="font-headline text-[14px] font-bold text-[#121214]">
                Reproducción y navegación
              </h2>
            </div>

            <SwitchControl
              checked={interfacePrefs.autoplay}
              label="Reproducción automática"
              description="Inicia automáticamente el video al entrar al feed."
              onToggle={() => onChangeInterfacePref('autoplay', !interfacePrefs.autoplay)}
            />
            <SwitchControl
              checked={interfacePrefs.soundEnabled}
              label="Sonido activado"
              description="Preferencia inicial de audio al abrir videos en el feed."
              onToggle={() => onChangeInterfacePref('soundEnabled', !interfacePrefs.soundEnabled)}
            />
            <SwitchControl
              checked={interfacePrefs.accessibleNavigation}
              label="Navegación accesible en 4 direcciones"
              description="Muestra botones táctiles alternativos además de los gestos."
              onToggle={() =>
                onChangeInterfacePref(
                  'accessibleNavigation',
                  !interfacePrefs.accessibleNavigation
                )
              }
            />
          </section>
        </div>
      )}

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
  compatibilityByPlaceId?: Record<string, PlaceCompatibilityEvaluation>;
  savedIds: string[];
  isRegistered: boolean;
  onRequireRegistration: () => void;
  onSelectPlace: (placeId: string) => void;
  onRemoveSaved: (placeId: string) => void;
  onOpenCommunityHub: (tab: CommunityHubTab) => void;
  onExplore: () => void;
}

export const SavedPlacesView: React.FC<SavedPlacesViewProps> = ({
  places,
  compatibilityByPlaceId,
  savedIds,
  isRegistered,
  onRequireRegistration,
  onSelectPlace,
  onRemoveSaved,
  onOpenCommunityHub,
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
          Tu biblioteca de lugares, rutas y accesos preparados en Guanajuato
        </p>
      </div>

      {!isRegistered && (
        <div className="bg-[#FFF0F1] rounded-2xl border border-[#FFADB5] p-3.5 flex items-center justify-between gap-2.5">
          <p className="font-body text-[12px] text-[#7F1D1D]">
            Activa tu cuenta por WhatsApp para guardar nuevos lugares desde el feed o perfiles.
          </p>
          <button
            type="button"
            onClick={onRequireRegistration}
            className="px-3 py-1.5 rounded-lg bg-[#BE1F23] text-white font-body text-[11.5px] font-semibold shrink-0"
          >
            Registrarme
          </button>
        </div>
      )}

      {/* Accesos preparados: Colecciones y Círculos */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onOpenCommunityHub('colecciones')}
          className="bg-white rounded-xl border border-[#E4E4E7] p-3 text-left hover:border-[#FF4D5A] transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="material-symbols-outlined text-[20px] text-[#FF4D5A]" aria-hidden="true">
              collections_bookmark
            </span>
            <span className="font-mono text-[10px] text-[#5E5E66]">Próximamente</span>
          </div>
          <p className="font-headline text-[13.5px] font-bold text-[#121214] mt-1.5">
            Colecciones
          </p>
          <p className="font-body text-[11px] text-[#5E5E66]">
            Listas temáticas organizadas
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenCommunityHub('circulos')}
          className="bg-white rounded-xl border border-[#E4E4E7] p-3 text-left hover:border-[#FF4D5A] transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="material-symbols-outlined text-[20px] text-[#FF4D5A]" aria-hidden="true">
              diversity_3
            </span>
            <span className="font-mono text-[10px] text-[#5E5E66]">Próximamente</span>
          </div>
          <p className="font-headline text-[13.5px] font-bold text-[#121214] mt-1.5">
            Círculos
          </p>
          <p className="font-body text-[11px] text-[#5E5E66]">
            Grupos con acompañantes
          </p>
        </button>
      </div>

      {savedPlaces.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 text-center flex flex-col items-center gap-3 mt-2">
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
          {savedPlaces.map((place) => {
            const evalResult = compatibilityByPlaceId?.[place.id];
            const score = evalResult?.score ?? place.score;
            const status = evalResult?.status;
            const statusLabel = evalResult?.statusLabel;

            return (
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
                  {statusLabel && (
                    <p className="font-body text-[11px] font-semibold text-[#121214] mt-0.5 truncate">
                      {statusLabel}
                    </p>
                  )}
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
                  <CompatibilityRing score={score} status={status} size="sm" theme="light" />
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
            );
          })}
        </div>
      )}
    </div>
  );
};

interface UserProfileTabViewProps {
  visitorSession: VisitorSessionSnapshot;
  activeProfile: ExperienceProfile;
  savedCount: number;
  likedCount: number;
  interfacePrefs: InterfacePreferences;
  onToggleAccessibleNavigation: () => void;
  onCycleTextSize: () => void;
  onToggleHighContrast: () => void;
  onOpenRegistration: () => void;
  onResetDemoSession: () => void;
  onOpenExperienceProfiles: () => void;
  onOpenPreferences: () => void;
  onOpenCommunityHub: (tab: CommunityHubTab) => void;
  onOpenSpeech: () => void;
  onOpenTutorial: () => void;
  onSwitchWorkspace: (ws: 'mobile' | 'business' | 'admin') => void;
}

export const UserProfileTabView: React.FC<UserProfileTabViewProps> = ({
  visitorSession,
  activeProfile,
  savedCount,
  likedCount,
  interfacePrefs,
  onToggleAccessibleNavigation,
  onCycleTextSize,
  onToggleHighContrast,
  onOpenRegistration,
  onResetDemoSession,
  onOpenExperienceProfiles,
  onOpenPreferences,
  onOpenCommunityHub,
  onOpenSpeech,
  onOpenTutorial,
  onSwitchWorkspace,
}) => {
  const registered = isVisitorRegistered(visitorSession);
  const viewedCount = visitorSession.viewedContentIds.length;

  return (
    <div
      className="flex-1 bg-[#F7F7F8] px-4 flex flex-col gap-3.5 min-h-[100dvh] md:min-h-[calc(100dvh-44px)]"
      style={{
        paddingTop: 'calc(20px + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(96px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      {/* Tarjeta de identidad (Visitante vs Demo Registrado por WhatsApp) */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-3">
        <div className="flex items-center gap-3.5">
          <SmartImage
            src={D10_IMAGES.avatar}
            alt={registered && visitorSession.user ? visitorSession.user.fullName : 'Visitante Diezd10'}
            className="w-14 h-14 rounded-full object-cover border border-[#E4E4E7] shrink-0"
          />
          <div className="min-w-0 flex-1">
            {registered && visitorSession.user ? (
              <>
                <h1 className="font-headline text-[18px] font-extrabold text-[#121214] truncate">
                  {visitorSession.user.fullName}
                </h1>
                <p className="font-body text-[12.5px] text-[#065F46] font-semibold truncate">
                  @{visitorSession.user.username} · {visitorSession.user.whatsappNumber}
                </p>
                <p className="font-mono text-[10.5px] text-[#5E5E66]">
                  Sesión de demostración local (sin Supabase Auth)
                </p>
              </>
            ) : (
              <>
                <h1 className="font-headline text-[18px] font-extrabold text-[#121214]">
                  Visitante Diezd10
                </h1>
                <p className="font-body text-[12.5px] text-[#5E5E66]">
                  Exploración gratuita: {viewedCount} de {FREE_VISITOR_CONTENT_LIMIT} contenidos distintos
                </p>
              </>
            )}
          </div>
        </div>

        {registered ? (
          <button
            type="button"
            onClick={onResetDemoSession}
            className="w-full py-2 px-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#52525B] text-[12.5px] font-semibold hover:border-[#FF4D5A]"
          >
            Volver a modo visitante (reiniciar demo)
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenRegistration}
            className="w-full py-2.5 px-3 rounded-xl bg-[#128C7E] text-white text-[13px] font-semibold hover:bg-[#0F766E] flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              chat
            </span>
            <span>Activar cuenta por WhatsApp</span>
          </button>
        )}
      </div>

      {/* Perfil de experiencia activo */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-3.5 shadow-sm flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-[#5E5E66]">
            Perfil de experiencia activo
          </p>
          <p className="font-headline text-[15px] font-bold text-[#121214] truncate">
            {activeProfile.name}{' '}
            <span className="font-mono text-[11px] font-normal text-[#5E5E66]">
              ({activeProfile.isTemporary ? 'Temporal' : 'Guardado'})
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenExperienceProfiles}
          className="px-3 py-2 rounded-xl bg-[#FFF0F1] border border-[#FFADB5] text-[#BE1F23] text-[12px] font-semibold shrink-0"
        >
          Cambiar
        </button>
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

      {/* Accesos preparados: Evidencias, Colecciones, Círculos y D10 Speech */}
      <section
        aria-label="Comunidad y herramientas Diezd10"
        className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-2.5"
      >
        <div>
          <h2 className="font-headline text-[15px] font-bold text-[#121214]">
            Comunidad y herramientas
          </h2>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Evidencias comunitarias, accesos preparados y D10 Speech
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onOpenCommunityHub('evidencias')}
            className="p-2.5 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-left hover:border-[#FF4D5A]"
          >
            <span className="font-body text-[13px] font-semibold text-[#121214] block">
              Evidencias
            </span>
            <span className="font-body text-[11px] text-[#5E5E66]">
              Aportar reportes locales
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenCommunityHub('colecciones')}
            className="p-2.5 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-left hover:border-[#FF4D5A]"
          >
            <span className="font-body text-[13px] font-semibold text-[#121214] block">
              Colecciones
            </span>
            <span className="font-body text-[11px] text-[#5E5E66]">
              Acceso preparado
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenCommunityHub('circulos')}
            className="p-2.5 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-left hover:border-[#FF4D5A]"
          >
            <span className="font-body text-[13px] font-semibold text-[#121214] block">
              Círculos
            </span>
            <span className="font-body text-[11px] text-[#5E5E66]">
              Acceso preparado
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSpeech}
            className="p-2.5 rounded-xl bg-[#FFF0F1] border border-[#FFADB5] text-left hover:bg-[#FFE6E8]"
          >
            <span className="font-body text-[13px] font-semibold text-[#BE1F23] block">
              D10 Speech
            </span>
            <span className="font-body text-[11px] text-[#7F1D1D]">
              2 videos 1 min/mes
            </span>
          </button>
        </div>
      </section>

      {/* Accesibilidad rápida */}
      <section
        aria-label="Accesibilidad rápida"
        className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-3"
      >
        <div>
          <h2 className="font-headline text-[15px] font-bold text-[#121214]">
            Accesibilidad rápida
          </h2>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Ajustes frecuentes de lectura, contraste y navegación
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#E4E4E7] pt-3">
          <div className="min-w-0">
            <p className="font-body text-[13.5px] font-semibold text-[#121214]">
              Navegación en 4 direcciones
            </p>
            <p className="font-body text-[11.5px] text-[#5E5E66]">
              Botones táctiles sobre el feed además de los gestos.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={interfacePrefs.accessibleNavigation}
            onClick={onToggleAccessibleNavigation}
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
              interfacePrefs.accessibleNavigation ? 'bg-[#FF4D5A]' : 'bg-[#D4D4D8]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                interfacePrefs.accessibleNavigation ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#E4E4E7] pt-3">
          <div className="min-w-0">
            <p className="font-body text-[13.5px] font-semibold text-[#121214]">
              Alto contraste
            </p>
            <p className="font-body text-[11.5px] text-[#5E5E66]">
              Mejora contraste y bordes en toda la app.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={interfacePrefs.highContrast}
            onClick={onToggleHighContrast}
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
              interfacePrefs.highContrast ? 'bg-[#FF4D5A]' : 'bg-[#D4D4D8]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                interfacePrefs.highContrast ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={onCycleTextSize}
          className="w-full py-2.5 px-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[13px] font-semibold flex items-center justify-between hover:border-[#FF4D5A]"
        >
          <span>
            Tamaño de texto:{' '}
            <strong>
              {interfacePrefs.textSize === 'xlarge'
                ? 'Muy grande'
                : interfacePrefs.textSize === 'large'
                ? 'Grande'
                : 'Normal'}
            </strong>
          </span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            text_fields
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenPreferences}
          className="w-full py-2.5 px-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[13px] font-semibold flex items-center justify-between hover:border-[#FF4D5A]"
        >
          <span>Editar todas las preferencias (11 interfaz + 9 descubrimiento)</span>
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
