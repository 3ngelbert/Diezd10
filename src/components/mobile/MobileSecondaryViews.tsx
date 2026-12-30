import React, { useEffect, useState } from 'react';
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
  CloudCollection,
  CloudCollectionItem,
} from '../../services/discoveryApiService';
import {
  isDemoPreviewMode,
  isVisitorRegistered,
  linkAccountEmail,
  resendEmailVerification,
  SessionConnectionState,
  setAccountPassword,
  updateAccountDisplayName,
  VisitorSessionSnapshot,
} from '../../services/visitorAuthService';
import {
  processAvatarImageToWebp,
  removeUserAvatar,
  uploadUserAvatar,
} from '../../services/avatarStorageService';
import {
  PermissionsResolution,
  PlanTier,
  StudioDemoPreviewState,
} from '../../services/permissionsQuotaService';
import { Assistant } from '../../services/privateAssistantsService';
import {
  formatSavedRelativeTime,
  getSavedPlacesPage,
  loadCircles,
  loadCollections,
  loadEvidences,
} from '../../services/collectionsCirclesService';
import { CompatibilityRing } from '../CompatibilityRing';
import { SmartImage } from '../SmartImage';
import { CommunityHubTab } from './CommunityHubSheet';
import { EvidencesView } from './EvidencesView';
import { VideosStudioTab } from '../studio/VideosStudioSheet';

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
      className="flex-1 min-h-0 overflow-y-auto bg-[#F7F7F8] px-4 pb-6 flex flex-col gap-3.5"
      style={{
        paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))',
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
  likedIds?: string[];
  cloudCollections?: CloudCollection[];
  cloudItems?: CloudCollectionItem[];
  isRealBackendMode?: boolean;
  communityVersion?: number;
  currentUsername?: string;
  isRegistered: boolean;
  onRequireRegistration: () => void;
  onSelectPlace: (placeId: string) => void;
  onRemoveSaved: (placeId: string) => void;
  onToggleLike?: (placeId: string) => void;
  onOpenSaveDestination: (placeId: string) => void;
  onOpenCompatibility?: (place: DiscoveryPlace) => void;
  onOpenCommunityHub: (tab: CommunityHubTab) => void;
  onExplore: () => void;
  initialSubTab?: 'guardados' | 'favoritos' | 'evidencias';
  subTabRequestNonce?: number;
  onRequireCollaborateRegistration?: () => void;
  onExploreToSave?: () => void;
  onDataChanged?: () => void;
  onNotify?: (msg: string) => void;
}

