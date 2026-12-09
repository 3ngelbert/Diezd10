import { DiscoveryCircle } from './collectionsCirclesService';
import { DemoRegisteredUser } from './visitorAuthService';

export interface DirectoryUser {
  id: string;
  username: string;
  displayName: string;
  avatarText: string;
  // Nunca se expone en el cliente; se simula comparación exacta de teléfono solo para matching privado
  normalizedPhoneHash?: string;
  frequentPlaceIds?: string[];
}

export interface MentionSuggestion {
  userId: string;
  username: string;
  displayName: string;
  avatarText: string;
  reasonLabel: string;
  isCircleMember: boolean;
}

const RECENT_MENTIONS_KEY = 'd10_recent_mentions_v1';

// Catálogo controlado de usuarios autorizados para menciones demo (sin números telefónicos expuestos)
const AUTHORIZED_DEMO_DIRECTORY: DirectoryUser[] = [
  {
    id: 'm-2',
    username: 'elena.gto',
    displayName: 'Elena Martínez',
    avatarText: 'EM',
    frequentPlaceIds: ['monumento-pipila', 'cafe-san-roque'],
  },
  {
    id: 'usr-carlos-bajio',
    username: 'carlos.bajio',
    displayName: 'Carlos Navarro',
    avatarText: 'CN',
    frequentPlaceIds: ['casa-mercedes', 'vamos-con-lalo'],
  },
  {
    id: 'usr-lucia-ruta',
    username: 'lucia.rutas',
    displayName: 'Lucía Hernández',
    avatarText: 'LH',
    frequentPlaceIds: ['cerro-bufa', 'tour-centro'],
  },
  {
    id: 'usr-mateo-gto',
    username: 'mateo.cultura',
    displayName: 'Mateo Jiménez',
    avatarText: 'MJ',
    frequentPlaceIds: ['museo-iconografico-del-quijote', 'concierto-teatro'],
  },
  {
    id: 'usr-ana-sanroque',
    username: 'ana.sanroque',
    displayName: 'Ana Sofía Ruiz',
    avatarText: 'AR',
    frequentPlaceIds: ['cafe-san-roque', 'momias-de-guanajuato'],
  },
];

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

function getRecentMentionIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_MENTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordRecentMention(userId: string): void {
  try {
    const current = getRecentMentionIds().filter((id) => id !== userId);
    localStorage.setItem(RECENT_MENTIONS_KEY, JSON.stringify([userId, ...current].slice(0, 15)));
  } catch {
    // ignore
  }
}

export function getAuthorizedMentionDirectory(currentUser?: DemoRegisteredUser | null): DirectoryUser[] {
  const base = [...AUTHORIZED_DEMO_DIRECTORY];
  if (currentUser && currentUser.username) {
    const clean = currentUser.username.replace(/^@+/, '').toLowerCase();
    const alreadyExists = base.some((u) => u.username.toLowerCase() === clean);
    if (!alreadyExists) {
      base.unshift({
        id: currentUser.id,
        username: clean,
        displayName: currentUser.fullName,
        avatarText: currentUser.fullName
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .map((p) => p[0]?.toUpperCase() || '')
          .join('') || 'U',
        normalizedPhoneHash: normalizePhoneDigits(currentUser.whatsappNumber),
      });
    }
  }
  return base;
}

export function findAuthorizedUserByUsername(
  username: string,
  currentUser?: DemoRegisteredUser | null
): DirectoryUser | null {
  const clean = username.trim().replace(/^@+/, '').toLowerCase();
  if (!clean) return null;
  const dir = getAuthorizedMentionDirectory(currentUser);
  return dir.find((u) => u.username.toLowerCase() === clean) || null;
}

/**
 * Busca sugerencias para @menciones:
 * - Si `circle?.visibility === 'private'`, limita estrictamente a miembros del círculo.
 * - Si el texto parece teléfono, exige coincidencia exacta normalizada (>= 10 dígitos) sin filtrar ni exponer números de terceros.
 */
