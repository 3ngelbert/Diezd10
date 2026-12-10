import { getSupabaseClient, isSupabaseBrowserConfigured } from '../lib/supabaseClient';
import { gatewayRequest } from './gatewayClient';

export type WhatsAppAuthState =
  | 'visitor'
  | 'initiated'
  | 'awaiting-whatsapp'
  | 'identity-confirmed'
  | 'establishing-session'
  | 'creating-profile'
  | 'completed'
  | 'expired'
  | 'error';

export type AuthProviderMode =
  | 'supabase-whatsapp'
  | 'supabase-email'
  | 'demo-decoupled';

export interface DemoRegisteredUser {
  id: string;
  fullName: string;
  whatsappNumber: string;
  username: string;
  email?: string | null;
  emailVerified?: boolean;
  whatsappVerified?: boolean;
  avatarUrl?: string;
  registeredAt: string;
  authMode: AuthProviderMode;
}

export type WhatsAppAuthIntent = 'login' | 'signup';

export interface PendingWhatsAppRegistration {
  challengeId?: string;
  authIntent?: WhatsAppAuthIntent;
  fullName: string;
  whatsappNumber: string;
  normalizedPhoneMasked?: string;
  username: string;
  referenceCode?: string;
  startedAt: string;
  expiresAt: string;
  whatsappUrl: string;
  prefilledMessage?: string;
}

export interface VisitorSessionSnapshot {
  viewedContentIds: string[];
  authState: WhatsAppAuthState;
  user: DemoRegisteredUser | null;
  pending: PendingWhatsAppRegistration | null;
  lastError: string | null;
}

export interface ServerSessionPayload {
  authenticated: boolean;
  userId?: string;
  email?: string | null;
  emailVerified: boolean;
  whatsappVerified: boolean;
  profile: {
    id: string;
    full_name: string;
    whatsapp_e164: string | null;
    email: string | null;
    created_at?: string;
    updated_at?: string;
  } | null;
  socialProfile: {
    id: string;
    full_name: string;
    username: string | null;
    whatsapp_verified_at: string | null;
    discover_by_phone: boolean;
    allow_whatsapp_contact: boolean;
    personal_workspace_id: string | null;
  } | null;
  personalWorkspace: {
    workspace_id: string;
    plan_code: string;
    status: string;
    period_start?: string;
    period_end?: string;
  } | null;
}

export const FREE_VISITOR_CONTENT_LIMIT = 3;

const VISITOR_STORAGE_KEY = 'd10_visitor_auth_v2';
const DEMO_WHATSAPP_RECEIVER = '524731000399';
const inMemoryWhatsappUrls = new Map<string, string>();
const inFlightCompleteRequests = new Map<
  string,
  ReturnType<typeof executeCompleteWhatsAppAuth>
>();

export function getInMemoryWhatsAppUrl(challengeId?: string): string | null {
  if (!challengeId) return null;
  return inMemoryWhatsappUrls.get(challengeId) || null;
}

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'api',
  'auth',
  'business',
  'd10',
  'diezd10',
  'help',
  'moderator',
  'null',
  'official',
  'root',
  'soporte',
  'support',
  'system',
  'undefined',
  'guanajuato',
]);

const USERNAME_REGEX = /^[a-z0-9_][a-z0-9_.]{2,29}$/;

export function isDemoPreviewMode(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('demo') === '1';
}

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
  if (normalized.length < 3 || normalized.length > 30) {
    return {
      normalized,
      valid: false,
      available: false,
      message: 'Debe tener entre 3 y 30 caracteres (letras, números, punto o guion bajo).',
    };
  }
  if (!USERNAME_REGEX.test(normalized) || normalized.includes('..') || normalized.endsWith('.')) {
    return {
      normalized,
      valid: false,
      available: false,
      message: 'Empieza con letra, número o guion bajo y evita puntos consecutivos o al final.',
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return {
      normalized,
      valid: false,
      available: false,
      message: `@${normalized} es un identificador reservado.`,
    };
  }
  return {
    normalized,
    valid: true,
    available: true,
    message: `@${normalized} cumple el formato válido.`,
  };
}

