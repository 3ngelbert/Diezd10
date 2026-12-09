import { DiscoveryPreferencesMap, PreferenceLevel } from './preferencesService';

export type ExperienceProfileType =
  | 'solo'
  | 'friends'
  | 'couple'
  | 'family'
  | 'senior'
  | 'pet'
  | 'travel'
  | 'custom';

export interface ExperienceProfile {
  id: string;
  type: ExperienceProfileType;
  name: string;
  description: string;
  isTemporary: boolean;
  isBuiltIn?: boolean;
  overlayCriteria: Partial<Record<string, PreferenceLevel>>;
  createdAt: string;
}

export const EXPERIENCE_PROFILE_TYPE_LABELS: Record<ExperienceProfileType, string> = {
  solo: 'Solo',
  friends: 'Con amigos',
  couple: 'En pareja',
  family: 'Con familia',
  senior: 'Con un adulto mayor',
  pet: 'Con mi mascota',
  travel: 'De viaje',
  custom: 'Personalizado',
};

const PROFILES_STORAGE_KEY = 'd10_experience_profiles_v1';
const ACTIVE_PROFILE_STORAGE_KEY = 'd10_active_profile_id_v1';

export const BUILT_IN_EXPERIENCE_PROFILES: ExperienceProfile[] = [
  {
    id: 'profile-solo',
    type: 'solo',
    name: 'Solo',
    description: 'Exploración personal tranquila según tus prioridades base.',
    isTemporary: false,
    isBuiltIn: true,
    overlayCriteria: {
      quiet_acoustics: 'desirable',
      central_easy_transfer: 'desirable',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'profile-friends',
    type: 'friends',
    name: 'Con amigos',
    description: 'Prioriza gastronomía compartida, música y espacios sociales.',
    isTemporary: false,
    isBuiltIn: true,
    overlayCriteria: {
      local_gastronomy: 'desirable',
      interest_music_events: 'desirable',
      quiet_acoustics: 'indifferent',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'profile-couple',
    type: 'couple',
    name: 'En pareja',
    description: 'Terrazas tranquilas, miradores panorámicos y experiencias culturales.',
    isTemporary: false,
    isBuiltIn: true,
    overlayCriteria: {
      quiet_acoustics: 'desirable',
      interest_scenic_routes: 'desirable',
      local_gastronomy: 'desirable',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'profile-family',
    type: 'family',
    name: 'Con familia',
    description: 'Lugares amplios, aptos para carriolas, sanitarios y ritmo holgado.',
    isTemporary: false,
    isBuiltIn: true,
    overlayCriteria: {
      family_friendly_space: 'indispensable',
      rest_benches: 'desirable',
      accessible_restroom: 'desirable',
      clear_hours_contact: 'desirable',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'profile-senior',
    type: 'senior',
    name: 'Con un adulto mayor',
    description: 'Acceso sin escalones o funicular, pendientes suaves y descansos.',
    isTemporary: false,
    isBuiltIn: true,
    overlayCriteria: {
      step_free_access: 'indispensable',
      senior_comfortable_pace: 'indispensable',
      rest_benches: 'desirable',
      accessible_restroom: 'desirable',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'profile-pet',
    type: 'pet',
    name: 'Con mi mascota',
    description: 'Espacios abiertos, terrazas exteriores y senderos compatibles.',
    isTemporary: false,
    isBuiltIn: true,
    overlayCriteria: {
      pet_friendly_area: 'indispensable',
      interest_scenic_routes: 'desirable',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'profile-travel',
    type: 'travel',
    name: 'De viaje',
    description: 'Horarios confirmados, puntos céntricos y atractivos emblemáticos.',
    isTemporary: false,
    isBuiltIn: true,
    overlayCriteria: {
      central_easy_transfer: 'desirable',
      clear_hours_contact: 'desirable',
      interest_culture_museums: 'desirable',
      interest_scenic_routes: 'desirable',
    },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export function loadExperienceProfiles(): ExperienceProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return BUILT_IN_EXPERIENCE_PROFILES;
    const saved = JSON.parse(raw) as ExperienceProfile[];
    if (!Array.isArray(saved) || saved.length === 0) {
      return BUILT_IN_EXPERIENCE_PROFILES;
    }
    // Asegurar que los perfiles base existan manteniendo ediciones personalizadas del usuario
    const byId = new Map(saved.map((p) => [p.id, p]));
    const merged = BUILT_IN_EXPERIENCE_PROFILES.map((base) => byId.get(base.id) || base);
    const customSaved = saved.filter(
      (p) => !BUILT_IN_EXPERIENCE_PROFILES.some((b) => b.id === p.id) && !p.isTemporary
    );
    return [...merged, ...customSaved];
  } catch {
    return BUILT_IN_EXPERIENCE_PROFILES;
  }
}

export function saveExperienceProfiles(profiles: ExperienceProfile[]): void {
  try {
    // Los perfiles temporales viven solo en memoria de sesión, no en almacenamiento persistente
    const persistent = profiles.filter((p) => !p.isTemporary);
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(persistent));
  } catch {
    // ignore storage errors
  }
}

export function loadActiveProfileId(profiles: ExperienceProfile[]): string {
  try {
    const raw = localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
    if (raw && profiles.some((p) => p.id === raw)) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return BUILT_IN_EXPERIENCE_PROFILES[0].id;
}

export function saveActiveProfileId(profileId: string, isTemporary: boolean): void {
  if (isTemporary) return;
  try {
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, profileId);
  } catch {
    // ignore storage errors
  }
}

/**
 * Combina preferencias personales base con el perfil de experiencia activo.
 * Regla obligatoria: ninguna necesidad personal marcada como 'indispensable'
 * desaparece ni se degrada al cambiar de perfil de experiencia.
 */
export function mergeEffectivePreferences(
  personalPrefs: DiscoveryPreferencesMap,
  activeProfile: ExperienceProfile | undefined
): {
  effectivePrefs: DiscoveryPreferencesMap;
  protectedPersonalIndispensableIds: string[];
} {
  const effectivePrefs: DiscoveryPreferencesMap = { ...personalPrefs };
  const protectedPersonalIndispensableIds: string[] = [];

  for (const [criterionId, level] of Object.entries(personalPrefs)) {
    if (level === 'indispensable') {
      protectedPersonalIndispensableIds.push(criterionId);
    }
  }

  if (activeProfile) {
    for (const [criterionId, overlayLevel] of Object.entries(activeProfile.overlayCriteria)) {
      if (!overlayLevel) continue;
      if (personalPrefs[criterionId] === 'indispensable') {
        effectivePrefs[criterionId] = 'indispensable';
      } else {
        effectivePrefs[criterionId] = overlayLevel;
      }
    }
  }

  return {
    effectivePrefs,
    protectedPersonalIndispensableIds,
  };
}
