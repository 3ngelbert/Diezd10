import { DISCOVERY_PLACES, DiscoveryPlace, VideoSource } from '../data/diezd10Data';

export interface ReactionsState {
  schemaVersion: number;
  likedPlaceIds: string[];
  likedContentIds: string[];
  savedPlaceIds: string[];
  updatedAt: string;
}

export interface PlacePopularVideoItem {
  contentId: string;
  placeId: string;
  title: string;
  thumbnailUrl: string;
  durationLabel: string;
  publishedAt: string;
  baseHearts: number;
  totalHearts: number;
  userLiked: boolean;
  isDemoMetric: boolean;
  video: VideoSource;
}

const REACTIONS_STORAGE_KEY = 'd10_reactions_v2';
const LEGACY_LIKED_KEY = 'd10_liked_ids';
const LEGACY_SAVED_KEY = 'd10_saved_ids';

const DEFAULT_DEMO_POPULAR_VIDEOS: Array<{
  contentId: string;
  placeId: string;
  title: string;
  durationLabel: string;
  publishedAt: string;
  baseHearts: number;
  youtubeId?: string;
  thumbnailUrl: string;
}> = [
  {
    contentId: 'vid-casa-mercedes-1',
    placeId: 'casa-mercedes',
    title: 'Sabores de Guanajuato en Casa Mercedes',
    durationLabel: '0:42',
    publishedAt: '2026-12-06T14:00:00.000Z',
    baseHearts: 618,
    youtubeId: 'rQE1R1DkdRY',
    thumbnailUrl: 'https://i.ytimg.com/vi/rQE1R1DkdRY/hqdefault.jpg',
  },
  {
    contentId: 'vid-vamos-lalo-1',
    placeId: 'vamos-con-lalo',
    title: 'Brunch y desayunos en El Cerrito',
    durationLabel: '0:38',
    publishedAt: '2026-12-05T11:30:00.000Z',
    baseHearts: 412,
    youtubeId: '3ljvLkql5bM',
    thumbnailUrl: 'https://i.ytimg.com/vi/3ljvLkql5bM/hqdefault.jpg',
  },
  {
    contentId: 'vid-quijote-1',
    placeId: 'museo-iconografico-del-quijote',
    title: 'Recorrido cultural en el Museo Iconográfico',
    durationLabel: '0:49',
    publishedAt: '2026-12-04T16:15:00.000Z',
    baseHearts: 520,
    youtubeId: '751W7UmLnpc',
    thumbnailUrl: 'https://i.ytimg.com/vi/751W7UmLnpc/hqdefault.jpg',
  },
  {
    contentId: 'vid-momias-1',
    placeId: 'momias-de-guanajuato',
    title: 'Historia desde 1860 · Museo de las Momias',
    durationLabel: '0:51',
    publishedAt: '2026-12-03T18:00:00.000Z',
    baseHearts: 690,
    youtubeId: '5JMNmQv_oHA',
    thumbnailUrl: 'https://i.ytimg.com/vi/5JMNmQv_oHA/hqdefault.jpg',
  },
];

function readLegacyArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function loadReactionsState(): ReactionsState {
  try {
    const raw = localStorage.getItem(REACTIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReactionsState>;
      return {
        schemaVersion: 2,
        likedPlaceIds: Array.isArray(parsed.likedPlaceIds) ? parsed.likedPlaceIds : [],
        likedContentIds: Array.isArray(parsed.likedContentIds) ? parsed.likedContentIds : [],
        savedPlaceIds: Array.isArray(parsed.savedPlaceIds) ? parsed.savedPlaceIds : [],
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // ignore
  }

  // Migración limpia de legado sin mezclar placeLikes con contentLikes
  const legacyLiked = readLegacyArray(LEGACY_LIKED_KEY);
  const legacySaved = readLegacyArray(LEGACY_SAVED_KEY);
  const initial: ReactionsState = {
    schemaVersion: 2,
    likedPlaceIds: legacyLiked,
    likedContentIds: [],
    savedPlaceIds: legacySaved,
    updatedAt: new Date().toISOString(),
  };
  saveReactionsState(initial);
  return initial;
}

export function saveReactionsState(state: ReactionsState): void {
  try {
    localStorage.setItem(REACTIONS_STORAGE_KEY, JSON.stringify(state));
    // Mantener espejo de compatibilidad para código legado que lea d10_liked_ids / d10_saved_ids
    localStorage.setItem(LEGACY_LIKED_KEY, JSON.stringify(state.likedPlaceIds));
    localStorage.setItem(LEGACY_SAVED_KEY, JSON.stringify(state.savedPlaceIds));
  } catch {
    // ignore
  }
}

export function togglePlaceLikeState(
  current: ReactionsState,
  placeId: string
): { state: ReactionsState; liked: boolean } {
  const exists = current.likedPlaceIds.includes(placeId);
  const likedPlaceIds = exists
    ? current.likedPlaceIds.filter((id) => id !== placeId)
    : [...current.likedPlaceIds, placeId];
  const state: ReactionsState = {
    ...current,
    likedPlaceIds,
    updatedAt: new Date().toISOString(),
  };
  saveReactionsState(state);
  return { state, liked: !exists };
}

export function toggleContentLikeState(
  current: ReactionsState,
  contentId: string
): { state: ReactionsState; liked: boolean } {
  const exists = current.likedContentIds.includes(contentId);
  const likedContentIds = exists
    ? current.likedContentIds.filter((id) => id !== contentId)
    : [...current.likedContentIds, contentId];
  const state: ReactionsState = {
    ...current,
    likedContentIds,
    updatedAt: new Date().toISOString(),
  };
  saveReactionsState(state);
  return { state, liked: !exists };
}

export function isPlaceLiked(state: ReactionsState, placeId: string): boolean {
  return state.likedPlaceIds.includes(placeId);
}

export function isContentLiked(state: ReactionsState, contentId: string): boolean {
  return state.likedContentIds.includes(contentId);
}

export function getPopularVideosForPlace(
  place: DiscoveryPlace,
  reactions: ReactionsState,
  extraPublishedVideos: PlacePopularVideoItem[] = []
): PlacePopularVideoItem[] {
  const items: PlacePopularVideoItem[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: PlacePopularVideoItem) => {
    const mediaIdentity = item.video.youtubeId
      ? `yt:${item.video.youtubeId}`
      : item.contentId;
    if (seenKeys.has(mediaIdentity)) return;
    seenKeys.add(mediaIdentity);
    const userLiked = reactions.likedContentIds.includes(item.contentId);
    items.push({
      ...item,
      userLiked,
      totalHearts: item.baseHearts + (userLiked ? 1 : 0),
    });
  };

  // 1. Videos reales publicados localmente / estudio para este lugar
  extraPublishedVideos
    .filter((item) => item.placeId === place.id)
    .forEach(pushUnique);

  // 2. Videos de demostración oficiales del catálogo para este lugar (YouTube reales)
  DEFAULT_DEMO_POPULAR_VIDEOS.filter((entry) => entry.placeId === place.id).forEach((entry) => {
    pushUnique({
      contentId: entry.contentId,
      placeId: entry.placeId,
      title: entry.title,
      thumbnailUrl: entry.thumbnailUrl,
      durationLabel: entry.durationLabel,
      publishedAt: entry.publishedAt,
      baseHearts: entry.baseHearts,
      totalHearts: entry.baseHearts,
      userLiked: false,
      isDemoMetric: true,
      video: {
        id: entry.contentId,
        provider: 'youtube',
        youtubeId: entry.youtubeId,
        thumbnailUrl: entry.thumbnailUrl,
        profileId: entry.placeId,
      },
    });
  });

  // 3. Video principal del lugar si no fue agregado arriba y es reproducible
  if (place.video && place.video.provider !== 'none') {
    const primaryContentId = place.video.id || `place-primary-${place.id}`;
    pushUnique({
      contentId: primaryContentId,
      placeId: place.id,
      title: place.title,
      thumbnailUrl: place.video.thumbnailUrl || place.image,
      durationLabel: place.duration || 'Video',
      publishedAt: '2026-12-01T12:00:00.000Z',
      baseHearts: Math.round(place.likes * 0.45),
      totalHearts: Math.round(place.likes * 0.45),
      userLiked: false,
      isDemoMetric: Boolean(place.isDemoMetrics),
      video: place.video,
    });
  }

  // 4. Solo incluir relatedVideos que realmente tengan video reproducible (no simular fotos como video)
  place.relatedVideos.forEach((rel, idx) => {
    if (!rel.video || rel.video.provider === 'none') return;
    pushUnique({
      contentId: rel.id,
      placeId: place.id,
      title: rel.title,
      thumbnailUrl: rel.image,
      durationLabel: rel.duration || 'Video',
      publishedAt: `2026-11-${String(28 - idx).padStart(2, '0')}T12:00:00.000Z`,
      baseHearts: 180 - idx * 35,
      totalHearts: 180 - idx * 35,
      userLiked: false,
      isDemoMetric: true,
      video: rel.video,
    });
  });

  // Orden: corazones Diezd10 desc -> fecha de publicación desc -> contentId asc
  return items.sort((a, b) => {
    if (b.totalHearts !== a.totalHearts) return b.totalHearts - a.totalHearts;
    const dateDiff = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    if (!Number.isNaN(dateDiff) && dateDiff !== 0) return dateDiff;
    return a.contentId.localeCompare(b.contentId);
  });
}

export function getAllCatalogVideosWithPlace(reactions: ReactionsState): Array<{
  place: DiscoveryPlace;
  videos: PlacePopularVideoItem[];
}> {
  return DISCOVERY_PLACES.map((place) => ({
    place,
    videos: getPopularVideosForPlace(place, reactions),
  }));
}
