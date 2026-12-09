import { UserDiscoveryPreferences } from './discoveryNavigationService';

export type AssistantOutputMode = 'text' | 'audio' | 'both';
export type TextSizeScale = 'normal' | 'large' | 'xlarge';
export type ControlSizeScale = 'standard' | 'large';

export interface InterfacePreferences {
  subtitles: boolean;
  audioDescription: boolean;
  readAloud: boolean;
  assistantOutputMode: AssistantOutputMode;
  textSize: TextSizeScale;
  highContrast: boolean;
  controlSize: ControlSizeScale;
  reduceMotion: boolean;
  autoplay: boolean;
  soundEnabled: boolean;
  accessibleNavigation: boolean;
}

export type PreferenceLevel = 'indifferent' | 'desirable' | 'indispensable';

export type DiscoveryCategoryKey =
  | 'physical'
  | 'visual'
  | 'auditory'
  | 'sensory'
  | 'family'
  | 'food'
  | 'services'
  | 'interests'
  | 'budget_travel';

export interface DiscoveryCriterion {
  id: string;
  category: DiscoveryCategoryKey;
  label: string;
  description: string;
}

export interface DiscoveryCategoryMeta {
  key: DiscoveryCategoryKey;
  label: string;
  shortLabel: string;
  description: string;
}

export type DiscoveryPreferencesMap = Record<string, PreferenceLevel>;

export const INTERFACE_PREFS_STORAGE_KEY = 'd10_interface_prefs_v1';
export const DISCOVERY_PREFS_STORAGE_KEY = 'd10_discovery_prefs_v1';
const LEGACY_ACCESSIBILITY_KEY = 'd10_accessibility_prefs';

export const DEFAULT_INTERFACE_PREFERENCES: InterfacePreferences = {
  subtitles: true,
  audioDescription: true,
  readAloud: false,
  assistantOutputMode: 'text',
  textSize: 'normal',
  highContrast: false,
  controlSize: 'standard',
  reduceMotion: false,
  autoplay: true,
  soundEnabled: false,
  accessibleNavigation: false,
};

export const DISCOVERY_CATEGORIES: DiscoveryCategoryMeta[] = [
  {
    key: 'physical',
    label: 'Movilidad y accesibilidad física',
    shortLabel: 'Movilidad',
    description: 'Características físicas de acceso, rampas, pendientes y descansos.',
  },
  {
    key: 'visual',
    label: 'Accesibilidad visual',
    shortLabel: 'Visual',
    description: 'Formatos de lectura accesibles, iluminación y contraste.',
  },
  {
    key: 'auditory',
    label: 'Accesibilidad auditiva',
    shortLabel: 'Auditiva',
    description: 'Apoyos visuales, subtítulos y comunicación escrita o en LSM.',
  },
  {
    key: 'sensory',
    label: 'Ambiente sensorial',
    shortLabel: 'Sensorial',
    description: 'Nivel de ruido, iluminación y densidad de visitantes.',
  },
  {
    key: 'family',
    label: 'Familia y acompañantes',
    shortLabel: 'Acompañantes',
    description: 'Comodidad para grupos familiares, personas mayores o mascotas.',
  },
  {
    key: 'food',
    label: 'Alimentación',
    shortLabel: 'Alimentación',
    description: 'Opciones gastronómicas y transparencia de ingredientes.',
  },
  {
    key: 'services',
    label: 'Servicios e instalaciones',
    shortLabel: 'Servicios',
    description: 'Sanitarios, señalética y facilidades prácticas en sitio.',
  },
  {
    key: 'interests',
    label: 'Intereses personales',
    shortLabel: 'Intereses',
    description: 'Temáticas culturales, gastronómicas o panorámicas.',
  },
  {
    key: 'budget_travel',
    label: 'Presupuesto y desplazamiento',
    shortLabel: 'Presupuesto',
    description: 'Costos estimados y facilidad de traslado en la ciudad.',
  },
];

