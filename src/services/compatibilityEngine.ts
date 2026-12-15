import { DiscoveryPlace } from '../data/diezd10Data';
import { ExperienceProfile, mergeEffectivePreferences } from './experienceProfilesService';
import {
  DISCOVERY_CRITERIA_CATALOG,
  DiscoveryPreferencesMap,
} from './preferencesService';

export type CompatibilityStatus =
  | 'verified'
  | 'declared'
  | 'insufficient'
  | 'incompatible';

export interface DocumentedCompatibilityFeature {
  label: string;
  summary: string;
  state: 'verified' | 'declared' | 'incompatible' | 'pending';
}

export interface PlaceCompatibilityEvaluation {
  score: number;
  status: CompatibilityStatus;
  statusLabel: string;
  statusDescription: string;
  verifiedInfoStatus: 'verified' | 'pending';
  verifiedInfoLabel: string;
  reasons: string[];
  unconfirmedItems: string[];
  gaps: string[];
  documentedFeatures: DocumentedCompatibilityFeature[];
}

type CriterionSignal = 'confirmed_yes' | 'declared_yes' | 'confirmed_no' | 'unknown';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const CRITERION_KEYWORDS: Record<string, string[]> = {
  step_free_access: ['step_free', 'rampa', 'sin escalones', 'acceso sin escalones', 'nivel', 'elevador', 'ascensor'],
  firm_surface: ['firm_surface', 'superficie firme', 'pavimento', 'piso firme', 'liso', 'terreno'],
  rest_benches: ['rest_bench', 'banca', 'descanso', 'asiento', 'silla'],
  braille_or_large_print: ['braille', 'letra grande', 'macrotipo', 'tactil'],
  audio_guide_support: ['audioguia', 'audio', 'guia auditiva', 'voz'],
  high_contrast_signage: ['senal', 'contraste', 'senalizacion', 'rotulo'],
  subtitles_visual_support: ['subtitulo', 'caption', 'apoyo visual'],
  lsm_or_visual_alerts: ['lsm', 'lengua de senas', 'alerta visual'],
  quiet_acoustics: ['acustica', 'silencio', 'tranquilo', 'bajo ruido', 'ruido'],
  low_crowd_pace: ['afluencia', 'baja concurrencia', 'ritmo tranquilo', 'multitud'],
  family_friendly_space: ['familiar', 'familia', 'infancia', 'ninos'],
  senior_comfortable_pace: ['adulto mayor', 'senior', 'recorrido comodo'],
  pet_friendly_area: ['mascota', 'pet', 'perro', 'asistencia'],
  varied_menu_transparency: ['menu', 'alergen', 'dieta', 'vegetariano', 'sin gluten'],
  local_gastronomy: ['gastronomia', 'comida', 'cocina local', 'tradicional'],
  accessible_restroom: ['bano', 'sanitario', 'wc', 'aseo'],
  clear_hours_contact: ['horario', 'contacto', 'telefono', 'whatsapp'],
  interest_culture_museums: ['museo', 'cultura', 'historia', 'patrimonio'],
  interest_scenic_routes: ['mirador', 'panoramica', 'ruta', 'sendero', 'paisaje'],
  interest_music_events: ['musica', 'concierto', 'teatro', 'evento'],
  central_easy_transfer: ['centro', 'traslado', 'transporte', 'estacionamiento'],
  moderate_or_free_budget: ['gratuito', 'economico', 'costo', 'entrada'],
};

function interpretObservationSignal(obs: {
  observed_value: unknown;
  verification_status: string;
  public_summary: string | null;
}): CriterionSignal {
  const verif = normalizeText(String(obs.verification_status || ''));
  const summary = normalizeText(String(obs.public_summary || ''));
  const rawVal = obs.observed_value;
  const valStr = normalizeText(String(rawVal ?? ''));

  const isNegativeValue =
    rawVal === false ||
    valStr === 'false' ||
    valStr === 'no' ||
    valStr === '0' ||
    valStr === 'no disponible' ||
    valStr === 'inaccesible' ||
    valStr === 'ausente' ||
    summary.includes('no cuenta con') ||
    summary.includes('sin acceso') ||
    summary.includes('no disponible') ||
    summary.includes('inaccesible');

  if (isNegativeValue) {
    return 'confirmed_no';
  }

  const isPositiveValue =
    rawVal === true ||
    valStr === 'true' ||
    valStr === 'si' ||
    valStr === '1' ||
    valStr === 'disponible' ||
    valStr === 'accesible' ||
    valStr === 'confirmado' ||
    (typeof rawVal === 'number' && rawVal > 0) ||
    (valStr.length > 0 && valStr !== 'null' && valStr !== 'undefined' && valStr !== 'pendiente');

  if (!isPositiveValue) {
    return 'unknown';
  }

  if (
    verif === 'verified' ||
    verif === 'evidence_reviewed' ||
    verif === 'confirmed'
  ) {
    return 'confirmed_yes';
  }
  return 'declared_yes';
}

