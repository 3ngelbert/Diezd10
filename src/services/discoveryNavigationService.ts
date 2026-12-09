import { DISCOVERY_PLACES, DiscoveryPlace } from '../data/diezd10Data';

export type DiscoveryMode = 'general' | 'same-category' | 'contextual';

export interface UserDiscoveryPreferences {
  accessibleRoutes: boolean;
  quietSpaces: boolean;
  audioDescription: boolean;
  brailleMenus: boolean;
  outdoorMiradores: boolean;
  culturalEvents: boolean;
}

export interface DiscoveryNavigationState {
  originPlaceId: string;
  activePlaceId: string;
  mode: DiscoveryMode;
  activeCollectionIds: string[];
  history: string[];
  historyCursor: number;
  visitedIds: string[];
  city: string;
  collectionLabel?: string;
}

export interface NavigationTransitionResult {
  state: DiscoveryNavigationState;
  changed: boolean;
  notice?: string;
}

type ThematicFamily = 'gastronomy' | 'culture-museum' | 'general';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeCity(city: string): string {
  const norm = normalizeText(city);
  if (norm.includes('guanajuato')) return 'guanajuato';
  return norm.split(',')[0].trim();
}

export function isPlayableVideoPlace(place: DiscoveryPlace): boolean {
  if (place.video?.provider === 'youtube' && Boolean(place.video.youtubeId)) {
    return true;
  }
  if (
    place.video?.provider === 'html5' &&
    Boolean(place.video.playbackUrl || place.video.videoUrl)
  ) {
    return true;
  }
  return false;
}

export function getGeneralFeed(places: DiscoveryPlace[] = DISCOVERY_PLACES): DiscoveryPlace[] {
  return places.filter(isPlayableVideoPlace);
}

export function getThematicFamily(place: DiscoveryPlace): {
  family: ThematicFamily;
  label: string;
} {
  const haystack = normalizeText(
    [
      place.categoryLabel,
      place.characteristics.placeType,
      ...(place.tags || []),
      ...place.filterCategories,
    ].join(' ')
  );

  if (
    haystack.includes('restaurante') ||
    haystack.includes('gastronomia') ||
    haystack.includes('brunch') ||
    haystack.includes('desayuno') ||
    haystack.includes('cafeteria') ||
    haystack.includes('comida')
  ) {
    return { family: 'gastronomy', label: 'Más gastronomía' };
  }

  if (
    haystack.includes('museo') ||
    haystack.includes('cultura') ||
    haystack.includes('arte') ||
    haystack.includes('literatura') ||
    haystack.includes('historia') ||
    haystack.includes('patrimonio') ||
    haystack.includes('monumento')
  ) {
    return { family: 'culture-museum', label: 'Más museos y cultura' };
  }

  return { family: 'general', label: 'Más de esta categoría' };
}

export function calculateContextualAffinity(
  candidate: DiscoveryPlace,
  originPlace: DiscoveryPlace,
  prefs: UserDiscoveryPreferences
): number {
  let affinity = candidate.score * 0.4;

  // Coincidencia de ciudad disponible sin inventar distancias numéricas
  if (normalizeCity(candidate.city) === normalizeCity(originPlace.city)) {
    affinity += 25;
  }

  const haystack = normalizeText(
    [
      candidate.title,
      candidate.categoryLabel,
      candidate.fullDesc,
      candidate.characteristics.placeType,
      candidate.characteristics.accessibility,
      ...(candidate.tags || []),
      ...candidate.filterCategories,
    ].join(' ')
  );

  if (
    prefs.culturalEvents &&
    (haystack.includes('museo') ||
      haystack.includes('cultura') ||
      haystack.includes('arte') ||
      haystack.includes('historia') ||
      haystack.includes('literatura') ||
      haystack.includes('musica') ||
      haystack.includes('patrimonio'))
  ) {
    affinity += 22;
  }

  if (
    prefs.quietSpaces &&
    (haystack.includes('museo') || haystack.includes('cafe') || haystack.includes('cultura'))
  ) {
    affinity += 10;
  }

  if (
    prefs.accessibleRoutes &&
    candidate.characteristics.accessConfirmed
  ) {
    affinity += 12;
  }

  if (
    prefs.audioDescription &&
    haystack.includes('audiodescripcion')
  ) {
    affinity += 10;
  }

  if (
    prefs.brailleMenus &&
    haystack.includes('braille')
  ) {
    affinity += 10;
  }

  if (
    prefs.outdoorMiradores &&
    (haystack.includes('mirador') || haystack.includes('turismo'))
  ) {
    affinity += 8;
  }

  // Diversidad temática respecto al lugar de origen cuando se explora zona e intereses
  if (getThematicFamily(candidate).family !== getThematicFamily(originPlace).family) {
    affinity += 8;
  }

  return affinity;
}