export function searchMentionSuggestions(params: {
  query: string;
  placeId?: string;
  circle?: DiscoveryCircle | null;
  currentUser?: DemoRegisteredUser | null;
  limit?: number;
}): MentionSuggestion[] {
  const rawQuery = params.query.trim().replace(/^@+/, '').toLowerCase();
  const numericDigits = normalizePhoneDigits(rawQuery);
  const isPhoneSearch = /^\d[\d\s\-()+]*$/.test(rawQuery) && numericDigits.length > 0;
  const recentIds = getRecentMentionIds();

  let candidates: DirectoryUser[] = getAuthorizedMentionDirectory(params.currentUser);
  const circleMemberUsernames = new Set(
    (params.circle?.members || []).map((m) => m.username.toLowerCase())
  );

  // En círculos privados solo sugerir miembros del círculo
  if (params.circle && params.circle.visibility === 'private') {
    candidates = params.circle.members.map((m) => {
      const fromDir = candidates.find(
        (d) => d.username.toLowerCase() === m.username.toLowerCase()
      );
      return (
        fromDir || {
          id: m.id,
          username: m.username,
          displayName: m.displayName,
          avatarText: m.displayName.slice(0, 2).toUpperCase(),
        }
      );
    });
  }

  const scored = candidates
    .map((user) => {
      const uname = user.username.toLowerCase();
      const dname = user.displayName.toLowerCase();

      let textMatchScore = 0;
      if (isPhoneSearch) {
        // Coincidencia exacta completa solamente (>= 10 dígitos); nunca parcial ni enumeración
        if (
          numericDigits.length >= 10 &&
          user.normalizedPhoneHash &&
          user.normalizedPhoneHash === numericDigits
        ) {
          textMatchScore = 100;
        } else {
          return null;
        }
      } else if (!rawQuery) {
        textMatchScore = 10;
      } else if (uname.startsWith(rawQuery)) {
        textMatchScore = 100;
      } else if (dname.startsWith(rawQuery)) {
        textMatchScore = 85;
      } else if (uname.includes(rawQuery) || dname.includes(rawQuery)) {
        textMatchScore = 60;
      } else {
        return null;
      }

      const isCircleMember = circleMemberUsernames.has(uname);
      const isFrequentInPlace = Boolean(
        params.placeId && user.frequentPlaceIds?.includes(params.placeId)
      );
      const recentIndex = recentIds.indexOf(user.id);
      const isRecent = recentIndex !== -1;

      const reasonLabel = isCircleMember
        ? 'Miembro del círculo'
        : isFrequentInPlace
        ? 'Frecuente en este lugar'
        : isRecent
        ? 'Mención reciente'
        : 'Usuario autorizado';

      return {
        user,
        textMatchScore,
        isCircleMember,
        isFrequentInPlace,
        recentRank: isRecent ? 100 - recentIndex : 0,
        reasonLabel,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  // Orden: 1) calidad coincidencia, 2) miembros círculo, 3) colaboradores frecuentes lugar, 4) recientes, 5) otros
  scored.sort((a, b) => {
    if (b.textMatchScore !== a.textMatchScore) return b.textMatchScore - a.textMatchScore;
    if (a.isCircleMember !== b.isCircleMember) return a.isCircleMember ? -1 : 1;
    if (a.isFrequentInPlace !== b.isFrequentInPlace) return a.isFrequentInPlace ? -1 : 1;
    if (b.recentRank !== a.recentRank) return b.recentRank - a.recentRank;
    return a.user.username.localeCompare(b.user.username);
  });

  return scored.slice(0, params.limit ?? 6).map((item) => ({
    userId: item.user.id,
    username: item.user.username,
    displayName: item.user.displayName,
    avatarText: item.user.avatarText,
    reasonLabel: item.reasonLabel,
    isCircleMember: item.isCircleMember,
  }));
}

export function extractMentionUsernames(text: string): string[] {
  const matches = text.match(/@([a-zA-Z0-9._]{2,24})/g) || [];
  return Array.from(new Set(matches.map((m) => m.slice(1).toLowerCase())));
}