export async function checkUsernameAvailabilityRemote(rawUsername: string): Promise<{
  normalized: string;
  valid: boolean;
  available: boolean;
  checkedInDatabase: boolean;
  message: string;
}> {
  const local = checkUsernameAvailability(rawUsername);
  if (!local.valid || !local.available) {
    return { ...local, checkedInDatabase: false };
  }

  const res = await gatewayRequest<{
    username: string;
    valid: boolean;
    available: boolean;
    checkedInDatabase?: boolean;
    message: string;
  }>(`/api/auth/username-available?username=${encodeURIComponent(local.normalized)}`, {
    skipAuth: true,
  });

  if (!res.ok || !res.data) {
    return {
      ...local,
      checkedInDatabase: false,
      message: local.message,
    };
  }

  return {
    normalized: res.data.username || local.normalized,
    valid: res.data.valid,
    available: res.data.available,
    checkedInDatabase: Boolean(res.data.checkedInDatabase),
    message: res.data.message,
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
  const prefilledMessage = `Hola Diezd10, quiero probar la demostración.\nNombre: ${params.fullName.trim()}\nUsuario: @${cleanUser}\nReferencia: ${params.referenceCode}`;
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
      const pending =
        parsed.pending &&
        parsed.pending.expiresAt &&
        Date.parse(parsed.pending.expiresAt) > Date.now()
          ? {
              ...parsed.pending,
              whatsappUrl: parsed.pending.challengeId
                ? inMemoryWhatsappUrls.get(parsed.pending.challengeId) || ''
                : parsed.pending.whatsappUrl || '',
            }
          : null;
      const resumablePendingStates: WhatsAppAuthState[] = [
        'awaiting-whatsapp',
        'identity-confirmed',
        'establishing-session',
        'creating-profile',
      ];
      const isResumablePending =
        Boolean(pending) &&
        Boolean(parsed.authState && resumablePendingStates.includes(parsed.authState));
      return {
        viewedContentIds: Array.isArray(parsed.viewedContentIds)
          ? parsed.viewedContentIds
          : [],
        authState: isResumablePending
          ? 'awaiting-whatsapp'
          : parsed.authState === 'completed' &&
              parsed.user?.authMode === 'demo-decoupled' &&
              isDemoPreviewMode()
            ? 'completed'
            : 'visitor',
        user:
          parsed.user?.authMode === 'demo-decoupled' && isDemoPreviewMode()
            ? parsed.user
            : null,
        pending,
        lastError: null,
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
    // Never persist the raw verification token / wa.me URL in localStorage for real challenges
    const sanitizedPending: PendingWhatsAppRegistration | null = snapshot.pending
      ? snapshot.pending.challengeId
        ? {
            challengeId: snapshot.pending.challengeId,
            authIntent: snapshot.pending.authIntent,
            fullName: snapshot.pending.fullName,
            whatsappNumber: snapshot.pending.normalizedPhoneMasked || '',
            normalizedPhoneMasked: snapshot.pending.normalizedPhoneMasked,
            username: snapshot.pending.username,
            startedAt: snapshot.pending.startedAt,
            expiresAt: snapshot.pending.expiresAt,
            whatsappUrl: '',
          }
        : snapshot.pending
      : null;

    localStorage.setItem(
      VISITOR_STORAGE_KEY,
      JSON.stringify({
        ...snapshot,
        pending: sanitizedPending,
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function isVisitorRegistered(snapshot: VisitorSessionSnapshot): boolean {
  return snapshot.authState === 'completed' && Boolean(snapshot.user);
}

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

export async function startWhatsAppAuth(params: {
  intent?: WhatsAppAuthIntent;
  fullName?: string;
  phone: string;
  username?: string;
}) {
  const intent: WhatsAppAuthIntent = params.intent === 'login' ? 'login' : 'signup';
  const res = await gatewayRequest<{
    challengeId: string;
    intent?: WhatsAppAuthIntent;
    expiresAt: string;
    whatsappUrl: string;
    normalizedPhoneMasked: string;
    username: string | null;
  }>('/api/auth/whatsapp/start', {
    method: 'POST',
    skipAuth: true,
    body:
      intent === 'login'
        ? {
            intent: 'login',
            phone: params.phone,
          }
        : {
            intent: 'signup',
            name: params.fullName || '',
            phone: params.phone,
            username: params.username || '',
          },
  });

  if (res.ok && res.data?.challengeId && res.data?.whatsappUrl) {
    inMemoryWhatsappUrls.set(res.data.challengeId, res.data.whatsappUrl);
  }

  return res;
}

export async function pollWhatsAppStatus(challengeId: string) {
  return gatewayRequest<{
    challengeId: string;
    status: 'pending' | 'confirmed' | 'consumed' | 'expired' | 'invalid';
    reason?: string;
  }>(`/api/auth/whatsapp/status?challengeId=${encodeURIComponent(challengeId)}`, {
    skipAuth: true,
  });
}

async function executeCompleteWhatsAppAuth(challengeId: string) {
  const res = await gatewayRequest<{
    authIntent?: WhatsAppAuthIntent;
    session: {
      access_token: string;
      refresh_token: string;
      user: { id: string; phone?: string };
    };
    profile: ServerSessionPayload['profile'];
    socialProfile: ServerSessionPayload['socialProfile'];
    personalWorkspaceId: string | null;
    whatsappVerified: boolean;
    correlationId?: string;
  }>('/api/auth/whatsapp/complete', {
    method: 'POST',
    skipAuth: true,
    timeoutMs: 25_000,
    body: { challengeId },
  });

  if (!res.ok || !res.data) {
    return res;
  }

  const accessToken = res.data.session?.access_token;
  const refreshToken = res.data.session?.refresh_token;
  const client = getSupabaseClient();

  if (!client || !accessToken || !refreshToken) {
    return {
      ...res,
      ok: false,
      status: 500,
      error: {
        code: 'CLIENT_SESSION_UNAVAILABLE',
        message: 'No se pudo configurar la sesión local de Supabase en este navegador.',
      },
    };
  }

  const { error: setSessionErr } = await client.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });

  if (setSessionErr) {
    return {
      ...res,
      ok: false,
      status: 500,
      error: {
        code: 'SET_SESSION_FAILED',
        message: 'No se pudo activar tu sesión en Supabase Auth.',
      },
    };
  }

  // Verify real session and created profile in Gateway before reporting authenticated
  const [sessionCheck, meCheck] = await Promise.all([
    gatewayRequest<ServerSessionPayload>('/api/auth/session'),
    gatewayRequest<{
      profile: ServerSessionPayload['profile'];
      socialProfile: ServerSessionPayload['socialProfile'];
      whatsappVerified: boolean;
    }>('/api/me'),
  ]);

  if (
    !sessionCheck.ok ||
    !sessionCheck.data?.authenticated ||
    !sessionCheck.data.whatsappVerified ||
    !meCheck.ok ||
    !meCheck.data?.profile
  ) {
    await client.auth.signOut().catch(() => {});
    return {
      ...res,
      ok: false,
      status: 500,
      error: {
        code: 'SESSION_VERIFICATION_FAILED',
        message:
          'Se confirmó tu número, pero no se pudo verificar tu perfil activo en el servidor. Intenta nuevamente.',
      },
    };
  }

  inMemoryWhatsappUrls.delete(challengeId);
  return res;
}

export async function completeWhatsAppAuth(challengeId: string) {
  const existing = inFlightCompleteRequests.get(challengeId);
  if (existing) {
    return existing;
  }
  const promise = executeCompleteWhatsAppAuth(challengeId).finally(() => {
    inFlightCompleteRequests.delete(challengeId);
  });
  inFlightCompleteRequests.set(challengeId, promise);
  return promise;
}

export async function signUpWithEmail(params: {
  fullName: string;
  email: string;
  password: string;
  username?: string;
}): Promise<{
  ok: boolean;
  needsEmailVerification: boolean;
  message: string;
}> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return {
      ok: false,
      needsEmailVerification: false,
      message: 'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para usar correo electrónico.',
    };
  }

  const cleanUsername = sanitizeUsername(params.username || '');
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;

  const { data, error } = await client.auth.signUp({
    email: params.email.trim(),
    password: params.password,
    options: {
      emailRedirectTo: redirectTo,
      data: {
        full_name: params.fullName.trim(),
        ...(cleanUsername ? { username: cleanUsername } : {}),
      },
    },
  });

  if (error) {
    return {
      ok: false,
      needsEmailVerification: false,
      message:
        error.message.includes('already registered')
          ? 'Ese correo ya está registrado. Inicia sesión o recupera tu contraseña.'
          : error.message || 'No se pudo completar el registro con correo.',
    };
  }

  if (data.session) {
    await gatewayRequest('/api/auth/email/sync-profile', {
      method: 'POST',
      body: {
        name: params.fullName.trim(),
        username: cleanUsername || undefined,
      },
    });
    return {
      ok: true,
      needsEmailVerification: false,
      message: 'Sesión con correo electrónico iniciada.',
    };
  }

  return {
    ok: true,
    needsEmailVerification: true,
    message:
      'Te enviamos un correo de confirmación. Abre el enlace en tu bandeja y luego vuelve para continuar.',
  };
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<{ ok: boolean; emailUnconfirmed?: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return {
      ok: false,
      message: 'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para iniciar sesión.',
    };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: params.email.trim(),
    password: params.password,
  });

  if (error) {
    const unconfirmed = error.message.toLowerCase().includes('email not confirmed');
    return {
      ok: false,
      emailUnconfirmed: unconfirmed,
      message: unconfirmed
        ? 'Tu correo aún no está confirmado. Revisa tu bandeja o reenvía el enlace de verificación.'
        : error.message.includes('Invalid login')
          ? 'Correo o contraseña incorrectos.'
          : error.message || 'No se pudo iniciar sesión.',
    };
  }

  if (data.session) {
    await gatewayRequest('/api/auth/email/sync-profile', {
      method: 'POST',
      body: {},
    });
  }

  return {
    ok: true,
    message: 'Sesión iniciada correctamente.',
  };
}

export async function resetPasswordWithEmail(email: string): Promise<{ ok: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return {
      ok: false,
      message: 'Falta configurar Supabase en el navegador.',
    };
  }

  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;

  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo,
  });

  if (error) {
    return {
      ok: false,
      message: error.message || 'No se pudo enviar el correo de recuperación.',
    };
  }

  return {
    ok: true,
    message: 'Si el correo está registrado, enviamos un enlace para restablecer tu contraseña.',
  };
}

