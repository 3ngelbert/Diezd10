export type WhatsAppAuthState =
  | 'visitor'
  | 'initiated'
  | 'awaiting-whatsapp'
  | 'identity-confirmed'
  | 'establishing-session'
  | 'completed'
  | 'expired'
  | 'error';

export interface DemoRegisteredUser {
  id: string;
  fullName: string;
  whatsappNumber: string;
  username: string;
  avatarUrl?: string;
  registeredAt: string;
  authMode: 'demo-decoupled';
}

export interface PendingWhatsAppRegistration {
  fullName: string;
  whatsappNumber: string;
  username: string;
  referenceCode: string;
  startedAt: string;
  expiresAt: string;
  whatsappUrl: string;
  prefilledMessage: string;
}

export interface VisitorSessionSnapshot {
  viewedContentIds: string[];
  authState: WhatsAppAuthState;
  user: DemoRegisteredUser | null;
  pending: PendingWhatsAppRegistration | null;
  lastError: string | null;
}

export const FREE_VISITOR_CONTENT_LIMIT = 3;

const VISITOR_STORAGE_KEY = 'd10_visitor_auth_demo_v1';
const DEMO_WHATSAPP_RECEIVER = '5214730000000';

const RESERVED_DEMO_USERNAMES = new Set([
  'diezd10',
  'd10',
  'admin',
  'soporte',
  'guanajuato',
  'sofia',
  'casamercedes',
  'vamosconlalo',
  'quijote',
  'momias',
  'pipila',
]);

export function sanitizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');
}

export function checkUsernameAvailability(rawUsername: string): {
  normalized: string;
  valid: boolean;
  available: boolean;
  message: string;
} {
  const normalized = sanitizeUsername(rawUsername);
  if (!normalized) {
    return {
      normalized,
      valid: false,
      available: false,
      message: 'Elige un nombre de usuario único.',
    };
  }
  if (normalized.length < 3 || normalized.length > 20) {
    return {
      normalized,
      valid: false,
      available: false,
      message: 'Debe tener entre 3 y 20 caracteres (letras, números, punto o guion bajo).',
    };
  }
  if (RESERVED_DEMO_USERNAMES.has(normalized)) {
    return {
      normalized,
      valid: true,
      available: false,
      message: `@${normalized} ya está ocupado en esta demostración.`,
    };
  }
  return {
    normalized,
    valid: true,
    available: true,
    message: `@${normalized} está disponible.`,
  };
}

export function validateWhatsAppNumber(raw: string): {
  cleaned: string;
  valid: boolean;
  message?: string;
} {
  const digits = raw.replace(/[^\d+]/g, '');
  const numericOnly = digits.replace(/\D/g, '');
  if (numericOnly.length < 10 || numericOnly.length > 15) {
    return {
      cleaned: digits,
      valid: false,
      message: 'Ingresa un número de WhatsApp válido (10 a 15 dígitos con lada o código de país).',
    };
  }
  return {
    cleaned: digits.startsWith('+') ? digits : `+${numericOnly}`,
    valid: true,
  };
}

export function createActivationReference(): string {
  const randomPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  const timePart = Date.now().toString().slice(-4);
  return `D10-${timePart}-${randomPart}`;
}

export function buildWhatsAppActivationPayload(params: {
  fullName: string;
  username: string;
  referenceCode: string;
}): { prefilledMessage: string; whatsappUrl: string } {
  const cleanUser = sanitizeUsername(params.username);
  const prefilledMessage = `Hola Diezd10, quiero activar mi cuenta de demostración.\nNombre: ${params.fullName.trim()}\nUsuario: @${cleanUser}\nReferencia de activación: ${params.referenceCode}`;
  const whatsappUrl = `https://wa.me/${DEMO_WHATSAPP_RECEIVER}?text=${encodeURIComponent(
    prefilledMessage
  )}`;
  return { prefilledMessage, whatsappUrl };
}

export function loadVisitorSession(): VisitorSessionSnapshot {
  try {
    const raw = localStorage.getItem(VISITOR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VisitorSessionSnapshot>;
      return {
        viewedContentIds: Array.isArray(parsed.viewedContentIds)
          ? parsed.viewedContentIds
          : [],
        authState: parsed.authState || 'visitor',
        user: parsed.user || null,
        pending: parsed.pending || null,
        lastError: parsed.lastError || null,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    viewedContentIds: [],
    authState: 'visitor',
    user: null,
    pending: null,
    lastError: null,
  };
}

export function saveVisitorSession(snapshot: VisitorSessionSnapshot): void {
  try {
    localStorage.setItem(VISITOR_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage errors
  }
}

export function isVisitorRegistered(snapshot: VisitorSessionSnapshot): boolean {
  return snapshot.authState === 'completed' && Boolean(snapshot.user);
}

/**
 * Regla de visitante:
 * - Hasta 3 contenidos distintos (combinando videos y tarjetas/perfiles).
 * - Consultar el perfil de un contenido ya visto NO consume una nueva vista.
 * - Al intentar consultar un 4.º contenido nuevo sin registro, devuelve allowed: false.
 */
export function evaluateContentAccess(
  snapshot: VisitorSessionSnapshot,
  contentId: string
): { allowed: boolean; alreadyViewed: boolean; nextViewedIds: string[] } {
  if (!contentId) {
    return {
      allowed: true,
      alreadyViewed: false,
      nextViewedIds: snapshot.viewedContentIds,
    };
  }

  if (isVisitorRegistered(snapshot)) {
    const next = snapshot.viewedContentIds.includes(contentId)
      ? snapshot.viewedContentIds
      : [...snapshot.viewedContentIds, contentId];
    return { allowed: true, alreadyViewed: true, nextViewedIds: next };
  }

  if (snapshot.viewedContentIds.includes(contentId)) {
    return {
      allowed: true,
      alreadyViewed: true,
      nextViewedIds: snapshot.viewedContentIds,
    };
  }

  if (snapshot.viewedContentIds.length >= FREE_VISITOR_CONTENT_LIMIT) {
    return {
      allowed: false,
      alreadyViewed: false,
      nextViewedIds: snapshot.viewedContentIds,
    };
  }

  return {
    allowed: true,
    alreadyViewed: false,
    nextViewedIds: [...snapshot.viewedContentIds, contentId],
  };
}