// Criterios prácticos sin solicitar diagnósticos médicos
export const DISCOVERY_CRITERIA_CATALOG: DiscoveryCriterion[] = [
  // Movilidad y accesibilidad física
  {
    id: 'step_free_access',
    category: 'physical',
    label: 'Acceso sin escalones o con rampa',
    description: 'Entrada a nivel de calle, rampa funcional o funicular.',
  },
  {
    id: 'firm_surface',
    category: 'physical',
    label: 'Superficie firme y transitable',
    description: 'Piso estable sin desniveles pronunciados.',
  },
  {
    id: 'rest_benches',
    category: 'physical',
    label: 'Puntos de descanso disponibles',
    description: 'Bancas, mesas o áreas para pausar durante la visita.',
  },

  // Accesibilidad visual
  {
    id: 'braille_or_large_print',
    category: 'visual',
    label: 'Menú o guía en braille / macrotipo',
    description: 'Material informativo táctil o con tipografía ampliada.',
  },
  {
    id: 'audio_guide_support',
    category: 'visual',
    label: 'Audiodescripción o narración guiada',
    description: 'Contenido descriptivo en audio o guía en recorrido.',
  },
  {
    id: 'high_contrast_signage',
    category: 'visual',
    label: 'Señalética clara e iluminación uniforme',
    description: 'Indicaciones legibles y buena iluminación en accesos.',
  },

  // Accesibilidad auditiva
  {
    id: 'subtitles_visual_support',
    category: 'auditory',
    label: 'Subtítulos e información escrita',
    description: 'Fichas claras, menú escrito o subtítulos disponibles.',
  },
  {
    id: 'lsm_or_visual_alerts',
    category: 'auditory',
    label: 'Atención en LSM o señalización visual',
    description: 'Apoyo en Lengua de Señas Mexicana bajo solicitud o aviso visual.',
  },

  // Ambiente sensorial
  {
    id: 'quiet_acoustics',
    category: 'sensory',
    label: 'Ambiente acústico tranquilo',
    description: 'Espacios sin música estridente ni saturación sonora.',
  },
  {
    id: 'low_crowd_pace',
    category: 'sensory',
    label: 'Flujo moderado sin aglomeraciones',
    description: 'Espacios holgados o recorridos en grupos reducidos.',
  },

  // Familia y acompañantes
  {
    id: 'family_friendly_space',
    category: 'family',
    label: 'Apto para familia y carriolas',
    description: 'Circulación cómoda para infancias y acompañantes.',
  },
  {
    id: 'senior_comfortable_pace',
    category: 'family',
    label: 'Ritmo cómodo para personas mayores',
    description: 'Pendientes suaves, sombra o acceso mecanizado.',
  },
  {
    id: 'pet_friendly_area',
    category: 'family',
    label: 'Áreas exteriores aptas para mascotas',
    description: 'Terrazas abiertas o senderos donde se permiten animales de compañía.',
  },

  // Alimentación
  {
    id: 'varied_menu_transparency',
    category: 'food',
    label: 'Información clara de platillos e ingredientes',
    description: 'Carta detallada y atención a solicitudes alimentarias.',
  },
  {
    id: 'local_gastronomy',
    category: 'food',
    label: 'Cocina local y cafetería de especialidad',
    description: 'Restaurantes, desayunos o terrazas gastronómicas.',
  },

  // Servicios e instalaciones
  {
    id: 'accessible_restroom',
    category: 'services',
    label: 'Sanitario amplio en planta baja',
    description: 'Información confirmada sobre sanitarios accesibles.',
  },
  {
    id: 'clear_hours_contact',
    category: 'services',
    label: 'Horarios confirmados antes de acudir',
    description: 'Disponibilidad horaria verificada públicamente.',
  },

  // Intereses personales
  {
    id: 'interest_culture_museums',
    category: 'interests',
    label: 'Museos, arte y patrimonio histórico',
    description: 'Recintos culturales, historia y exposiciones.',
  },
  {
    id: 'interest_scenic_routes',
    category: 'interests',
    label: 'Miradores y rutas panorámicas',
    description: 'Vistas abiertas y recorridos al aire libre.',
  },
  {
    id: 'interest_music_events',
    category: 'interests',
    label: 'Música, teatro y cartelera cultural',
    description: 'Conciertos acústicos y programación artística.',
  },

  // Presupuesto y desplazamiento
  {
    id: 'central_easy_transfer',
    category: 'budget_travel',
    label: 'Ubicación céntrica o traslado corto',
    description: 'Cercanía a puntos principales de Guanajuato.',
  },
  {
    id: 'moderate_or_free_budget',
    category: 'budget_travel',
    label: 'Opciones gratuitas o de presupuesto moderado',
    description: 'Experiencias públicas o accesibles sin tarifas altas.',
  },
];