export function getSameCategoryRecommendations(
  currentPlace: DiscoveryPlace,
  places: DiscoveryPlace[],
  visitedIds: string[]
): { items: DiscoveryPlace[]; label: string } {
  const pool = getGeneralFeed(places);
  const currentFamily = getThematicFamily(currentPlace);
  const visitedSet = new Set(visitedIds);

  const candidates = pool
    .filter((item) => item.id !== currentPlace.id)
    .map((item) => {
      const itemFamily = getThematicFamily(item);
      const sameFamily = itemFamily.family === currentFamily.family;
      const sharedTags = (item.tags || []).filter((t) =>
        (currentPlace.tags || []).some((ct) => normalizeText(ct) === normalizeText(t))
      ).length;
      const sharedCat = item.filterCategories.filter((c) =>
        currentPlace.filterCategories.includes(c)
      ).length;
      return {
        item,
        sameFamily,
        score: (sameFamily ? 100 : 0) + sharedTags * 15 + sharedCat * 10,
        visited: visitedSet.has(item.id),
      };
    })
    .filter((entry) => entry.sameFamily || entry.score > 0);

  // Deduplicar y priorizar no visitados
  const seen = new Set<string>();
  const sorted = candidates
    .sort((a, b) => {
      if (a.visited !== b.visited) return a.visited ? 1 : -1;
      return b.score - a.score;
    })
    .map((entry) => entry.item)
    .filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });

  return {
    items: sorted,
    label: currentFamily.label,
  };
}

export function getContextualRecommendations(
  originPlace: DiscoveryPlace,
  places: DiscoveryPlace[],
  prefs: UserDiscoveryPreferences,
  visitedIds: string[]
): { items: DiscoveryPlace[]; label: string } {
  const pool = getGeneralFeed(places);
  const visitedSet = new Set(visitedIds);
  const originCity = normalizeCity(originPlace.city);

  const seen = new Set<string>();
  const scored = pool
    .filter((item) => item.id !== originPlace.id)
    .filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .map((item) => ({
      item,
      affinity: calculateContextualAffinity(item, originPlace, prefs),
      sameCity: normalizeCity(item.city) === originCity,
      visited: visitedSet.has(item.id),
    }))
    .sort((a, b) => {
      if (a.visited !== b.visited) return a.visited ? 1 : -1;
      return b.affinity - a.affinity;
    });

  const cityName = originPlace.city.split(',')[0].trim() || 'Guanajuato';
  const label = scored[0]?.sameCity
    ? `Más por ${cityName}`
    : 'Descubre según tus intereses';

  return {
    items: scored.map((entry) => entry.item),
    label,
  };
}

export function createInitialNavigationState(
  places: DiscoveryPlace[] = DISCOVERY_PLACES
): DiscoveryNavigationState {
  const feed = getGeneralFeed(places);
  const first = feed[0];
  const firstId = first?.id || '';

  return {
    originPlaceId: firstId,
    activePlaceId: firstId,
    mode: 'general',
    activeCollectionIds: feed.map((p) => p.id),
    history: firstId ? [firstId] : [],
    historyCursor: firstId ? 0 : -1,
    visitedIds: firstId ? [firstId] : [],
    city: first?.city || 'Guanajuato, México',
    collectionLabel: 'Feed general',
  };
}

export function getNavigationHistory(state: DiscoveryNavigationState): string[] {
  return [...state.history];
}

export function getNextContent(
  state: DiscoveryNavigationState,
  places: DiscoveryPlace[] = DISCOVERY_PLACES
): NavigationTransitionResult {
  const feed = getGeneralFeed(places);
  const validIds = new Set(feed.map((p) => p.id));

  // Si venimos de retroceder en el historial, avanzar hacia el siguiente ya registrado
  if (state.historyCursor >= 0 && state.historyCursor < state.history.length - 1) {
    const nextCursor = state.historyCursor + 1;
    const targetId = state.history[nextCursor];
    if (validIds.has(targetId)) {
      return {
        changed: true,
        state: {
          ...state,
          activePlaceId: targetId,
          historyCursor: nextCursor,
          visitedIds: state.visitedIds.includes(targetId)
            ? state.visitedIds
            : [...state.visitedIds, targetId],
        },
      };
    }
  }

  const collection = state.activeCollectionIds.filter((id) => validIds.has(id));
  if (collection.length === 0) {
    return {
      state,
      changed: false,
      notice: 'No hay más contenidos disponibles en este momento.',
    };
  }

  const currentIdx = collection.indexOf(state.activePlaceId);
  const nextCandidate =
    collection.find((id, idx) => idx > currentIdx && id !== state.activePlaceId) ||
    (state.mode === 'general' && collection.length > 1
      ? collection[(currentIdx + 1) % collection.length]
      : undefined);

  if (!nextCandidate || nextCandidate === state.activePlaceId) {
    return {
      state,
      changed: false,
      notice: 'No existen más recomendaciones en esta vista.',
    };
  }

  const nextHistory = [...state.history.slice(0, state.historyCursor + 1), nextCandidate];
  return {
    changed: true,
    state: {
      ...state,
      activePlaceId: nextCandidate,
      history: nextHistory,
      historyCursor: nextHistory.length - 1,
      visitedIds: state.visitedIds.includes(nextCandidate)
        ? state.visitedIds
        : [...state.visitedIds, nextCandidate],
    },
  };
}