export const SavedPlacesView: React.FC<SavedPlacesViewProps> = ({
  places,
  compatibilityByPlaceId,
  savedIds,
  likedIds = [],
  cloudCollections = [],
  cloudItems = [],
  isRealBackendMode = false,
  communityVersion = 0,
  currentUsername = 'tu.usuario',
  isRegistered,
  onRequireRegistration,
  onSelectPlace,
  onRemoveSaved,
  onToggleLike,
  onOpenSaveDestination,
  onOpenCompatibility,
  onOpenCommunityHub,
  onExplore,
  initialSubTab = 'guardados',
  subTabRequestNonce = 0,
  onRequireCollaborateRegistration,
  onExploreToSave,
  onDataChanged,
  onNotify,
}) => {
  const [savedPage, setSavedPage] = useState(1);
  const [activeListTab, setActiveListTab] = useState<'guardados' | 'favoritos' | 'evidencias'>(
    initialSubTab
  );
  const [localEvidenceVersion, setLocalEvidenceVersion] = useState(0);

  useEffect(() => {
    if (subTabRequestNonce > 0) {
      setActiveListTab(initialSubTab);
    }
  }, [subTabRequestNonce, initialSubTab]);

  void communityVersion;
  void localEvidenceVersion;
  void cloudItems;
  const collectionsCount = isRealBackendMode ? cloudCollections.length : loadCollections().length;
  const activeCircles = loadCircles().filter((c) => c.status !== 'archived');
  const cleanUser = currentUsername.trim().replace(/^@+/, '').toLowerCase();
  const memberCirclesCount = activeCircles.filter((c) =>
    c.members.some(
      (m) =>
        m.username.toLowerCase() === cleanUser ||
        (m.id === 'm-1' && (!cleanUser || cleanUser === 'tu.usuario'))
    )
  ).length;
  const ownedCirclesCount = activeCircles.filter((c) =>
    c.members.some(
      (m) =>
        m.role === 'owner' &&
        (m.username.toLowerCase() === cleanUser ||
          (m.id === 'm-1' && (!cleanUser || cleanUser === 'tu.usuario')))
    )
  ).length;
  const evidencesCount = loadEvidences().length;

  const placesById = new Map(places.map((p) => [p.id, p]));
  const pagedSaved = getSavedPlacesPage({
    savedIds,
    page: savedPage,
    pageSize: 6,
  });
  const favoritePlaces = likedIds
    .map((id) => placesById.get(id))
    .filter((p): p is DiscoveryPlace => Boolean(p));

  return (
    <div
      className="flex-1 min-h-0 overflow-y-auto bg-[#F7F7F8] px-4 pb-6 flex flex-col gap-3.5"
      style={{
        paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))',
      }}
    >
      <div>
        <h1 className="font-headline text-[22px] font-extrabold text-[#121214]">Guardados</h1>
        <p className="font-body text-[13px] text-[#5E5E66]">
          Tus lugares guardados, favoritos, colecciones, círculos y evidencias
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

      {/* Tres accesos principales de comunidad y organización con contadores reales */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onOpenCommunityHub('colecciones')}
          className="bg-white rounded-xl border border-[#E4E4E7] p-3 text-left hover:border-[#FF4D5A] transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="material-symbols-outlined text-[20px] text-[#FF4D5A]" aria-hidden="true">
              collections_bookmark
            </span>
            <span className="font-mono text-[12px] font-bold text-[#121214] tabular-nums">
              {collectionsCount}
            </span>
          </div>
          <div className="mt-2">
            <p className="font-headline text-[13px] font-bold text-[#121214]">Colecciones</p>
            <p className="font-body text-[10.5px] text-[#5E5E66] leading-tight mt-0.5">
              Listas privadas
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenCommunityHub('circulos')}
          className="bg-white rounded-xl border border-[#E4E4E7] p-3 text-left hover:border-[#FF4D5A] transition-colors flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span className="material-symbols-outlined text-[20px] text-[#FF4D5A]" aria-hidden="true">
              diversity_3
            </span>
            <span className="font-mono text-[12px] font-bold text-[#121214] tabular-nums">
              {memberCirclesCount}
            </span>
          </div>
          <div className="mt-2">
            <p className="font-headline text-[13px] font-bold text-[#121214]">Círculos</p>
            <p className="font-body text-[10.5px] text-[#5E5E66] leading-tight mt-0.5">
              {ownedCirclesCount > 0 ? `${ownedCirclesCount} propio${ownedCirclesCount > 1 ? 's' : ''}` : 'Compartidos'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveListTab('evidencias')}
          aria-pressed={activeListTab === 'evidencias'}
          className={`rounded-xl border p-3 text-left transition-colors flex flex-col justify-between ${
            activeListTab === 'evidencias'
              ? 'border-[#FF4D5A] bg-[#FFF0F1]/40'
              : 'bg-white border-[#E4E4E7] hover:border-[#FF4D5A]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="material-symbols-outlined text-[20px] text-[#FF4D5A]" aria-hidden="true">
              fact_check
            </span>
            <span className="font-mono text-[12px] font-bold text-[#121214] tabular-nums">
              {evidencesCount}
            </span>
          </div>
          <div className="mt-2">
            <p className="font-headline text-[13px] font-bold text-[#121214]">Evidencias</p>
            <p className="font-body text-[10.5px] text-[#5E5E66] leading-tight mt-0.5">
              Aportaciones
            </p>
          </div>
        </button>
      </div>

      {/* Selector Guardados, Favoritos y Evidencias en el interior de Guardados */}
      <div
        role="tablist"
        aria-label="Secciones de Guardados"
        className="grid grid-cols-3 gap-1 bg-white p-1 rounded-xl border border-[#E4E4E7]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeListTab === 'guardados'}
          onClick={() => setActiveListTab('guardados')}
          className={`min-h-[40px] py-2 px-2 rounded-lg text-[12px] font-bold transition-colors truncate ${
            activeListTab === 'guardados'
              ? 'bg-[#121214] text-white'
              : 'text-[#52525B] hover:bg-[#F7F7F8]'
          }`}
        >
          Guardados ({pagedSaved.total})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeListTab === 'favoritos'}
          onClick={() => setActiveListTab('favoritos')}
          className={`min-h-[40px] py-2 px-2 rounded-lg text-[12px] font-bold transition-colors truncate ${
            activeListTab === 'favoritos'
              ? 'bg-[#121214] text-white'
              : 'text-[#52525B] hover:bg-[#F7F7F8]'
          }`}
        >
          Favoritos ({favoritePlaces.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeListTab === 'evidencias'}
          onClick={() => setActiveListTab('evidencias')}
          className={`min-h-[40px] py-2 px-2 rounded-lg text-[12px] font-bold transition-colors truncate ${
            activeListTab === 'evidencias'
              ? 'bg-[#121214] text-white'
              : 'text-[#52525B] hover:bg-[#F7F7F8]'
          }`}
        >
          Evidencias ({evidencesCount})
        </button>
      </div>

      {activeListTab === 'evidencias' ? (
        <section aria-label="Evidencias de accesibilidad" className="space-y-3">
          <div className="bg-white rounded-2xl border border-[#E4E4E7] p-3.5 shadow-sm space-y-3">
            <div>
              <h2 className="font-headline text-[16px] font-extrabold text-[#121214]">
                Evidencias
              </h2>
              <p className="font-body text-[12.5px] text-[#5E5E66]">
                Aporta observaciones reales de accesibilidad y confirma datos en lugares guardados.
              </p>
            </div>
            <EvidencesView
              savedIds={savedIds}
              isRegistered={isRegistered}
              onRequireRegistration={() =>
                onRequireCollaborateRegistration
                  ? onRequireCollaborateRegistration()
                  : onRequireRegistration()
              }
              onExploreToSave={onExploreToSave || onExplore}
              onNotify={onNotify}
              onEvidencesChanged={() => {
                setLocalEvidenceVersion((v) => v + 1);
                onDataChanged?.();
              }}
            />
          </div>
        </section>
      ) : activeListTab === 'guardados' ? (
        pagedSaved.total === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 text-center flex flex-col items-center gap-3">
            <span className="material-symbols-outlined text-[32px] text-[#FF4D5A]">
              bookmark_border
            </span>
            <p className="font-body text-[14px] font-semibold text-[#121214]">
              Aún no tienes lugares guardados
            </p>
            <p className="font-body text-[12.5px] text-[#5E5E66]">
              Toca el ícono de marcador en cualquier video, resultado o perfil para elegir dónde guardarlo.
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
            {pagedSaved.entries.map((entry) => {
              const place = placesById.get(entry.placeId);
              if (!place) return null;
              const evalResult = compatibilityByPlaceId?.[place.id];
              const status = evalResult?.status ?? (place.characteristics.accessConfirmed ? 'verified' : 'insufficient');

              return (
                <article
                  key={place.id}
                  className="bg-white rounded-xl border border-[#E4E4E7] p-2.5 shadow-sm flex items-center gap-2"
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

                  {/* Distintivo circular D10 con halo entre imagen y descripción */}
                  <div className="shrink-0 -ml-4 z-10">
                    <CompatibilityRing
                      status={status}
                      size="sm"
                      theme="light"
                      onClick={onOpenCompatibility ? () => onOpenCompatibility(place) : undefined}
                      ariaLabel={`Distintivo D10 de ${place.title}: ${
                        evalResult?.statusLabel || 'Información insuficiente'
                      }. Toca para ver las características documentadas.`}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectPlace(place.id)}
                      className="w-full text-left"
                    >
                      <h3 className="font-headline text-[14px] font-bold text-[#121214] truncate">
                        {place.title}
                      </h3>
                      <p className="font-body text-[12px] text-[#5E5E66] truncate">
                        {place.categoryLabel}
                      </p>
                      <p className="font-mono text-[10.5px] text-[#5E5E66] mt-0.5">
                        {formatSavedRelativeTime(entry.savedAt)}
                      </p>
                    </button>
                    <div className="flex items-center gap-2 mt-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenSaveDestination(place.id)}
                        className="text-[11px] font-semibold text-[#BE1F23] hover:underline"
                      >
                        Gestionar destinos
                      </button>
                      <span className="text-[#D4D4D8]">·</span>
                      <button
                        type="button"
                        onClick={() => onRemoveSaved(place.id)}
                        aria-label={`Quitar ${place.title}`}
                        className="text-[11px] font-semibold text-[#5E5E66] hover:text-[#FF4D5A]"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}

            {pagedSaved.hasMore && (
              <button
                type="button"
                onClick={() => setSavedPage((p) => p + 1)}
                className="w-full py-2.5 rounded-xl bg-white border border-[#E4E4E7] text-[#121214] text-[12.5px] font-semibold hover:border-[#FF4D5A]"
              >
                Ver más guardados ({pagedSaved.total - pagedSaved.entries.length} restantes)
              </button>
            )}
          </div>
        )
      ) : favoritePlaces.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 text-center flex flex-col items-center gap-3">
          <span className="material-symbols-outlined text-[32px] text-[#FF4D5A]">
            favorite_border
          </span>
          <p className="font-body text-[14px] font-semibold text-[#121214]">
            Aún no tienes lugares en Favoritos
          </p>
          <p className="font-body text-[12.5px] text-[#5E5E66]">
            Toca «Me encanta» en cualquier video o ficha pública para reunir tus favoritos aquí.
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
          {favoritePlaces.map((place) => {
            const evalResult = compatibilityByPlaceId?.[place.id];
            const status = evalResult?.status ?? (place.characteristics.accessConfirmed ? 'verified' : 'insufficient');
            return (
              <article
                key={place.id}
                className="bg-white rounded-xl border border-[#E4E4E7] p-2.5 shadow-sm flex items-center gap-2"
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

                <div className="shrink-0 -ml-4 z-10">
                  <CompatibilityRing
                    status={status}
                    size="sm"
                    theme="light"
                    onClick={onOpenCompatibility ? () => onOpenCompatibility(place) : undefined}
                    ariaLabel={`Distintivo D10 de ${place.title}: ${
                      evalResult?.statusLabel || 'Información insuficiente'
                    }. Toca para ver las características documentadas.`}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectPlace(place.id)}
                    className="w-full text-left"
                  >
                    <h3 className="font-headline text-[14px] font-bold text-[#121214] truncate">
                      {place.title}
                    </h3>
                    <p className="font-body text-[12px] text-[#5E5E66] truncate">
                      {place.categoryLabel}
                    </p>
                    <p className="font-body text-[11.5px] text-[#52525B] line-clamp-1 mt-0.5">
                      {place.shortDesc}
                    </p>
                  </button>
                  <div className="flex items-center gap-2 mt-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenSaveDestination(place.id)}
                      className="text-[11px] font-semibold text-[#BE1F23] hover:underline"
                    >
                      Guardar en colección
                    </button>
                    {onToggleLike && (
                      <>
                        <span className="text-[#D4D4D8]">·</span>
                        <button
                          type="button"
                          onClick={() => onToggleLike(place.id)}
                          aria-label={`Quitar ${place.title} de Favoritos`}
                          className="text-[11px] font-semibold text-[#5E5E66] hover:text-[#FF4D5A]"
                        >
                          Quitar de favoritos
                        </button>
                      </>
                    )}
                  </div>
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
  authConnectionState?: SessionConnectionState;
  activeProfile: ExperienceProfile;
  permissions: PermissionsResolution;
  authorizedAssistants: Assistant[];
  demoPreview: StudioDemoPreviewState;
  savedCount: number;
  likedCount: number;
  interfacePrefs: InterfacePreferences;
  socialPrivacy?: { discoverByPhone: boolean; allowWhatsAppContact: boolean };
  personalWorkspacePlanLabel?: string;
  onChangeSocialPrivacy?: (patch: {
    discoverByPhone?: boolean;
    allowWhatsAppContact?: boolean;
  }) => void;
  onToggleAccessibleNavigation: () => void;
  onCycleTextSize: () => void;
  onToggleHighContrast: () => void;
  onOpenLogin?: () => void;
  onOpenRegistration: () => void;
  onOpenRecoveryPassword?: () => void;
  onOpenWhatsAppVerification?: () => void;
  onRetrySessionSync?: () => void;
  onAvatarUpdated?: (patch: { avatarUrl?: string; avatarPath?: string | null }) => void;
  onDisplayNameUpdated?: (fullName: string) => void;
  onEmailUpdated?: (email: string) => void;
  onUpdateDemoUserProfile?: (patch: { fullName?: string; avatarUrl?: string }) => void;
  onResetDemoSession: () => void;
  onSignOutReal?: () => void;
  onOpenExperienceProfiles: () => void;
  onOpenPreferences: () => void;
  onOpenCommunityHub: (tab: CommunityHubTab) => void;
  onOpenVideosStudio: (initialTab: VideosStudioTab) => void;
  onOpenSpeech: () => void;
  onOpenPersonalResults: () => void;
  onOpenPrivateAssistant: (assistant: Assistant) => void;
  onOpenPlanComparison: () => void;
  onUpdateDemoPreview: (next: StudioDemoPreviewState) => void;
  onReplayVisualIntro: () => void;
  onOpenTutorial: () => void;
  isSuperAdmin?: boolean;
  onSwitchWorkspace: (ws: 'mobile' | 'business' | 'admin') => void;
  onNotify?: (msg: string) => void;
}

const DEMO_AVATAR_PRESETS = [
  { id: 'av-default', label: 'Sofia', url: D10_IMAGES.avatar },
  { id: 'av-pipila', label: 'Mirador', url: D10_IMAGES.pipilaMirador },
  { id: 'av-centro', label: 'Centro', url: D10_IMAGES.centroHistorico },
  { id: 'av-cafe', label: 'Café', url: D10_IMAGES.cafeSanRoque },
];

function getInitials(name?: string | null): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'D10';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const UserProfileTabView: React.FC<UserProfileTabViewProps> = ({
  visitorSession,
  authConnectionState = 'visitor',
  activeProfile,
  permissions,
  authorizedAssistants,
  demoPreview,
  savedCount,
  likedCount,
  interfacePrefs,
  socialPrivacy = { discoverByPhone: false, allowWhatsAppContact: false },
  personalWorkspacePlanLabel,
  onChangeSocialPrivacy,
  onToggleAccessibleNavigation,
  onCycleTextSize,
  onToggleHighContrast,
  onOpenLogin,
  onOpenRegistration,
  onOpenRecoveryPassword,
  onOpenWhatsAppVerification,
  onRetrySessionSync,
  onAvatarUpdated,
  onDisplayNameUpdated,
  onEmailUpdated,
  onUpdateDemoUserProfile,
  onResetDemoSession,
  onSignOutReal,
  onOpenExperienceProfiles,
  onOpenPreferences,
  onOpenCommunityHub,
  onOpenVideosStudio,
  onOpenSpeech,
  onOpenPersonalResults,
  onOpenPrivateAssistant,
  onOpenPlanComparison,
  onUpdateDemoPreview,
  onReplayVisualIntro,
  onOpenTutorial,
  isSuperAdmin = false,
  onSwitchWorkspace,
  onNotify,
}) => {
  const registered = isVisitorRegistered(visitorSession);
  const demoMode = isDemoPreviewMode();
  void activeProfile;
  void savedCount;
  void likedCount;
  void onOpenExperienceProfiles;
  void onOpenCommunityHub;
  const [devDemoOpen, setDevDemoOpen] = useState(demoPreview.enabled);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [draftName, setDraftName] = useState(visitorSession.user?.fullName || '');
  const [draftAvatar, setDraftAvatar] = useState(
    visitorSession.user?.avatarUrl || (demoMode ? D10_IMAGES.avatar : '')
  );

  // Real profile avatar upload & crop preview state
  const avatarGalleryInputRef = React.useRef<HTMLInputElement | null>(null);
  const avatarCameraInputRef = React.useRef<HTMLInputElement | null>(null);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [avatarPendingBlob, setAvatarPendingBlob] = useState<Blob | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  // Real account security / email / name management
  const [securityOpen, setSecurityOpen] = useState(false);
  const [realDisplayName, setRealDisplayName] = useState(visitorSession.user?.fullName || '');
  const [newAccountPassword, setNewAccountPassword] = useState('');
  const [confirmAccountPassword, setConfirmAccountPassword] = useState('');
  const [linkEmailInput, setLinkEmailInput] = useState(visitorSession.user?.email || '');
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityFeedback, setSecurityFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  React.useEffect(() => {
    setAvatarLoadFailed(false);
  }, [visitorSession.user?.avatarUrl]);

  React.useEffect(() => {
    if (visitorSession.user?.fullName) {
      setRealDisplayName(visitorSession.user.fullName);
    }
    if (visitorSession.user?.email) {
      setLinkEmailInput(visitorSession.user.email);
    }
  }, [visitorSession.user?.fullName, visitorSession.user?.email]);

  React.useEffect(() => {
    return () => {
      if (avatarPreviewUrl) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
    };
  }, [avatarPreviewUrl]);

  const { limits, consumption } = permissions;
  const currentAvatarUrl = demoMode
    ? visitorSession.user?.avatarUrl || D10_IMAGES.avatar
    : visitorSession.user?.avatarUrl || '';
  const planDisplayLabel = personalWorkspacePlanLabel || permissions.planLabel;
  const isWhatsappVerifiedAccount = Boolean(
    visitorSession.user?.whatsappVerified ||
      visitorSession.user?.authMode === 'supabase-whatsapp'
  );
  const isEmailOnlyAccount =
    registered &&
    visitorSession.user?.authMode === 'supabase-email' &&
    !isWhatsappVerifiedAccount;
  const isRestoringSession = !demoMode && authConnectionState === 'restoring' && !registered;
  const isOfflineDegraded = !demoMode && registered && authConnectionState === 'offline-degraded';

  const handleSelectAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      const processed = await processAvatarImageToWebp(file);
      if (avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreviewUrl);
      }
      setAvatarPendingBlob(processed.blob);
      setAvatarPreviewUrl(processed.previewDataUrl);
      setAvatarMenuOpen(false);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleConfirmAvatarUpload = async () => {
    if (!avatarPendingBlob || !visitorSession.user?.id) return;
    setAvatarBusy(true);
    setAvatarError(null);
    const res = await uploadUserAvatar(
      visitorSession.user.id,
      avatarPendingBlob,
      avatarPreviewUrl || undefined
    );
    setAvatarBusy(false);
    if (!res.ok) {
      setAvatarError(res.message || 'No se pudo subir la foto.');
      return;
    }
    if (avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarPreviewUrl(null);
    setAvatarPendingBlob(null);
    setAvatarMenuOpen(false);
    onAvatarUpdated?.({
      avatarUrl: res.signedUrl,
      avatarPath: res.avatarPath || null,
    });
    onNotify?.('Foto de perfil actualizada.');
  };

  const handleCancelAvatarPreview = () => {
    if (avatarPreviewUrl && avatarPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreviewUrl);
    }
    setAvatarPreviewUrl(null);
    setAvatarPendingBlob(null);
    setAvatarError(null);
  };

  const handleDeleteRealAvatar = async () => {
    if (!visitorSession.user?.id) return;
    setAvatarBusy(true);
    setAvatarError(null);
    const res = await removeUserAvatar(visitorSession.user.id, visitorSession.user.avatarPath);
    setAvatarBusy(false);
    if (!res.ok) {
      setAvatarError(res.message || 'No se pudo eliminar la foto.');
      return;
    }
    setAvatarMenuOpen(false);
    onAvatarUpdated?.({ avatarUrl: undefined, avatarPath: null });
    onNotify?.('Foto de perfil eliminada.');
  };

  const handleAvatarTap = () => {
    if (demoMode) {
      if (registered && onUpdateDemoUserProfile) {
        setDraftName(visitorSession.user?.fullName || '');
        setDraftAvatar(visitorSession.user?.avatarUrl || D10_IMAGES.avatar);
        setEditingIdentity((v) => !v);
      } else {
        (onOpenLogin || onOpenRegistration)();
      }
      return;
    }
    if (!registered) {
      (onOpenLogin || onOpenRegistration)();
      return;
    }
    setAvatarError(null);
    setAvatarMenuOpen((v) => !v);
  };

  const handleSaveRealName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityFeedback(null);
    setSecurityBusy(true);
    const res = await updateAccountDisplayName(realDisplayName);
    setSecurityBusy(false);
    if (!res.ok) {
      setSecurityFeedback({ type: 'err', text: res.message });
      return;
    }
    onDisplayNameUpdated?.(realDisplayName.trim());
    setSecurityFeedback({ type: 'ok', text: res.message });
    onNotify?.('Nombre actualizado.');
  };

  const handleSaveRealPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityFeedback(null);
    if (newAccountPassword.length < 8) {
      setSecurityFeedback({ type: 'err', text: 'La contraseña debe tener al menos 8 caracteres.' });
      return;
    }
    if (newAccountPassword !== confirmAccountPassword) {
      setSecurityFeedback({ type: 'err', text: 'Las contraseñas no coinciden.' });
      return;
    }
    setSecurityBusy(true);
    const res = await setAccountPassword(newAccountPassword);
    setSecurityBusy(false);
    if (!res.ok) {
      setSecurityFeedback({ type: 'err', text: res.message });
      return;
    }
    setNewAccountPassword('');
    setConfirmAccountPassword('');
    setSecurityFeedback({ type: 'ok', text: res.message });
    onNotify?.('Contraseña actualizada.');
  };

  const handleLinkRealEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityFeedback(null);
    setSecurityBusy(true);
    const res = await linkAccountEmail(linkEmailInput);
    setSecurityBusy(false);
    if (!res.ok) {
      setSecurityFeedback({ type: 'err', text: res.message });
      return;
    }
    onEmailUpdated?.(linkEmailInput.trim());
    setSecurityFeedback({ type: 'ok', text: res.message });
    onNotify?.('Correo vinculado.');
  };

  const handleResendVerificationEmail = async () => {
    const email = visitorSession.user?.email;
    if (!email) return;
    setSecurityBusy(true);
    const res = await resendEmailVerification(email);
    setSecurityBusy(false);
    setSecurityFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  return (
    <div
      className="flex-1 min-h-0 overflow-y-auto bg-[#F7F7F8] px-4 pb-6 flex flex-col gap-3.5"
      style={{
        paddingTop: 'calc(20px + env(safe-area-inset-top, 0px))',
      }}
    >
      {/* Tarjeta de identidad: jamás muestra Visitante mientras restaura sesión */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-3">
        {isRestoringSession ? (
          <div className="flex items-center gap-3.5 py-2" role="status" aria-live="polite">
            <span className="w-14 h-14 rounded-full bg-[#E4E4E7] animate-pulse shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-36 rounded bg-[#E4E4E7] animate-pulse" />
              <div className="h-3 w-48 rounded bg-[#F4F4F5] animate-pulse" />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={handleAvatarTap}
              aria-expanded={registered && !demoMode ? avatarMenuOpen : undefined}
              aria-label={
                registered
                  ? currentAvatarUrl
                    ? 'Opciones de fotografía de perfil: cambiar o eliminar foto'
                    : 'Subir fotografía de perfil'
                  : 'Inicia sesión o regístrate para subir tu fotografía'
              }
              className="relative w-16 h-16 rounded-full shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D5A]"
            >
              {currentAvatarUrl && !avatarLoadFailed ? (
                <img
                  src={currentAvatarUrl}
                  alt={registered && visitorSession.user ? visitorSession.user.fullName : 'Avatar Diezd10'}
                  onError={() => setAvatarLoadFailed(true)}
                  className="w-16 h-16 rounded-full object-cover border border-[#E4E4E7] bg-[#F7F7F8]"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className={`w-16 h-16 rounded-full border flex items-center justify-center font-headline text-[17px] font-extrabold ${
                    registered
                      ? 'bg-[#121214] text-white border-[#121214]'
                      : 'bg-[#F7F7F8] text-[#52525B] border-[#E4E4E7]'
                  }`}
                >
                  {registered && visitorSession.user ? (
                    getInitials(visitorSession.user.fullName)
                  ) : (
                    <span className="material-symbols-outlined text-[28px]">person_outline</span>
                  )}
                </div>
              )}
              <span
                aria-hidden="true"
                className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#121214] text-white border-2 border-white shadow-sm flex items-center justify-center group-hover:bg-[#FF4D5A] transition-colors"
              >
                <span className="material-symbols-outlined text-[13px]">photo_camera</span>
              </span>
            </button>

            <div className="min-w-0 flex-1">
              {registered && visitorSession.user ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="font-headline text-[18px] font-extrabold text-[#121214] truncate">
                      {visitorSession.user.fullName}
                    </h1>
                    {demoMode && onUpdateDemoUserProfile ? (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftName(visitorSession.user?.fullName || '');
                          setDraftAvatar(visitorSession.user?.avatarUrl || D10_IMAGES.avatar);
                          setEditingIdentity((v) => !v);
                        }}
                        className="font-body text-[11px] font-semibold text-[#BE1F23] hover:underline shrink-0"
                      >
                        {editingIdentity ? 'Cerrar' : 'Editar'}
                      </button>
                    ) : !demoMode ? (
                      <button
                        type="button"
                        onClick={() => setSecurityOpen((v) => !v)}
                        className="font-body text-[11.5px] font-semibold text-[#BE1F23] hover:underline shrink-0"
                      >
                        {securityOpen ? 'Cerrar' : 'Seguridad y datos'}
                      </button>
                    ) : null}
                  </div>
                  <p
                    className={`font-body text-[12.5px] font-semibold truncate ${
                      isEmailOnlyAccount ? 'text-[#92400E]' : 'text-[#065F46]'
                    }`}
                  >
                    @{visitorSession.user.username}
                    {visitorSession.user.whatsappNumber
                      ? ` · ${visitorSession.user.whatsappNumber}`
                      : visitorSession.user.email
                        ? ` · ${visitorSession.user.email}`
                        : ''}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-semibold ${
                        isEmailOnlyAccount
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#ECFDF5] text-[#065F46]'
                      }`}
                    >
                      {isEmailOnlyAccount
                        ? 'Correo activo · WhatsApp pendiente'
                        : visitorSession.user.authMode === 'demo-decoupled'
                          ? 'Demo local'
                          : 'WhatsApp verificado'}
                    </span>
                    <span className="font-mono text-[10.5px] text-[#5E5E66]">
                      Plan {planDisplayLabel}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <h1 className="font-headline text-[18px] font-extrabold text-[#121214]">
                    Visitante Diezd10
                  </h1>
                  <p className="font-body text-[12.5px] text-[#5E5E66]">
                    Modo exploración · Activa tu cuenta para crear y guardar
                  </p>
                </>
              )}
            </div>
          </div>
        )}

        {isOfflineDegraded && (
          <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 flex items-center justify-between gap-2">
            <p className="font-body text-[11.5px] text-[#92400E]">
              Conexión temporalmente inestable; tu sesión sigue activa.
            </p>
            {onRetrySessionSync && (
              <button
                type="button"
                onClick={onRetrySessionSync}
                className="px-2.5 py-1 rounded-lg bg-[#92400E] text-white text-[11px] font-semibold shrink-0"
              >
                Reintentar
              </button>
            )}
          </div>
        )}

        {/* Inputs ocultos y menú interactivo de fotografía (cámara, galería, cambiar, eliminar) */}
        {registered && !demoMode && (
          <>
            <input
              ref={avatarCameraInputRef}
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleSelectAvatarFile}
              className="hidden"
            />
            <input
              ref={avatarGalleryInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              onChange={handleSelectAvatarFile}
              className="hidden"
            />

            {(avatarMenuOpen || avatarPreviewUrl || avatarError) && (
              <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 space-y-2.5">
                {avatarPreviewUrl ? (
                  <div className="flex items-center gap-3">
                    <img
                      src={avatarPreviewUrl}
                      alt="Vista previa de fotografía de perfil"
                      className="w-14 h-14 rounded-full object-cover border-2 border-[#FF4D5A] shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <p className="font-body text-[12px] font-semibold text-[#121214]">
                        Vista previa cuadrada (WebP ≤ 1 MB)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={avatarBusy}
                          onClick={handleConfirmAvatarUpload}
                          className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[11.5px] font-semibold disabled:opacity-50"
                        >
                          {avatarBusy ? 'Guardando…' : 'Guardar foto'}
                        </button>
                        <button
                          type="button"
                          disabled={avatarBusy}
                          onClick={handleCancelAvatarPreview}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-[#52525B] text-[11.5px] font-semibold"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  </div>
                ) : avatarMenuOpen ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-headline text-[12.5px] font-bold text-[#121214]">
                        {currentAvatarUrl ? 'Cambiar fotografía de perfil' : 'Fotografía de perfil'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setAvatarMenuOpen(false)}
                        aria-label="Cerrar opciones de fotografía"
                        className="text-[11px] font-semibold text-[#5E5E66] hover:text-[#121214]"
                      >
                        Cerrar
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={() => avatarCameraInputRef.current?.click()}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] hover:border-[#FF4D5A] text-[12px] font-semibold text-[#121214] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[17px] text-[#FF4D5A]" aria-hidden="true">
                          photo_camera
                        </span>
                        <span>Tomar fotografía</span>
                      </button>
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={() => avatarGalleryInputRef.current?.click()}
                        className="min-h-[42px] px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] hover:border-[#FF4D5A] text-[12px] font-semibold text-[#121214] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[17px] text-[#121214]" aria-hidden="true">
                          photo_library
                        </span>
                        <span>{currentAvatarUrl ? 'Cambiar de galería' : 'Galería'}</span>
                      </button>
                    </div>
                    {currentAvatarUrl && (
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={handleDeleteRealAvatar}
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#FECACA] hover:bg-[#FEF2F2] text-[12px] font-semibold text-[#BE1F23] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          delete
                        </span>
                        <span>{avatarBusy ? 'Eliminando…' : 'Eliminar fotografía existente'}</span>
                      </button>
                    )}
                  </div>
                ) : null}

                {avatarError && (
                  <p role="alert" className="font-body text-[11.5px] font-semibold text-[#BE1F23]">
                    {avatarError}
                  </p>
                )}
              </div>
            )}
          </>
        )}

        {/* Seguridad, nombre, contraseña y correo real */}
        {registered && !demoMode && securityOpen && (
          <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3.5 space-y-3.5">
            <form onSubmit={handleSaveRealName} className="space-y-2">
              <label className="block font-body text-[11.5px] font-semibold text-[#121214]">
                Nombre visible
                <div className="flex gap-1.5 mt-1">
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={realDisplayName}
                    onChange={(e) => setRealDisplayName(e.target.value)}
                    className="flex-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[13px]"
                  />
                  <button
                    type="submit"
                    disabled={securityBusy}
                    className="px-3 py-1.5 rounded-lg bg-[#121214] text-white text-[12px] font-semibold disabled:opacity-50"
                  >
                    Guardar
                  </button>
                </div>
              </label>
            </form>

            <form onSubmit={handleSaveRealPassword} className="space-y-2 pt-2 border-t border-[#E4E4E7]">
              <p className="font-body text-[11.5px] font-semibold text-[#121214]">
                Establecer o cambiar contraseña
              </p>
              <input
                type="password"
                minLength={8}
                autoComplete="new-password"
                value={newAccountPassword}
                onChange={(e) => setNewAccountPassword(e.target.value)}
                placeholder="Nueva contraseña (mínimo 8 caracteres)"
                className="w-full rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[13px]"
              />
              <input
                type="password"
                minLength={8}
                autoComplete="new-password"
                value={confirmAccountPassword}
                onChange={(e) => setConfirmAccountPassword(e.target.value)}
                placeholder="Confirmar contraseña"
                className="w-full rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[13px]"
              />
              <button
                type="submit"
                disabled={securityBusy}
                className="w-full py-2 rounded-lg bg-[#121214] text-white text-[12px] font-semibold disabled:opacity-50"
              >
                Guardar contraseña
              </button>
            </form>

            <form onSubmit={handleLinkRealEmail} className="space-y-2 pt-2 border-t border-[#E4E4E7]">
              <div className="flex items-center justify-between gap-2">
                <p className="font-body text-[11.5px] font-semibold text-[#121214]">
                  Correo electrónico
                </p>
                {visitorSession.user?.email && (
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold ${
                      visitorSession.user.emailVerified
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-[#FEF3C7] text-[#92400E]'
                    }`}
                  >
                    {visitorSession.user.emailVerified ? 'Verificado' : 'Por confirmar'}
                  </span>
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="email"
                  required
                  value={linkEmailInput}
                  onChange={(e) => setLinkEmailInput(e.target.value)}
                  placeholder="tu@correo.com"
                  className="flex-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[13px]"
                />
                <button
                  type="submit"
                  disabled={securityBusy}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-[#121214] text-[12px] font-semibold hover:border-[#FF4D5A] disabled:opacity-50"
                >
                  Vincular
                </button>
              </div>
              {visitorSession.user?.email && !visitorSession.user.emailVerified && (
                <button
                  type="button"
                  disabled={securityBusy}
                  onClick={handleResendVerificationEmail}
                  className="text-[11.5px] font-semibold text-[#BE1F23] hover:underline"
                >
                  Reenviar enlace de verificación
                </button>
              )}
            </form>

            {securityFeedback && (
              <p
                role="status"
                className={`font-body text-[12px] font-semibold ${
                  securityFeedback.type === 'ok' ? 'text-[#065F46]' : 'text-[#BE1F23]'
                }`}
              >
                {securityFeedback.text}
              </p>
            )}
          </div>
        )}

        {isEmailOnlyAccount && onOpenWhatsAppVerification && (
          <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3 flex flex-col gap-2">
            <p className="font-body text-[11.5px] text-[#92400E]">
              Tu cuenta por correo está activa para preferencias y consultas. Para publicar comentarios, listas públicas o funciones sociales confirma también tu WhatsApp.
            </p>
            <button
              type="button"
              onClick={onOpenWhatsAppVerification}
              className="self-start px-3 py-1.5 rounded-lg bg-[#128C7E] text-white text-[11.5px] font-semibold hover:bg-[#0F766E]"
            >
              Confirmar WhatsApp
            </button>
          </div>
        )}

        {registered && editingIdentity && demoMode && onUpdateDemoUserProfile && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateDemoUserProfile({
                fullName: draftName.trim() || visitorSession.user?.fullName,
                avatarUrl: draftAvatar,
              });
              setEditingIdentity(false);
            }}
            className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 space-y-2.5"
          >
            <label className="block">
              <span className="font-body text-[11px] font-semibold text-[#52525B]">
                Nombre visible (demo local)
              </span>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[13px]"
              />
            </label>

            <div>
              <span className="font-body text-[11px] font-semibold text-[#52525B] block mb-1.5">
                Avatar de demostración
              </span>
              <div className="flex items-center gap-2">
                {DEMO_AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDraftAvatar(preset.url)}
                    className={`rounded-full p-0.5 border-2 transition-colors ${
                      draftAvatar === preset.url ? 'border-[#FF4D5A]' : 'border-transparent'
                    }`}
                    aria-label={`Seleccionar avatar ${preset.label}`}
                  >
                    <SmartImage
                      src={preset.url}
                      alt={preset.label}
                      className="w-9 h-9 rounded-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-[#121214] text-white text-[12px] font-semibold"
            >
              Guardar perfil local
            </button>
          </form>
        )}

        {registered && isWhatsappVerifiedAccount && onChangeSocialPrivacy && (
          <div className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] divide-y divide-[#E4E4E7]">
            <SwitchControl
              checked={socialPrivacy.discoverByPhone}
              label="Permitir que me encuentren por teléfono"
              description="Solo usuarios verificados podrán ubicar tu @usuario mediante tu número."
              onToggle={() =>
                onChangeSocialPrivacy({
                  discoverByPhone: !socialPrivacy.discoverByPhone,
                })
              }
            />
            <SwitchControl
              checked={socialPrivacy.allowWhatsAppContact}
              label="Permitir contacto directo por WhatsApp"
              description="Habilita enlace directo contigo dentro de tus círculos autorizados."
              onToggle={() =>
                onChangeSocialPrivacy({
                  allowWhatsAppContact: !socialPrivacy.allowWhatsAppContact,
                })
              }
            />
          </div>
        )}

        {registered ? (
          <button
            type="button"
            onClick={demoMode ? onResetDemoSession : onSignOutReal || onResetDemoSession}
            className="w-full py-2 px-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#52525B] text-[12.5px] font-semibold hover:border-[#FF4D5A]"
          >
            {demoMode ? 'Volver a modo visitante (reiniciar demo)' : 'Cerrar sesión'}
          </button>
        ) : !isRestoringSession ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenLogin || onOpenRegistration}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#128C7E] text-white text-[13px] font-semibold hover:bg-[#0F766E] flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  login
                </span>
                <span>Iniciar sesión</span>
              </button>
              <button
                type="button"
                onClick={onOpenRegistration}
                className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[13px] font-semibold hover:border-[#FF4D5A] flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  person_add
                </span>
                <span>Registrarse</span>
              </button>
            </div>
            {onOpenRecoveryPassword && (
              <button
                type="button"
                onClick={onOpenRecoveryPassword}
                className="w-full text-center font-body text-[12px] font-semibold text-[#5E5E66] hover:text-[#121214] py-1"
              >
                ¿Olvidaste tu contraseña? Recuperar acceso
              </button>
            )}
          </div>
        ) : null}
      </div>

      {/* Botón principal destacado en la parte superior del perfil */}
      <button
        type="button"
        onClick={() => onOpenVideosStudio('carga')}
        className="w-full rounded-2xl bg-[#FF4D5A] hover:bg-[#BE1F23] text-white px-4 py-3.5 shadow-md flex items-center justify-between gap-3 transition-colors"
      >
        <div className="flex items-center gap-3 text-left min-w-0">
          <span className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              video_call
            </span>
          </span>
          <div className="min-w-0">
            <span className="block font-headline text-[15px] font-extrabold tracking-tight">
              SUBIR UN VIDEO
            </span>
            <span className="block font-body text-[12px] text-white/90">
              Crea, edita y comparte contenido
            </span>
          </div>
        </div>
        <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
          arrow_forward
        </span>
      </button>

      {/* Plan personal activo + Comparación de planes */}
      <section
        aria-label="Plan personal activo"
        className="bg-white rounded-2xl border border-[#E4E4E7] p-3.5 shadow-sm flex items-center justify-between gap-3"
      >
        <div className="min-w-0">
          <p className="font-mono text-[10.5px] uppercase tracking-wider text-[#5E5E66]">
            Tu plan personal
          </p>
          <p className="font-headline text-[15px] font-bold text-[#121214] truncate">
            {planDisplayLabel}
          </p>
          <p className="font-body text-[11.5px] text-[#5E5E66]">
            {consumption.originalVideosCount}/{limits.maxOriginalVideosPerMonth} videos ·{' '}
            {consumption.scriptsCount}/{limits.maxScriptsPerMonth} guiones este mes
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenPlanComparison}
          className="px-3 py-2 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[12px] font-semibold hover:border-[#FF4D5A] shrink-0"
        >
          Comparar planes
        </button>
      </section>

      {/* Mi estudio: VIDEOS, SPEECH y RESULTADOS personales (solo si el plan lo permite) */}
      <section
        aria-label="Mi estudio"
        className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-2.5"
      >
        <div>
          <h2 className="font-headline text-[15px] font-bold text-[#121214]">
            Mi estudio
          </h2>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Herramientas de creación audiovisual y guiones para tu espacio personal
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onOpenVideosStudio('biblioteca')}
            className="p-3 rounded-xl bg-[#FFF0F1] border border-[#FFADB5] text-left hover:bg-[#FFE6E8]"
          >
            <div className="flex items-center justify-between">
              <span className="font-headline text-[13.5px] font-bold text-[#BE1F23]">
                VIDEOS
              </span>
              <span className="material-symbols-outlined text-[18px] text-[#BE1F23]" aria-hidden="true">
                movie_edit
              </span>
            </div>
            <span className="font-body text-[11px] text-[#7F1D1D] block mt-1">
              {consumption.originalVideosCount}/{limits.maxOriginalVideosPerMonth} originales · Edición y SRT
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSpeech}
            className="p-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-left hover:border-[#FF4D5A]"
          >
            <div className="flex items-center justify-between">
              <span className="font-headline text-[13.5px] font-bold text-[#121214]">
                SPEECH
              </span>
              <span className="material-symbols-outlined text-[18px] text-[#FF4D5A]" aria-hidden="true">
                record_voice_over
              </span>
            </div>
            <span className="font-body text-[11px] text-[#5E5E66] block mt-1">
              {consumption.scriptsCount}/{limits.maxScriptsPerMonth} guiones · Chat y Teleprompter
            </span>
          </button>
        </div>

        {permissions.permissions.canViewPersonalResults && (
          <button
            type="button"
            onClick={onOpenPersonalResults}
            className="w-full p-3 rounded-xl bg-[#FAFAFB] border border-[#E4E4E7] text-left hover:border-[#FF4D5A] flex items-center justify-between gap-2"
          >
            <div>
              <span className="font-headline text-[13px] font-bold text-[#121214] block">
                RESULTADOS personales
              </span>
              <span className="font-body text-[11px] text-[#5E5E66]">
                Alcance e interacciones de tus videos personales publicados
              </span>
            </div>
            <span className="material-symbols-outlined text-[18px] text-[#121214]" aria-hidden="true">
              monitoring
            </span>
          </button>
        )}
      </section>

      {/* Mis asistentes: solo aparece si existen asistentes propios o compartidos autorizados */}
      {authorizedAssistants.length > 0 && (
        <section
          aria-label="Mis asistentes"
          className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-2.5"
        >
          <div>
            <h2 className="font-headline text-[15px] font-bold text-[#121214]">
              Mis asistentes
            </h2>
            <p className="font-body text-[12px] text-[#5E5E66]">
              Conversaciones privadas separadas del conocimiento público de Diezd10
            </p>
          </div>

          <div className="space-y-2">
            {authorizedAssistants.map((ast) => (
              <div
                key={ast.id}
                className="rounded-xl border border-[#E4E4E7] bg-[#FAFAFB] p-3 flex items-start justify-between gap-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[#121214] text-white font-headline text-[12px] font-bold flex items-center justify-center shrink-0">
                    {ast.avatarText}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-headline text-[13.5px] font-bold text-[#121214]">
                        {ast.name}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-semibold ${
                          ast.ownershipKind === 'own'
                            ? 'bg-[#ECFDF5] text-[#065F46]'
                            : 'bg-[#FFF0F1] text-[#BE1F23]'
                        }`}
                      >
                        {ast.ownershipKind === 'own' ? 'Propio' : 'Compartido contigo'}
                      </span>
                    </div>
                    <p className="font-body text-[11px] text-[#5E5E66] mt-0.5">
                      {ast.owner.ownerSpaceLabel}
                    </p>
                    <p className="font-body text-[11.5px] text-[#27272C] mt-1">
                      {ast.shortDescription}
                    </p>
                    <p className="font-mono text-[10px] text-[#5E5E66] mt-1">
                      {ast.lastUserActivity}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPrivateAssistant(ast)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#121214] text-white text-[11.5px] font-semibold shrink-0"
                >
                  Abrir
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Preferencias y perfiles (centralizado) */}
      <section
        aria-label="Preferencias y perfiles"
        className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-headline text-[15px] font-bold text-[#121214]">
              Preferencias y perfiles
            </h2>
            <p className="font-body text-[12px] text-[#5E5E66]">
              Configura tu perfil de experiencia, accesibilidad visual, navegación y criterios de compatibilidad.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPreferences}
            className="px-3 py-2 rounded-xl bg-[#121214] text-white text-[12px] font-semibold hover:bg-[#252529] shrink-0"
          >
            Abrir
          </button>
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
          className="w-full py-2.5 px-3 rounded-xl bg-[#FFF0F1] border border-[#FFADB5] text-[#BE1F23] text-[13px] font-semibold flex items-center justify-between hover:bg-[#FFE6E8]"
        >
          <span>Ir a Preferencias y perfiles</span>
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
          onClick={onReplayVisualIntro}
          className="w-full py-2.5 px-3 rounded-xl bg-[#F7F7F8] border border-[#E4E4E7] text-[#121214] text-[13px] font-semibold flex items-center justify-between hover:border-[#FF4D5A]"
        >
          <span>Repetir ayuda visual inicial del feed</span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            play_circle
          </span>
        </button>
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

      {/* Acceso comercial D10 Business (sin botón D10 Admin en app pública) */}
      <section
        aria-label="Espacio comercial"
        className="bg-white rounded-2xl border border-[#E4E4E7] p-4 shadow-sm flex flex-col gap-2.5"
      >
        <div>
          <h2 className="font-headline text-[15px] font-bold text-[#121214]">
            Gestión comercial Diezd10
          </h2>
          <p className="font-body text-[12px] text-[#5E5E66]">
            Administra tus organizaciones, perfiles comerciales, asistentes y resultados con tu misma identidad.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSwitchWorkspace('business')}
          className="w-full py-3 px-3.5 rounded-xl bg-[#121214] text-white text-[13.5px] font-semibold flex items-center justify-between hover:bg-[#252529]"
        >
          <span>D10 Business</span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_forward
          </span>
        </button>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => onSwitchWorkspace('admin')}
            className="w-full py-3 px-3.5 rounded-xl bg-[#BE1F23] text-white text-[13.5px] font-semibold flex items-center justify-between hover:bg-[#991B1B]"
          >
            <span>Abrir D10 Admin (Superadmin)</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              admin_panel_settings
            </span>
          </button>
        )}

        {demoMode && (
        <div className="pt-2 border-t border-[#E4E4E7]">
          <button
            type="button"
            onClick={() => setDevDemoOpen((v) => !v)}
            className="w-full flex items-center justify-between text-left py-1 text-[12px] font-mono font-semibold text-[#52525B]"
          >
            <span>Modo DEMO de desarrollo {demoPreview.enabled ? '(ACTIVO)' : ''}</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {devDemoOpen ? 'expand_less' : 'expand_more'}
            </span>
          </button>

          {devDemoOpen && (
            <div className="mt-2 rounded-xl border border-dashed border-[#D4D4D8] bg-[#FAFAFB] p-3 space-y-2.5">
              <p className="font-body text-[11px] text-[#5E5E66]">
                Exclusivo para pruebas internas: permite simular suscripciones superiores o asistentes compartidos sin alterar el perfil normal.
              </p>

              <label className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#121214]">
                <span>Activar vista demo</span>
                <input
                  type="checkbox"
                  checked={demoPreview.enabled}
                  onChange={(e) =>
                    onUpdateDemoPreview({
                      ...demoPreview,
                      enabled: e.target.checked,
                    })
                  }
                  className="accent-[#FF4D5A]"
                />
              </label>

              {demoPreview.enabled && (
                <>
                  <div className="space-y-1">
                    <span className="block font-mono text-[10.5px] text-[#5E5E66]">
                      Simular plan
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'free', label: 'Free' },
                          { id: 'essential', label: 'Essential' },
                          { id: 'business', label: 'Business' },
                          { id: 'growth', label: 'Growth' },
                          { id: 'personal_premium', label: 'P. Premium' },
                        ] as Array<{ id: PlanTier; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onUpdateDemoPreview({
                              ...demoPreview,
                              previewPlan: opt.id,
                            })
                          }
                          className={`py-1.5 rounded-lg text-[11px] font-semibold border ${
                            demoPreview.previewPlan === opt.id
                              ? 'bg-[#121214] text-white border-[#121214]'
                              : 'bg-white text-[#121214] border-[#E4E4E7]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center justify-between gap-2 text-[12px] font-semibold text-[#121214]">
                    <span>Simular asistentes compartidos</span>
                    <input
                      type="checkbox"
                      checked={demoPreview.simulateSharedAssistants}
                      onChange={(e) =>
                        onUpdateDemoPreview({
                          ...demoPreview,
                          simulateSharedAssistants: e.target.checked,
                        })
                      }
                      className="accent-[#FF4D5A]"
                    />
                  </label>
                </>
              )}
            </div>
          )}
        </div>
        )}
      </section>
    </div>
  );
};
