export interface PersonalCollection {
  id: string;
  name: string;
  description: string;
  placeIds: string[];
  privateNotesByPlaceId: Record<string, string>;
  updatedAt: string;
}

export interface CircleMember {
  id: string;
  username: string;
  displayName: string;
  role: 'owner' | 'member';
}

export interface CircleContextComment {
  id: string;
  circleId: string;
  placeId: string;
  authorUsername: string;
  text: string;
  createdAt: string;
}

export interface DiscoveryCircle {
  id: string;
  name: string;
  visibility: 'private' | 'public';
  description: string;
  members: CircleMember[];
  sharedPlaceIds: string[];
  comments: CircleContextComment[];
  updatedAt: string;
}

const COLLECTIONS_KEY = 'd10_personal_collections_v1';
const CIRCLES_KEY = 'd10_discovery_circles_v1';

const DEFAULT_COLLECTIONS: PersonalCollection[] = [
  {
    id: 'col-accesibles-gto',
    name: 'Salidas tranquilas en Guanajuato',
    description: 'Lugares para recorrer sin prisa y consultar detalles de acceso.',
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
    description: 'Círculo de demostración para acordar lugares entre acompañantes.',
    members: [
      { id: 'm-1', username: 'tu.usuario', displayName: 'Tú', role: 'owner' },
      { id: 'm-2', username: 'elena.gto', displayName: 'Elena M.', role: 'member' },
    ],
    sharedPlaceIds: ['monumento-pipila', 'museo-iconografico-del-quijote'],
    comments: [
      {
        id: 'cc-1',
        circleId: 'cir-fin-semana',
        placeId: 'monumento-pipila',
        authorUsername: 'elena.gto',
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
      if (Array.isArray(parsed)) return parsed;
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

export function loadCircles(): DiscoveryCircle[] {
  try {
    const raw = localStorage.getItem(CIRCLES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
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

export function buildManualCircleInvite(circle: DiscoveryCircle): {
  inviteUrl: string;
  whatsappUrl: string;
  message: string;
} {
  const baseUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://diezd10.vercel.app';
  const inviteUrl = `${baseUrl}/?circle=${encodeURIComponent(circle.id)}`;
  const message = `Te invito a mi círculo "${circle.name}" en Diezd10 (${
    circle.visibility === 'private' ? 'Privado' : 'Público'
  }) para compartir lugares y notas del recorrido: ${inviteUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
  return { inviteUrl, whatsappUrl, message };
}