export function getPreviousContent(
  state: DiscoveryNavigationState
): NavigationTransitionResult {
  if (state.historyCursor <= 0 || state.history.length <= 1) {
    return {
      state,
      changed: false,
      notice: 'Estás en la primera publicación de tu recorrido.',
    };
  }

  const prevCursor = state.historyCursor - 1;
  const prevId = state.history[prevCursor];
  if (!prevId || prevId === state.activePlaceId) {
    return {
      state,
      changed: false,
    };
  }

  return {
    changed: true,
    state: {
      ...state,
      activePlaceId: prevId,
      historyCursor: prevCursor,
    },
  };
}

export function exploreSameCategory(
  state: DiscoveryNavigationState,
  places: DiscoveryPlace[] = DISCOVERY_PLACES
): NavigationTransitionResult {
  const feed = getGeneralFeed(places);
  const currentPlace = feed.find((p) => p.id === state.activePlaceId) || feed[0];
  if (!currentPlace) return { state, changed: false };

  const { items, label } = getSameCategoryRecommendations(
    currentPlace,
    places,
    state.visitedIds
  );

  // Evitar ciclos infinitos entre dos lugares cuando ya se visitaron todos los de esa familia
  const prevId =
    state.historyCursor > 0 ? state.history[state.historyCursor - 1] : undefined;
  const nextItem =
    items.find((item) => !state.visitedIds.includes(item.id)) ||
    items.find((item) => item.id !== prevId) ||
    items[0];

  if (!nextItem) {
    return {
      state,
      changed: false,
      notice: 'No existen más recomendaciones de esta categoría.',
    };
  }

  const collectionIds = [currentPlace.id, ...items.map((p) => p.id)];
  const nextHistory = [...state.history.slice(0, state.historyCursor + 1), nextItem.id];

  return {
    changed: true,
    notice: label,
    state: {
      ...state,
      originPlaceId:
        state.mode === 'general' ? currentPlace.id : state.originPlaceId,
      activePlaceId: nextItem.id,
      mode: 'same-category',
      activeCollectionIds: collectionIds,
      history: nextHistory,
      historyCursor: nextHistory.length - 1,
      visitedIds: state.visitedIds.includes(nextItem.id)
        ? state.visitedIds
        : [...state.visitedIds, nextItem.id],
      collectionLabel: label,
    },
  };
}

export function exploreContextualZone(
  state: DiscoveryNavigationState,
  prefs: UserDiscoveryPreferences,
  places: DiscoveryPlace[] = DISCOVERY_PLACES
): NavigationTransitionResult {
  const feed = getGeneralFeed(places);
  const originPlace =
    feed.find((p) => p.id === state.activePlaceId) ||
    feed.find((p) => p.id === state.originPlaceId) ||
    feed[0];
  if (!originPlace) return { state, changed: false };

  const { items, label } = getContextualRecommendations(
    originPlace,
    places,
    prefs,
    state.visitedIds
  );

  const prevId =
    state.historyCursor > 0 ? state.history[state.historyCursor - 1] : undefined;
  const nextItem =
    items.find((item) => !state.visitedIds.includes(item.id)) ||
    items.find((item) => item.id !== prevId) ||
    items[0];

  if (!nextItem) {
    return {
      state,
      changed: false,
      notice: 'No hay más recomendaciones para tu zona e intereses.',
    };
  }

  const collectionIds = [originPlace.id, ...items.map((p) => p.id)];
  const nextHistory = [...state.history.slice(0, state.historyCursor + 1), nextItem.id];

  return {
    changed: true,
    notice: label,
    state: {
      ...state,
      originPlaceId:
        state.mode === 'general' ? originPlace.id : state.originPlaceId,
      activePlaceId: nextItem.id,
      mode: 'contextual',
      activeCollectionIds: collectionIds,
      history: nextHistory,
      historyCursor: nextHistory.length - 1,
      visitedIds: state.visitedIds.includes(nextItem.id)
        ? state.visitedIds
        : [...state.visitedIds, nextItem.id],
      city: nextItem.city,
      collectionLabel: label,
    },
  };
}

export function resetToGeneralFeed(
  state: DiscoveryNavigationState,
  places: DiscoveryPlace[] = DISCOVERY_PLACES
): NavigationTransitionResult {
  const feed = getGeneralFeed(places);
  const collectionIds = feed.map((p) => p.id);
  const activeId = collectionIds.includes(state.activePlaceId)
    ? state.activePlaceId
    : collectionIds[0] || '';

  return {
    changed: true,
    notice: 'Feed general',
    state: {
      ...state,
      originPlaceId: activeId,
      activePlaceId: activeId,
      mode: 'general',
      activeCollectionIds: collectionIds,
      collectionLabel: 'Feed general',
    },
  };
}