export async function resendEmailVerification(email: string): Promise<{ ok: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return {
      ok: false,
      message: 'Falta configurar Supabase en el navegador.',
    };
  }

  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;

  const { error } = await client.auth.resend({
    type: 'signup',
    email: email.trim(),
    options: { emailRedirectTo: redirectTo },
  });

  if (error) {
    return {
      ok: false,
      message: error.message || 'No se pudo reenviar el correo de verificación.',
    };
  }

  return {
    ok: true,
    message: 'Correo de verificación reenviado.',
  };
}

export async function syncEmailProfile(params: { fullName?: string; username?: string }) {
  return gatewayRequest<{
    authenticated: boolean;
    emailVerified: boolean;
    whatsappVerified: boolean;
    profileComplete: boolean;
    socialActionsEnabled: boolean;
    migrationPending?: boolean;
    message?: string;
    profile?: ServerSessionPayload['profile'];
    socialProfile?: ServerSessionPayload['socialProfile'];
  }>('/api/auth/email/sync-profile', {
    method: 'POST',
    body: {
      name: params.fullName,
      username: params.username,
    },
  });
}

export function serverSessionToRegisteredUser(
  payload: ServerSessionPayload,
  fallbackFullName?: string
): DemoRegisteredUser | null {
  if (!payload.authenticated || !payload.userId) return null;

  const fullName =
    payload.socialProfile?.full_name ||
    payload.profile?.full_name ||
    fallbackFullName ||
    payload.email?.split('@')[0] ||
    'Usuario Diezd10';

  const username =
    payload.socialProfile?.username ||
    (payload.email ? sanitizeUsername(payload.email.split('@')[0] || 'usuario') : 'usuario');

  const whatsappNumber = payload.profile?.whatsapp_e164 || '';
  const authMode: AuthProviderMode = payload.whatsappVerified
    ? 'supabase-whatsapp'
    : 'supabase-email';

  return {
    id: payload.userId,
    fullName,
    whatsappNumber,
    username,
    email: payload.email || payload.profile?.email || null,
    emailVerified: payload.emailVerified,
    whatsappVerified: payload.whatsappVerified,
    registeredAt: payload.profile?.created_at || new Date().toISOString(),
    authMode,
  };
}

export async function restoreRealAuthSession(): Promise<{
  serverSession: ServerSessionPayload | null;
  user: DemoRegisteredUser | null;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { serverSession: null, user: null };
  }
  const { data } = await client.auth.getSession();
  if (!data.session) {
    return { serverSession: null, user: null };
  }

  const res = await gatewayRequest<ServerSessionPayload>('/api/auth/session');
  if (!res.ok || !res.data || !res.data.authenticated) {
    return { serverSession: null, user: null };
  }

  const meta = data.session.user?.user_metadata as { full_name?: string } | undefined;
  return {
    serverSession: res.data,
    user: serverSessionToRegisteredUser(res.data, meta?.full_name),
  };
}

export async function signOutRealAuth(): Promise<void> {
  const client = getSupabaseClient();
  if (client) {
    await client.auth.signOut().catch(() => {});
  }
  try {
    localStorage.removeItem(VISITOR_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