export const DEFAULT_DISCOVERY_PREFERENCES: DiscoveryPreferencesMap = {
  step_free_access: 'desirable',
  firm_surface: 'indifferent',
  rest_benches: 'desirable',
  braille_or_large_print: 'indifferent',
  audio_guide_support: 'desirable',
  high_contrast_signage: 'indifferent',
  subtitles_visual_support: 'desirable',
  lsm_or_visual_alerts: 'indifferent',
  quiet_acoustics: 'desirable',
  low_crowd_pace: 'indifferent',
  family_friendly_space: 'indifferent',
  senior_comfortable_pace: 'indifferent',
  pet_friendly_area: 'indifferent',
  varied_menu_transparency: 'indifferent',
  local_gastronomy: 'desirable',
  accessible_restroom: 'indifferent',
  clear_hours_contact: 'desirable',
  interest_culture_museums: 'desirable',
  interest_scenic_routes: 'desirable',
  interest_music_events: 'desirable',
  central_easy_transfer: 'desirable',
  moderate_or_free_budget: 'indifferent',
};

export function loadInterfacePreferences(): InterfacePreferences {
  try {
    const raw = localStorage.getItem(INTERFACE_PREFS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_INTERFACE_PREFERENCES, ...JSON.parse(raw) };
    }
    // Migración suave desde la llave previa v0.2.1
    const legacyRaw = localStorage.getItem(LEGACY_ACCESSIBILITY_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as {
        showNavigationControls?: boolean;
        largeText?: boolean;
      };
      return {
        ...DEFAULT_INTERFACE_PREFERENCES,
        accessibleNavigation: Boolean(legacy.showNavigationControls),
        textSize: legacy.largeText ? 'large' : 'normal',
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_INTERFACE_PREFERENCES;
}

export function saveInterfacePreferences(prefs: InterfacePreferences): void {
  try {
    localStorage.setItem(INTERFACE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    // Mantener sincronizada la llave previa para compatibilidad incremental
    localStorage.setItem(
      LEGACY_ACCESSIBILITY_KEY,
      JSON.stringify({
        showNavigationControls: prefs.accessibleNavigation,
        largeText: prefs.textSize !== 'normal',
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function applyInterfacePreferencesToDom(prefs: InterfacePreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.d10Text = prefs.textSize;
  root.dataset.d10Contrast = prefs.highContrast ? 'high' : 'normal';
  root.dataset.d10Controls = prefs.controlSize;
  root.dataset.d10Motion = prefs.reduceMotion ? 'reduce' : 'normal';
}

export function loadDiscoveryPreferences(): DiscoveryPreferencesMap {
  try {
    const raw = localStorage.getItem(DISCOVERY_PREFS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_DISCOVERY_PREFERENCES, ...JSON.parse(raw) };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_DISCOVERY_PREFERENCES;
}

export function saveDiscoveryPreferences(prefs: DiscoveryPreferencesMap): void {
  try {
    localStorage.setItem(DISCOVERY_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function toNavigationDiscoveryPreferences(
  prefs: DiscoveryPreferencesMap
): UserDiscoveryPreferences {
  return {
    accessibleRoutes: prefs.step_free_access !== 'indifferent',
    quietSpaces: prefs.quiet_acoustics !== 'indifferent',
    audioDescription: prefs.audio_guide_support !== 'indifferent',
    brailleMenus: prefs.braille_or_large_print !== 'indifferent',
    outdoorMiradores: prefs.interest_scenic_routes !== 'indifferent',
    culturalEvents:
      prefs.interest_culture_museums !== 'indifferent' ||
      prefs.interest_music_events !== 'indifferent',
  };
}
