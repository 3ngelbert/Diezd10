import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerConfig, isValidHttpUrl } from './config.js';

let cachedAdminKey = '';
let cachedAdminUrl = '';
let cachedAdminClient: SupabaseClient<any, 'api', any> | null = null;

/**
 * Returns a server-only Supabase client authenticated with SUPABASE_SERVICE_ROLE_KEY.
 * Strictly NEVER exposed to the browser. Uses the exposed `api` schema.
 */
export function getSupabaseAdmin(): SupabaseClient<any, 'api', any> | null {
  const cfg = getServerConfig();
  if (!isValidHttpUrl(cfg.supabaseUrl) || !cfg.supabaseServiceRoleKey) {
    return null;
  }
  if (
    cachedAdminClient &&
    cachedAdminUrl === cfg.supabaseUrl &&
    cachedAdminKey === cfg.supabaseServiceRoleKey
  ) {
    return cachedAdminClient;
  }

  try {
    cachedAdminUrl = cfg.supabaseUrl;
    cachedAdminKey = cfg.supabaseServiceRoleKey;
    cachedAdminClient = createClient(cfg.supabaseUrl, cfg.supabaseServiceRoleKey, {
      db: { schema: 'api' },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    return cachedAdminClient;
  } catch (err) {
    console.error('[d10-gateway] Failed to initialize Supabase admin client:', err instanceof Error ? err.message : 'unknown_error');
    cachedAdminClient = null;
    return null;
  }
}

/**
 * Returns a Supabase client bound to a real user's Bearer JWT using the public anon key.
 * All `api.my_*` views and personal RPCs resolve `auth.uid()` from this token.
 */
export function createUserSupabaseClient(
  accessToken?: string
): SupabaseClient<any, 'api', any> | null {
  const cfg = getServerConfig();
  if (!isValidHttpUrl(cfg.supabaseUrl) || !cfg.supabaseAnonKey) {
    return null;
  }

  try {
    return createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      db: { schema: 'api' },
      global: accessToken
        ? {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          }
        : undefined,
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  } catch (err) {
    console.error('[d10-gateway] Failed to initialize Supabase user client:', err instanceof Error ? err.message : 'unknown_error');
    return null;
  }
}

export interface ApiMappedError {
  status: number;
  code: string;
  message: string;
}

/**
 * Maps internal Postgres / Supabase errors to safe, plain-Spanish API errors
 * without ever leaking table names, SQL queries, or credentials.
 */
export function mapSupabaseError(err: unknown, fallbackMessage = 'Ocurrió un error al procesar la solicitud.'): ApiMappedError {
  const rawMessage =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : String(err || '');

  const lower = rawMessage.toLowerCase();

  if (lower.includes('confirma tu whatsapp')) {
    return {
      status: 403,
      code: 'WHATSAPP_REQUIRED',
      message: 'Esta función social requiere confirmar tu cuenta con WhatsApp.',
    };
  }
  if (lower.includes('intenta más tarde') || lower.includes('rate limit') || lower.includes('too many')) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: 'Has realizado demasiados intentos. Espera unos minutos e intenta nuevamente.',
    };
  }
  if (lower.includes('d10_username_unique') || (lower.includes('duplicate key') && lower.includes('username'))) {
    return {
      status: 409,
      code: 'USERNAME_TAKEN',
      message: 'Ese nombre de usuario ya está en uso. Elige otro.',
    };
  }
  if (lower.includes('d10_username_format')) {
    return {
      status: 400,
      code: 'INVALID_USERNAME',
      message: 'El nombre de usuario debe tener de 3 a 30 caracteres en minúsculas, números, punto o guion bajo.',
    };
  }
  if (lower.includes('solicitud no válida') || lower.includes('auth no coincide')) {
    return {
      status: 400,
      code: 'INVALID_CHALLENGE',
      message: 'La verificación de WhatsApp expiró o no pertenece a este navegador.',
    };
  }
  if (lower.includes('identidad ya vinculada') || lower.includes('cambio de número')) {
    return {
      status: 409,
      code: 'IDENTITY_CONFLICT',
      message: 'Este número ya está vinculado a otra cuenta o requiere revisión de soporte.',
    };
  }
  if (lower.includes('cuenta no encontrada')) {
    return {
      status: 404,
      code: 'ACCOUNT_NOT_FOUND',
      message:
        'No encontramos una cuenta registrada con este número de WhatsApp. Puedes crear tu cuenta en la pestaña Registrarse.',
    };
  }
  if (lower.includes('autenticación requerida') || lower.includes('jwt') || lower.includes('invalid claim')) {
    return {
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Tu sesión expiró o no es válida. Inicia sesión nuevamente.',
    };
  }
  if (lower.includes('personalización privada requiere consentimiento')) {
    return {
      status: 403,
      code: 'CONSENT_REQUIRED',
      message: 'Autoriza el consentimiento de personalización privada para guardar tu perfil de necesidades.',
    };
  }
  if (lower.includes('límite diario') || lower.includes('límite de')) {
    return {
      status: 429,
      code: 'LIMIT_REACHED',
      message: 'Alcanzaste el límite permitido para esta operación.',
    };
  }
  if (lower.includes('lugar no disponible') || lower.includes('no disponible')) {
    return {
      status: 404,
      code: 'NOT_AVAILABLE',
      message: 'Este lugar o contenido no está disponible públicamente en este momento.',
    };
  }
  if (lower.includes('could not find the function') || lower.includes('schema cache')) {
    return {
      status: 501,
      code: 'MIGRATION_PENDING',
      message: 'Falta aplicar la migración SQL incremental correspondiente en Supabase.',
    };
  }

  return {
    status: 500,
    code: 'INTERNAL_ERROR',
    message: fallbackMessage,
  };
}