function evaluateCriterionFromObservations(
  criterionId: string,
  place: DiscoveryPlace
): CriterionSignal | null {
  const details = place.accessibilityDetails;
  if (!details || details.length === 0) return null;

  const keywords = CRITERION_KEYWORDS[criterionId] || [criterionId.replace(/_/g, ' ')];

  for (const obs of details) {
    const target = normalizeText(
      [obs.code, obs.label, obs.public_summary || ''].join(' ')
    );
    const matches = keywords.some((kw) => target.includes(normalizeText(kw)));
    if (matches) {
      return interpretObservationSignal(obs);
    }
  }
  return null;
}

function evaluateCriterionForPlace(
  criterionId: string,
  place: DiscoveryPlace
): CriterionSignal {
  const observedSignal = evaluateCriterionFromObservations(criterionId, place);
  if (observedSignal && observedSignal !== 'unknown') {
    return observedSignal;
  }

  const haystack = normalizeText(
    [
      place.title,
      place.categoryLabel,
      place.shortDesc,
      place.fullDesc,
      place.characteristics.placeType,
      place.characteristics.accessInfo,
      place.characteristics.terrain,
      place.characteristics.accessibility,
      ...(place.tags || []),
      ...place.filterCategories,
    ].join(' ')
  );

  const isConfirmedPlace = place.characteristics.accessConfirmed;

  switch (criterionId) {
    case 'step_free_access': {
      if (place.id === 'monumento-pipila' || place.id === 'cafe-san-roque' || place.id === 'tour-centro') {
        return 'confirmed_yes';
      }
      if (place.id === 'concierto-teatro') return 'declared_yes';
      if (place.id === 'cerro-bufa') return 'confirmed_no';
      return isConfirmedPlace ? 'confirmed_yes' : 'unknown';
    }
    case 'firm_surface': {
      if (place.id === 'cafe-san-roque' || place.id === 'concierto-teatro') {
        return 'confirmed_yes';
      }
      if (place.id === 'cerro-bufa' || place.id === 'monumento-pipila') {
        return 'declared_yes';
      }
      return 'unknown';
    }
    case 'rest_benches': {
      if (place.id === 'cerro-bufa' || place.id === 'tour-centro' || place.id === 'cafe-san-roque') {
        return 'confirmed_yes';
      }
      return 'unknown';
    }
    case 'braille_or_large_print': {
      if (place.id === 'cafe-san-roque') return 'confirmed_yes';
      return isConfirmedPlace ? 'confirmed_no' : 'unknown';
    }
    case 'audio_guide_support': {
      if (place.id === 'tour-centro' || place.id === 'cafe-san-roque') {
        return 'confirmed_yes';
      }
      return 'unknown';
    }
    case 'high_contrast_signage': {
      if (haystack.includes('señalizada') || haystack.includes('senalizada')) {
        return 'declared_yes';
      }
      return isConfirmedPlace ? 'declared_yes' : 'unknown';
    }
    case 'subtitles_visual_support': {
      if (place.video?.provider === 'youtube') return 'declared_yes';
      if (place.id === 'cafe-san-roque') return 'confirmed_yes';
      return 'unknown';
    }
    case 'lsm_or_visual_alerts': {
      if (place.id === 'tour-centro') return 'declared_yes';
      return 'unknown';
    }
    case 'quiet_acoustics': {
      if (place.id === 'cafe-san-roque' || place.id === 'concierto-teatro' || place.id === 'museo-iconografico-del-quijote') {
        return isConfirmedPlace ? 'confirmed_yes' : 'declared_yes';
      }
      if (place.id === 'cerro-bufa') return 'confirmed_yes';
      return 'declared_yes';
    }
    case 'low_crowd_pace': {
      if (place.id === 'tour-centro' || place.id === 'cafe-san-roque') return 'confirmed_yes';
      if (place.id === 'momias-de-guanajuato') return 'unknown';
      return 'declared_yes';
    }
    case 'family_friendly_space': {
      if (place.id === 'momias-de-guanajuato') return 'confirmed_no';
      if (place.id === 'tour-centro' || place.id === 'cafe-san-roque' || place.id === 'monumento-pipila') {
        return 'confirmed_yes';
      }
      if (place.id === 'museo-iconografico-del-quijote') return 'declared_yes';
      return 'unknown';
    }
    case 'senior_comfortable_pace': {
      if (place.id === 'monumento-pipila' || place.id === 'tour-centro' || place.id === 'cafe-san-roque') {
        return 'confirmed_yes';
      }
      if (place.id === 'cerro-bufa') return 'confirmed_no';
      return 'unknown';
    }
    case 'pet_friendly_area': {
      if (place.id === 'cerro-bufa' || place.id === 'tour-centro' || place.id === 'cafe-san-roque') {
        return 'declared_yes';
      }
      if (
        place.id === 'museo-iconografico-del-quijote' ||
        place.id === 'momias-de-guanajuato' ||
        place.id === 'concierto-teatro'
      ) {
        return 'confirmed_no';
      }
      return 'unknown';
    }
    case 'varied_menu_transparency': {
      if (place.id === 'cafe-san-roque') return 'confirmed_yes';
      if (place.id === 'casa-mercedes' || place.id === 'vamos-con-lalo') return 'unknown';
      return 'unknown';
    }
    case 'local_gastronomy': {
      if (
        place.id === 'casa-mercedes' ||
        place.id === 'vamos-con-lalo' ||
        place.id === 'cafe-san-roque'
      ) {
        return isConfirmedPlace ? 'confirmed_yes' : 'declared_yes';
      }
      return 'unknown';
    }
    case 'accessible_restroom': {
      return 'unknown';
    }
    case 'clear_hours_contact': {
      return place.characteristics.hours ? 'confirmed_yes' : 'unknown';
    }
    case 'interest_culture_museums': {
      if (
        place.id === 'museo-iconografico-del-quijote' ||
        place.id === 'momias-de-guanajuato' ||
        place.id === 'monumento-pipila' ||
        place.id === 'tour-centro'
      ) {
        return isConfirmedPlace ? 'confirmed_yes' : 'declared_yes';
      }
      return 'unknown';
    }
    case 'interest_scenic_routes': {
      if (place.id === 'cerro-bufa' || place.id === 'monumento-pipila') {
        return 'confirmed_yes';
      }
      return 'unknown';
    }
    case 'interest_music_events': {
      if (place.id === 'concierto-teatro' || place.id === 'museo-iconografico-del-quijote') {
        return 'declared_yes';
      }
      return 'unknown';
    }
    case 'central_easy_transfer': {
      if (haystack.includes('centro') || haystack.includes('plaza')) {
        return 'confirmed_yes';
      }
      return 'declared_yes';
    }
    case 'moderate_or_free_budget': {
      if (place.id === 'cerro-bufa' || place.id === 'monumento-pipila') return 'declared_yes';
      return 'unknown';
    }
    default:
      return 'unknown';
  }
}

