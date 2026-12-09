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
}

type CriterionSignal = 'confirmed_yes' | 'declared_yes' | 'confirmed_no' | 'unknown';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function evaluateCriterionForPlace(
  criterionId: string,
  place: DiscoveryPlace
): CriterionSignal {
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
      return 'confirmed_no';
    }
    case 'local_gastronomy': {
      if (
        place.id === 'casa-mercedes' ||
        place.id === 'vamos-con-lalo' ||
        place.id === 'cafe-san-roque'
      ) {
        return isConfirmedPlace ? 'confirmed_yes' : 'declared_yes';
      }
      return 'confirmed_no';
    }
    case 'accessible_restroom': {
      if (
        place.id === 'cafe-san-roque' ||
        place.id === 'monumento-pipila' ||
        place.id === 'cerro-bufa'
      ) {
        return 'unknown';
      }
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
      return 'confirmed_no';
    }
    case 'interest_scenic_routes': {
      if (place.id === 'cerro-bufa' || place.id === 'monumento-pipila') {
        return 'confirmed_yes';
      }
      return 'confirmed_no';
    }
    case 'interest_music_events': {
      if (place.id === 'concierto-teatro' || place.id === 'museo-iconografico-del-quijote') {
        return 'declared_yes';
      }
      return 'confirmed_no';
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
        matchedReasons.push(`Indispensable confirmado: ${meta.label}.`);
      } else if (signal === 'declared_yes') {
        score += 5;
        declaredMatchCount += 1;
        matchedReasons.push(`Indispensable declarado (sin verificación en sitio): ${meta.label}.`);
      } else if (signal === 'confirmed_no') {
        score -= 38;
        hasIncompatibleIndispensable = true;
        gaps.push(`No cumple criterio indispensable: ${meta.label}.`);
      } else {
        score -= 16;
        missingIndispensableCount += 1;
        gaps.push(`Sin dato verificado para criterio indispensable: ${meta.label}.`);
      }
    } else if (level === 'desirable') {
      if (signal === 'confirmed_yes') {
        score += 5;
        confirmedMatchCount += 1;
        matchedReasons.push(`Coincide con dato confirmado: ${meta.label}.`);
      } else if (signal === 'declared_yes') {
        score += 3;
        declaredMatchCount += 1;
      } else if (signal === 'confirmed_no') {
        score -= 5;
      }
    }
  }

  const clampedScore = Math.max(12, Math.min(99, Math.round(score)));

  let status: CompatibilityStatus;
  let statusLabel: string;
  let statusDescription: string;

  if (hasIncompatibleIndispensable) {
    status = 'incompatible';
    statusLabel = 'Falta de compatibilidad';
    statusDescription =
      'Este lugar presenta incompatibilidad con al menos una necesidad indispensable activa en tu perfil.';
  } else if (missingIndispensableCount > 0 || (!place.characteristics.accessConfirmed && confirmedMatchCount === 0 && declaredMatchCount === 0)) {
    status = 'insufficient';
    statusLabel = 'Información insuficiente';
    statusDescription =
      'Faltan datos verificados para evaluar criterios indispensables del perfil actual.';
  } else if (place.characteristics.accessConfirmed && confirmedMatchCount > 0 && declaredMatchCount === 0) {
    status = 'verified';
    statusLabel = 'Compatibilidad verificada';
    statusDescription =
      'Los criterios clave de tu perfil coinciden con información confirmada del establecimiento o ruta.';
  } else if (place.characteristics.accessConfirmed && confirmedMatchCount >= declaredMatchCount) {
    status = 'verified';
    statusLabel = 'Compatibilidad verificada';
    statusDescription =
      'Coincidencia respaldada principalmente por atributos físicos o servicios confirmados.';
  } else {
    status = 'declared';
    statusLabel = 'Compatibilidad declarada';
    statusDescription =
      'Coincidencia estimada con base en descripción declarada; algunos detalles de accesibilidad siguen pendientes.';
  }

  const verifiedInfoStatus = place.characteristics.accessConfirmed ? 'verified' : 'pending';
  const verifiedInfoLabel = place.characteristics.accessConfirmed
    ? 'Distintivo D10 · Información de acceso confirmada'
    : 'Información del sitio pendiente de verificación';

  const combinedReasons =
    matchedReasons.length > 0
      ? [...matchedReasons.slice(0, 3), ...place.reasons.slice(0, 2)]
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
    gaps,
  };
}
