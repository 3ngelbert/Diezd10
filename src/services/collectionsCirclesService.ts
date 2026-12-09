import { DISCOVERY_PLACES, DiscoveryPlace, D10_IMAGES } from '../data/diezd10Data';
import { storeLocalMediaBlob } from './videosStudioService';

export interface PersonalCollection {
  id: string;
  name: string;
  description: string;
  isPrivate: boolean;
  placeIds: string[];
  privateNotesByPlaceId: Record<string, string>;
  updatedAt: string;
}

export type CircleMemberRole = 'owner' | 'moderator' | 'member';

export interface CircleMember {
  id: string;
  username: string;
  displayName: string;
  role: CircleMemberRole;
  avatarUrl?: string;
}

export interface CircleContextComment {
  id: string;
  circleId: string;
  placeId: string;
  authorUsername: string;
  authorDisplayName?: string;
  text: string;
  parentId?: string;
  mentionedUserIds?: string[];
  reportedByUserIds?: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface DiscoveryCircle {
  id: string;
  name: string;
  visibility: 'private' | 'public';
  status: 'active' | 'archived';
  coverImageUrl?: string;
  description: string;
  members: CircleMember[];
  sharedPlaceIds: string[];
  comments: CircleContextComment[];
  updatedAt: string;
}

export interface SavedPlaceTimestampEntry {
  placeId: string;
  savedAt: string | null; // null para entradas heredadas sin fecha histórica
}

export interface EvidenceRecord {
  id: string;
  placeId: string;
  placeTitle: string;
  category:
    | 'Acceso físico'
    | 'Sanitario'
    | 'Menú / formato accesible'
    | 'Señalización'
    | 'Horario / confirmación'
    | 'Otro';
  note: string;
  fileName?: string;
  fileMimeType?: string;
  fileSizeBytes?: number;
  mediaBlobKey?: string;
  status: 'Pendiente de revisión' | 'Guardada localmente';
  createdAt: string;
}

const COLLECTIONS_KEY = 'd10_personal_collections_v1';
const CIRCLES_KEY = 'd10_discovery_circles_v1';
const SAVED_META_KEY = 'd10_saved_places_meta_v2';
const EVIDENCES_KEY = 'd10_accessibility_evidences_v2';

const DEFAULT_COLLECTIONS: PersonalCollection[] = [
  {
    id: 'col-accesibles-gto',
    name: 'Salidas tranquilas en Guanajuato',
    description: 'Lugares para recorrer sin prisa y consultar detalles de acceso.',
    isPrivate: true,
    placeIds: ['monumento-pipila', 'cafe-san-roque'],
    privateNotesByPlaceId: {
      'cafe-san-roque': 'Confirmar disponibilidad de mesa en terraza exterior por la mañana.',
    },
    updatedAt: '2026-12-08T12:00:00.000Z',
  },
];

const DEFAULT_CIRCLES: DiscoveryCircle[] = [
  {
    id: 'cir-fin-semana',
    name: 'Fin de semana en familia',
    visibility: 'private',
    status: 'active',
    coverImageUrl: D10_IMAGES.pipilaMirador,
    description: 'Círculo de demostración para acordar lugares entre acompañantes.',
    members: [
      { id: 'm-1', username: 'tu.usuario', displayName: 'Tú', role: 'owner' },
      { id: 'm-2', username: 'elena.gto', displayName: 'Elena Martínez', role: 'member' },
      { id: 'usr-carlos-bajio', username: 'carlos.bajio', displayName: 'Carlos Navarro', role: 'member' },
      { id: 'usr-lucia-ruta', username: 'lucia.rutas', displayName: 'Lucía Hernández', role: 'moderator' },
      { id: 'usr-mateo-gto', username: 'mateo.cultura', displayName: 'Mateo Jiménez', role: 'member' },
    ],
    sharedPlaceIds: ['monumento-pipila', 'museo-iconografico-del-quijote'],
    comments: [
      {
        id: 'cc-1',
        circleId: 'cir-fin-semana',
        placeId: 'monumento-pipila',
        authorUsername: 'elena.gto',
        authorDisplayName: 'Elena Martínez',
        text: 'Subir en funicular nos funcionó muy bien la última visita.',
        createdAt: '2026-12-07T18:00:00.000Z',
      },
    ],
    updatedAt: '2026-12-08T12:00:00.000Z',
  },
];

export function loadCollections(): PersonalCollection[] {
  try {
    const raw = localStorage.getItem(COLLECTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((col) => ({
          ...col,
          isPrivate: col.isPrivate ?? true,
          privateNotesByPlaceId: col.privateNotesByPlaceId || {},
        }));
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_COLLECTIONS;
}

export function saveCollections(list: PersonalCollection[]): void {
  try {
    localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function reorderCollectionPlaces(
  collection: PersonalCollection,
  placeId: string,
  direction: 'up' | 'down'
): PersonalCollection {
  const index = collection.placeIds.indexOf(placeId);
  if (index === -1) return collection;
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= collection.placeIds.length) return collection;
  const nextIds = [...collection.placeIds];
  [nextIds[index], nextIds[targetIndex]] = [nextIds[targetIndex], nextIds[index]];
  return {
    ...collection,
    placeIds: nextIds,
    updatedAt: new Date().toISOString(),
  };
}

export function buildCollectionPlacePublicSharePayload(
  place: DiscoveryPlace
): { title: string; text: string; url: string } {
  const baseUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://diezd10.vercel.app';
  const url = `${baseUrl}/#/?tab=perfil&place=${encodeURIComponent(place.id)}`;
  // Importante: nunca incluir notas privadas de colección al compartir un lugar
  const text = `Te comparto "${place.title}" (${place.city}) en Diezd10: ${place.shortDesc}`;
  return { title: place.title, text, url };
}

export function loadCircles(): DiscoveryCircle[] {
  try {
    const raw = localStorage.getItem(CIRCLES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((c) => ({
          ...c,
          status: c.status || 'active',
          coverImageUrl: c.coverImageUrl || D10_IMAGES.pipilaMirador,
          comments: Array.isArray(c.comments) ? c.comments : [],
          members: Array.isArray(c.members) ? c.members : [],
          sharedPlaceIds: Array.isArray(c.sharedPlaceIds) ? c.sharedPlaceIds : [],
        }));
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_CIRCLES;
}

export function saveCircles(list: DiscoveryCircle[]): void {
  try {
    localStorage.setItem(CIRCLES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function getUserRoleInCircle(
  circle: DiscoveryCircle,
  username: string
): CircleMemberRole | null {
  const clean = username.trim().replace(/^@+/, '').toLowerCase();
  const member = circle.members.find(
    (m) =>
      m.username.toLowerCase() === clean ||
      (m.id === 'm-1' && (!clean || clean === 'tu.usuario'))
  );
  return member?.role || null;
}

export function canManageCircle(circle: DiscoveryCircle, username: string): boolean {
  const role = getUserRoleInCircle(circle, username);
  return role === 'owner' || role === 'moderator';
}

export function canShareInCircle(circle: DiscoveryCircle, username: string): boolean {
  if (circle.status === 'archived') return false;
  const role = getUserRoleInCircle(circle, username);
  return role !== null;
}

export function buildManualCircleInvite(circle: DiscoveryCircle): {
  inviteUrl: string;
  whatsappUrl: string;
  message: string;
} {
  const baseUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://diezd10.vercel.app';
  const inviteUrl = `${baseUrl}/#/?circle=${encodeURIComponent(circle.id)}`;
  const message = `Te invito a mi círculo "${circle.name}" en Diezd10 (${
    circle.visibility === 'private' ? 'Privado' : 'Público'
  }) para compartir lugares y notas del recorrido: ${inviteUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
  return { inviteUrl, whatsappUrl, message };
}

export function loadSavedPlaceMeta(): Record<string, string | null> {
  try {
    const raw = localStorage.getItem(SAVED_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, string | null>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function recordSavedPlaceTimestamp(placeId: string, savedAt?: string): void {
  const current = loadSavedPlaceMeta();
  current[placeId] = savedAt || new Date().toISOString();
  try {
    localStorage.setItem(SAVED_META_KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
}

export function removeSavedPlaceTimestamp(placeId: string): void {
  const current = loadSavedPlaceMeta();
  delete current[placeId];
  try {
    localStorage.setItem(SAVED_META_KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
}

export function getSavedPlacesOrdered(savedIds: string[]): SavedPlaceTimestampEntry[] {
  const meta = loadSavedPlaceMeta();
  return [...savedIds]
    .map((placeId) => ({
      placeId,
      savedAt: typeof meta[placeId] === 'string' ? meta[placeId] : null,
    }))
    .sort((a, b) => {
      if (a.savedAt && b.savedAt) {
        return Date.parse(b.savedAt) - Date.parse(a.savedAt);
      }
      if (a.savedAt) return -1;
      if (b.savedAt) return 1;
      return 0;
    });
}

export function getSavedPlacesPage(params: {
  savedIds: string[];
  page: number;
  pageSize?: number;
}): {
  entries: SavedPlaceTimestampEntry[];
  total: number;
  page: number;
  totalPages: number;
  hasMore: boolean;
} {
  const pageSize = params.pageSize ?? 6;
  const ordered = getSavedPlacesOrdered(params.savedIds);
  const total = ordered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.max(1, Math.min(params.page, totalPages));
  const endIndex = safePage * pageSize;
  return {
    entries: ordered.slice(0, endIndex),
    total,
    page: safePage,
    totalPages,
    hasMore: endIndex < total,
  };
}

export function formatSavedRelativeTime(iso: string | null): string {
  if (!iso) return 'Guardado anteriormente';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Guardado anteriormente';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Guardado hace unos segundos';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Guardado hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Guardado hace ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return `Guardado hace ${days} d`;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function searchSavedPlacesForEvidence(
  savedIds: string[],
  query: string,
  limit = 10
): DiscoveryPlace[] {
  const savedSet = new Set(savedIds);
  const savedPlaces = DISCOVERY_PLACES.filter((p) => savedSet.has(p.id));
  const q = normalizeText(query);
  if (!q) return savedPlaces.slice(0, limit);

  return savedPlaces
    .filter((place) => {
      const haystack = normalizeText(
        `${place.title} ${place.city} ${place.categoryLabel} ${place.address}`
      );
      return haystack.includes(q);
    })
    .slice(0, limit);
}

export function loadEvidences(): EvidenceRecord[] {
  try {
    const raw = localStorage.getItem(EVIDENCES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveEvidences(list: EvidenceRecord[]): void {
  try {
    localStorage.setItem(EVIDENCES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export async function createEvidenceWithOptionalFile(params: {
  place: DiscoveryPlace;
  category: EvidenceRecord['category'];
  note: string;
  file?: File | null;
}): Promise<EvidenceRecord> {
  const id = `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  let mediaBlobKey: string | undefined;

  if (params.file) {
    mediaBlobKey = `evidence-${id}`;
    await storeLocalMediaBlob(mediaBlobKey, params.file);
  }

  const record: EvidenceRecord = {
    id,
    placeId: params.place.id,
    placeTitle: params.place.title,
    category: params.category,
    note: params.note.trim(),
    fileName: params.file?.name,
    fileMimeType: params.file?.type,
    fileSizeBytes: params.file?.size,
    mediaBlobKey,
    status: 'Guardada localmente',
    createdAt: new Date().toISOString(),
  };

  const current = loadEvidences();
  saveEvidences([record, ...current]);
  return record;
}