export function evaluatePlaceCompatibility(
  place: DiscoveryPlace,
  personalPrefs: DiscoveryPreferencesMap,
  activeProfile: ExperienceProfile | undefined
): PlaceCompatibilityEvaluation {
  const { effectivePrefs } = mergeEffectivePreferences(personalPrefs, activeProfile);
  const catalogById = new Map(DISCOVERY_CRITERIA_CATALOG.map((c) => [c.id, c]));

  let score = Math.round(place.score * 0.55 + 25);
  let hasIncompatibleIndispensable = false;
  let missingIndispensableCount = 0;
  let confirmedMatchCount = 0;
  let declaredMatchCount = 0;

  const matchedReasons: string[] = [];
  const gaps: string[] = [];
  const unconfirmed: string[] = [...place.unconfirmedItems];

  for (const [criterionId, level] of Object.entries(effectivePrefs)) {
    if (level === 'indifferent') continue;
    const meta = catalogById.get(criterionId);
    if (!meta) continue;

    const signal = evaluateCriterionForPlace(criterionId, place);

    if (level === 'indispensable') {
      if (signal === 'confirmed_yes') {
        score += 9;
        confirmedMatchCount += 1;
        matchedReasons.push(`Compatible confirmado: ${meta.label}.`);
      } else if (signal === 'declared_yes') {
        score += 5;
        declaredMatchCount += 1;
        matchedReasons.push(`Parcialmente compatible (declarado): ${meta.label}.`);
      } else if (signal === 'confirmed_no') {
        score -= 38;
        hasIncompatibleIndispensable = true;
        gaps.push(`Incompatibilidad documentada: ${meta.label}.`);
      } else {
        score -= 16;
        missingIndispensableCount += 1;
        unconfirmed.push(`Sin información verificada aún para: ${meta.label}.`);
      }
    } else if (level === 'desirable') {
      if (signal === 'confirmed_yes') {
        score += 5;
        confirmedMatchCount += 1;
        matchedReasons.push(`Coincide con característica confirmada: ${meta.label}.`);
      } else if (signal === 'declared_yes') {
        score += 3;
        declaredMatchCount += 1;
      } else if (signal === 'confirmed_no') {
        score -= 5;
        gaps.push(`Limitación documentada para preferencia deseable: ${meta.label}.`);
      }
    }
  }

  const clampedScore = Math.max(12, Math.min(99, Math.round(score)));

  let status: CompatibilityStatus;
  let statusLabel: string;
  let statusDescription: string;

  if (hasIncompatibleIndispensable) {
    status = 'incompatible';
    statusLabel = 'Incompatibilidad documentada';
    statusDescription =
      'Existen características documentadas del lugar que no cumplen con al menos un requisito indispensable de tu perfil.';
  } else if (
    missingIndispensableCount > 0 ||
    (!place.characteristics.accessConfirmed && confirmedMatchCount === 0 && declaredMatchCount === 0)
  ) {
    status = 'insufficient';
    statusLabel = 'Información insuficiente';
    statusDescription =
      'Aún faltan datos verificados para confirmar este criterio. La ausencia de información no implica incompatibilidad.';
  } else if (
    (place.characteristics.accessConfirmed && confirmedMatchCount > 0 && declaredMatchCount === 0) ||
    (place.characteristics.accessConfirmed && confirmedMatchCount >= declaredMatchCount)
  ) {
    status = 'verified';
    statusLabel = 'Compatible';
    statusDescription =
      'Las características documentadas del lugar coinciden con tus preferencias activas.';
  } else {
    status = 'declared';
    statusLabel = 'Parcialmente compatible';
    statusDescription =
      'Coincidencia parcial o declarada; algunas características aún requieren verificación completa en sitio.';
  }

  const verifiedInfoStatus = place.characteristics.accessConfirmed ? 'verified' : 'pending';
  const verifiedInfoLabel = place.characteristics.accessConfirmed
    ? 'Distintivo D10 · Información de acceso confirmada'
    : 'Información del sitio pendiente de verificación';

  const documentedFeatures: DocumentedCompatibilityFeature[] = (place.accessibilityDetails || []).map((obs) => {
    const signal = interpretObservationSignal(obs);
    const state: DocumentedCompatibilityFeature['state'] =
      signal === 'confirmed_no'
        ? 'incompatible'
        : signal === 'confirmed_yes'
          ? 'verified'
          : signal === 'declared_yes'
            ? 'declared'
            : 'pending';
    return {
      label: obs.label,
      summary: obs.public_summary || (obs.observed_value !== undefined && obs.observed_value !== null ? String(obs.observed_value) : 'Dato registrado'),
      state,
    };
  });

  const combinedReasons =
    matchedReasons.length > 0
      ? [...matchedReasons.slice(0, 4), ...place.reasons.slice(0, 2)]
      : place.reasons;

  return {
    score: clampedScore,
    status,
    statusLabel,
    statusDescription,
    verifiedInfoStatus,
    verifiedInfoLabel,
    reasons: Array.from(new Set(combinedReasons)),
    unconfirmedItems: Array.from(new Set(unconfirmed)),
    gaps: Array.from(new Set(gaps)),
    documentedFeatures,
  };
}
