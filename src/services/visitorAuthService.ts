import { getSupabaseClient, isSupabaseBrowserConfigured } from '../lib/supabaseClient';
import { getSignedAvatarUrl } from './avatarStorageService';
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

export type SessionConnectionState =
  | 'restoring'
  | 'authenticated'
  | 'offline-degraded'
  | 'visitor'
  | 'signed-out';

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
  avatarPath?: string | null;
  avatarUrl?: string;
  offlineDegraded?: boolean;
  registeredAt: string;
  authMode: AuthProviderMode;
}

export type WhatsAppAuthIntent = 'login' | 'signup' | 'recovery';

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
    username?: string | null;
    whatsapp_verified_at?: string | null;
    avatar_path?: string | null;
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

export const FREE_VISITOR_CONTENT_LIMIT = 10;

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
  const gatewayIntent: 'login' | 'signup' =
    params.intent === 'login' || params.intent === 'recovery' ? 'login' : 'signup';
  const res = await gatewayRequest<{
    challengeId: string;
    intent?: 'login' | 'signup';
    expiresAt: string;
    whatsappUrl: string;
    normalizedPhoneMasked: string;
    username: string | null;
  }>('/api/auth/whatsapp/start', {
    method: 'POST',
    skipAuth: true,
    body:
      gatewayIntent === 'login'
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

export async function signInWithIdentifierPassword(params: {
  identifier: string;
  countryPrefix?: string;
  password: string;
}): Promise<{ ok: boolean; emailUnconfirmed?: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return {
      ok: false,
      message: 'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para iniciar sesión.',
    };
  }

  const rawId = params.identifier.trim();
  const isEmail = rawId.includes('@');

  if (!rawId || !params.password) {
    return {
      ok: false,
      message: 'Ingresa tu teléfono o correo y tu contraseña.',
    };
  }

  let credentials: { email: string; password: string } | { phone: string; password: string };
  if (isEmail) {
    credentials = { email: rawId, password: params.password };
  } else {
    const prefix = params.countryPrefix || '+52';
    const combined = rawId.startsWith('+') ? rawId : `${prefix}${rawId.replace(/\D/g, '')}`;
    const phoneCheck = validateWhatsAppNumber(combined);
    if (!phoneCheck.valid) {
      return {
        ok: false,
        message: phoneCheck.message || 'Ingresa un número telefónico o correo válido.',
      };
    }
    credentials = { phone: phoneCheck.cleaned, password: params.password };
  }

  const { data, error } = await client.auth.signInWithPassword(credentials);

  if (error) {
    const lower = error.message.toLowerCase();
    const unconfirmed = lower.includes('email not confirmed');
    return {
      ok: false,
      emailUnconfirmed: unconfirmed,
      message: unconfirmed
        ? 'Tu correo aún no está confirmado. Revisa tu bandeja o reenvía el enlace de verificación.'
        : lower.includes('invalid login') || lower.includes('invalid credentials')
          ? 'Teléfono, correo o contraseña incorrectos.'
          : error.message || 'No se pudo iniciar sesión.',
    };
  }

  if (data.session && isEmail) {
    await gatewayRequest('/api/auth/email/sync-profile', {
      method: 'POST',
      body: {},
    }).catch(() => {});
  }

  return {
    ok: true,
    message: 'Sesión iniciada correctamente.',
  };
}

export async function setAccountPassword(password: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return {
      ok: false,
      message: 'Falta configurar Supabase en el navegador.',
    };
  }

  if (password.length < 8) {
    return {
      ok: false,
      message: 'La contraseña debe tener al menos 8 caracteres.',
    };
  }

  const { error } = await client.auth.updateUser({ password });
  if (error) {
    return {
      ok: false,
      message:
        error.message ||
        'No se pudo guardar la contraseña en este momento. Verifica tu sesión e intenta nuevamente.',
    };
  }

  return {
    ok: true,
    message: 'Contraseña guardada correctamente. Ya puedes iniciar sesión con tu teléfono o correo y contraseña.',
  };
}

export async function linkAccountEmail(email: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return {
      ok: false,
      message: 'Falta configurar Supabase en el navegador.',
    };
  }

  const clean = email.trim().toLowerCase();
  if (!clean.includes('@') || clean.length < 5) {
    return {
      ok: false,
      message: 'Ingresa un correo electrónico válido.',
    };
  }

  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;

  const { error } = await client.auth.updateUser(
    { email: clean },
    redirectTo ? { emailRedirectTo: redirectTo } : undefined
  );

  if (error) {
    return {
      ok: false,
      message: error.message || 'No se pudo vincular el correo electrónico.',
    };
  }

  return {
    ok: true,
    message:
      'Enviamos un enlace de confirmación a tu correo. Ábrelo para completar la vinculación.',
  };
}

