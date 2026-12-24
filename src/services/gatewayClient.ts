import { getActiveAccessToken } from '../lib/supabaseClient';

export interface GatewayError {
  code: string;
  message: string;
  status: number;
  gate?: Record<string, unknown>;
}

export interface GatewayResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: GatewayError;
}

export function buildGatewayUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const rawBase =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL ===
      'string'
      ? (import.meta as unknown as { env?: Record<string, string | undefined> }).env!.VITE_API_BASE_URL!.trim()
      : '';
  if (!rawBase) return path;
  const cleanBase = rawBase.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

export interface GatewayRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuth?: boolean;
  timeoutMs?: number;
}

export async function gatewayRequest<T>(
  path: string,
  options: GatewayRequestOptions = {}
): Promise<GatewayResult<T>> {
  const { body, skipAuth = false, timeoutMs = 15_000, headers: customHeaders, ...rest } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(customHeaders as Record<string, string> | undefined),
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const token = await getActiveAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const controller = new AbortController();
  const timeoutId =
    typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : undefined;

  try {
    const response = await fetch(buildGatewayUrl(path), {
      ...rest,
      headers,
      credentials: 'include',
      signal: controller.signal,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    let parsed: { ok?: boolean; data?: T; error?: Partial<GatewayError> } | null = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      parsed = await response.json();
    } else {
      const text = await response.text().catch(() => '');
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok || !parsed || typeof parsed !== 'object' || parsed.ok === false) {
      const isInvalidPayload = response.ok && (!parsed || typeof parsed !== 'object');
      return {
        ok: false,
        status: isInvalidPayload ? 502 : response.status,
        error: {
          status: isInvalidPayload ? 502 : response.status,
          code: isInvalidPayload
            ? 'INVALID_GATEWAY_RESPONSE'
            : parsed?.error?.code || (response.status === 503 ? 'SERVICE_UNAVAILABLE' : 'GATEWAY_ERROR'),
          message:
            parsed?.error?.message ||
            (isInvalidPayload
              ? 'El Gateway de Diezd10 no devolvió una respuesta JSON válida.'
              : response.status >= 500
                ? 'No fue posible comunicarse con el servidor de Diezd10 en este momento.'
                : 'No se pudo completar la solicitud.'),
          gate: (parsed?.error as { gate?: Record<string, unknown> } | undefined)?.gate,
        },
      };
    }

    const payload = parsed.data !== undefined ? parsed.data : (parsed as unknown as T);
    if (payload === null || payload === undefined) {
      return {
        ok: false,
        status: 502,
        error: {
          status: 502,
          code: 'INVALID_GATEWAY_RESPONSE',
          message: 'La respuesta del Gateway de Diezd10 llegó vacía.',
        },
      };
    }

    return {
      ok: true,
      status: response.status,
      data: payload as T,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isAbort ? 504 : 0,
      error: {
        status: isAbort ? 504 : 0,
        code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
        message: isAbort
          ? 'La solicitud tardó demasiado. Intenta nuevamente.'
          : 'Sin conexión con el Gateway de Diezd10. Verifica tu red o intenta de nuevo.',
      },
    };
  } finally {
    if (timeoutId !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }
}