export async function updateAccountDisplayName(fullName: string): Promise<{
  ok: boolean;
  message: string;
}> {
  const clean = fullName.trim();
  if (clean.length < 2) {
    return { ok: false, message: 'Ingresa un nombre válido de al menos 2 caracteres.' };
  }

  const client = getSupabaseClient();
  if (client && isSupabaseBrowserConfigured()) {
    await client.auth.updateUser({ data: { full_name: clean } }).catch(() => {});
  }

  const res = await gatewayRequest('/api/me/profile', {
    method: 'PATCH',
    body: { fullName: clean },
  });

  if (!res.ok) {
    return {
      ok: false,
      message: res.error?.message || 'No se pudo actualizar el nombre en el servidor.',
    };
  }

  return { ok: true, message: 'Nombre actualizado correctamente.' };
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
  fallbackFullName?: string,
  fallbackMeta?: {
    username?: string;
    phone?: string;
    email?: string | null;
    emailVerified?: boolean;
    whatsappVerified?: boolean;
  }
): DemoRegisteredUser | null {
  if (!payload.authenticated || !payload.userId) return null;

  const fullName =
    payload.socialProfile?.full_name ||
    payload.profile?.full_name ||
    fallbackFullName ||
    payload.email?.split('@')[0] ||
    fallbackMeta?.email?.split('@')[0] ||
    'Usuario Diezd10';

  const resolvedUsername =
    payload.socialProfile?.username ||
    payload.profile?.username ||
    (fallbackMeta?.username ? sanitizeUsername(fallbackMeta.username) : '') ||
    (payload.email ? sanitizeUsername(payload.email.split('@')[0] || 'usuario') : 'usuario');

  const whatsappNumber = payload.profile?.whatsapp_e164 || fallbackMeta?.phone || '';
  const isWaVerified = Boolean(
    payload.whatsappVerified ||
      payload.socialProfile?.whatsapp_verified_at ||
      payload.profile?.whatsapp_verified_at ||
      fallbackMeta?.whatsappVerified
  );

  const authMode: AuthProviderMode = isWaVerified ? 'supabase-whatsapp' : 'supabase-email';

  return {
    id: payload.userId,
    fullName,
    whatsappNumber,
    username: resolvedUsername,
    email: payload.email || payload.profile?.email || fallbackMeta?.email || null,
    emailVerified: payload.emailVerified ?? fallbackMeta?.emailVerified,
    whatsappVerified: isWaVerified,
    avatarPath: payload.profile?.avatar_path || null,
    registeredAt: payload.profile?.created_at || new Date().toISOString(),
    authMode,
  };
}

export async function restoreRealAuthSession(): Promise<{
  status: SessionConnectionState;
  serverSession: ServerSessionPayload | null;
  user: DemoRegisteredUser | null;
  errorMessage?: string;
}> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return { status: 'visitor', serverSession: null, user: null };
  }

  let { data } = await client.auth.getSession();
  if (!data.session) {
    return { status: 'visitor', serverSession: null, user: null };
  }

  // Proactively refresh if token is expired or within 30s of expiry
  const nowSec = Math.floor(Date.now() / 1000);
  if (data.session.expires_at && data.session.expires_at <= nowSec + 30) {
    const refreshed = await client.auth.refreshSession().catch(() => ({ data: { session: null } }));
    if (refreshed.data?.session) {
      data = { session: refreshed.data.session };
    }
  }

  const sessionUser = data.session.user;
  const meta = (sessionUser?.user_metadata || {}) as {
    full_name?: string;
    username?: string;
  };

  let res = await gatewayRequest<ServerSessionPayload>('/api/auth/session');

  // If Gateway reports unauthenticated while Supabase session exists, attempt one refresh + retry
  if (res.ok && res.data && !res.data.authenticated) {
    const refreshed = await client.auth.refreshSession().catch(() => ({ data: { session: null } }));
    if (refreshed.data?.session) {
      res = await gatewayRequest<ServerSessionPayload>('/api/auth/session');
    } else {
      return { status: 'signed-out', serverSession: null, user: null };
    }
  }

  if (res.ok && res.data && res.data.authenticated) {
    const user = serverSessionToRegisteredUser(res.data, meta.full_name, {
      username: meta.username,
      phone: sessionUser?.phone || undefined,
      email: sessionUser?.email || null,
      emailVerified: Boolean(sessionUser?.email_confirmed_at),
      whatsappVerified: Boolean(sessionUser?.phone_confirmed_at),
    });

    if (user) {
      const signedAvatar = await getSignedAvatarUrl(user.id, user.avatarPath);
      if (signedAvatar) {
        user.avatarUrl = signedAvatar;
      }
    }

    return {
      status: 'authenticated',
      serverSession: res.data,
      user,
    };
  }

  // Transient Gateway/network error while Supabase Auth still holds an active session:
  // preserve authenticated identity strictly from Supabase Auth Session (never localStorage!)
  if (!res.ok && (res.status === 0 || res.status >= 500 || res.status === 429)) {
    const fallbackUsername =
      sanitizeUsername(meta.username || '') ||
      (sessionUser.email ? sanitizeUsername(sessionUser.email.split('@')[0] || 'usuario') : 'usuario');

    const isPhoneAuthed = Boolean(sessionUser.phone || sessionUser.phone_confirmed_at);
    const provisionalUser: DemoRegisteredUser = {
      id: sessionUser.id,
      fullName:
        meta.full_name?.trim() ||
        sessionUser.email?.split('@')[0] ||
        'Usuario Diezd10',
      whatsappNumber: sessionUser.phone || '',
      username: fallbackUsername,
      email: sessionUser.email || null,
      emailVerified: Boolean(sessionUser.email_confirmed_at),
      whatsappVerified: Boolean(sessionUser.phone_confirmed_at || sessionUser.phone),
      offlineDegraded: true,
      registeredAt: sessionUser.created_at || new Date().toISOString(),
      authMode: isPhoneAuthed ? 'supabase-whatsapp' : 'supabase-email',
    };

    const signedAvatar = await getSignedAvatarUrl(provisionalUser.id);
    if (signedAvatar) {
      provisionalUser.avatarUrl = signedAvatar;
    }

    return {
      status: 'offline-degraded',
      serverSession: null,
      user: provisionalUser,
      errorMessage: res.error?.message || 'Error temporal al consultar tu perfil en el servidor.',
    };
  }

  return { status: 'signed-out', serverSession: null, user: null };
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
