import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createAdminRouter } from './adminRouter.js';
import { createIntegrationRouter, createProviderWebhookRouter, discover } from './integrationRouter.js';
import { createIntegrationPool } from './integrationDb.js';
import { createPub02Router } from './pub02.js';
import { getCorrelationId, recordAuthStageEvent } from './authTelemetry.js';
import { getSafeRuntimeDiagnostics, getServerConfig, getServiceReadiness } from './config.js';
import { configuredVoices } from './publish/voice-review.cjs';
import {
  INITIAL_REVIEW_VIDEO_CATALOG,
  mapPlaceAndMediaToDto,
  type PublicAccessibilityRow,
  type PublicBadgeRow,
  type PublicCategoryRow,
  type PublicCoverageRow,
  type PublicEvidenceRow,
  type PublicFeedRow,
  type PublicPlaceRow,
} from './mappers.js';
import {
  appendSetCookie,
  checkRateLimit,
  constantTimeStringEqual,
  decryptOtpFromDb,
  encryptOtpForDb,
  generateRandomHex,
  generateWhatsAppChallengeToken,
  getAllowedCorsOrigin,
  getClientRateKey,
  isAllowedMutatingOrigin,
  isCrossSiteIframeRequest,
  isHttpsRequest,
  normalizeAndValidateUsername,
  normalizePhoneE164,
  parseCookies,
  sanitizeDisplayName,
  sha256Hex,
  verifyStandardWebhookSignature,
  VISITOR_SESSION_COOKIE,
  WA_BROWSER_COOKIE,
} from './security.js';
import {
  createUserSupabaseClient,
  getSupabaseAdmin,
  mapSupabaseError,
} from './supabaseAdmin.js';
import {
  createR2PresignedUrl,
  firstEnv,
  openRouterChat,
  privateProviderReadiness,
  r2Object,
  redactSecrets,
} from './privateProviders.js';
import {
  checkFfmpegCapabilities,
  getVideoJobById,
  isValidVideoMimeType,
  listVideoJobsForUser,
  runVideoPipelineJob,
  sanitizeUploadFilename,
} from './videoPipeline.js';

type RawBodyRequest = Request & { rawBody?: string };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function sendOk(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ ok: true, data });
}

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>
): void {
  res.status(status).json({
    ok: false,
    error: {
      code,
      message,
      ...(extra || {}),
    },
  });
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return null;
  const [scheme, token] = auth.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim();
}

async function fetchMyProfileResilient(
  userClient: NonNullable<ReturnType<typeof createUserSupabaseClient>>
): Promise<{
  data: {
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
  error: { message?: string; code?: string } | null;
}> {
  const extended = await userClient
    .from('my_profile')
    .select(
      'id, full_name, whatsapp_e164, email, username, whatsapp_verified_at, avatar_path, created_at, updated_at'
    )
    .maybeSingle();

  if (!extended.error) {
    return { data: extended.data, error: null };
  }

  const errMsg = `${extended.error.code || ''} ${extended.error.message || ''}`.toLowerCase();
  if (errMsg.includes('column') || errMsg.includes('42703') || errMsg.includes('schema cache')) {
    const legacy = await userClient
      .from('my_profile')
      .select('id, full_name, whatsapp_e164, email, created_at, updated_at')
      .maybeSingle();
    return { data: legacy.data, error: legacy.error };
  }

  return { data: null, error: extended.error };
}

async function resolveAuthenticatedUser(req: Request): Promise<{
  token: string;
  userId: string;
  email: string | null;
  emailConfirmedAt: string | null;
  phone: string | null;
  phoneConfirmedAt: string | null;
  userClient: NonNullable<ReturnType<typeof createUserSupabaseClient>>;
  whatsappVerified: boolean;
} | null> {
  const token = extractBearerToken(req);
  if (!token) return null;
  const userClient = createUserSupabaseClient(token);
  if (!userClient) return null;

  try {
    const { data, error } = await userClient.auth.getUser(token);
    if (error || !data?.user) return null;

    const [{ data: socialRow }, { data: profileRow }] = await Promise.all([
      userClient
        .from('my_social_profile')
        .select('id, whatsapp_verified_at, username')
        .maybeSingle(),
      fetchMyProfileResilient(userClient),
    ]);

    const verifiedAt = socialRow?.whatsapp_verified_at || profileRow?.whatsapp_verified_at;
    const uname = socialRow?.username || profileRow?.username;

    return {
      token,
      userId: data.user.id,
      email: data.user.email || null,
      emailConfirmedAt: data.user.email_confirmed_at || null,
      phone: data.user.phone || null,
      phoneConfirmedAt: data.user.phone_confirmed_at || null,
      userClient,
      whatsappVerified: Boolean(verifiedAt && uname),
    };
  } catch (err) {
    console.error('[d10-gateway] resolveAuthenticatedUser failed:', err instanceof Error ? err.message : 'unknown_error');
    return null;
  }
}

function getOrCreateVisitorSessionHash(req: Request, res: Response): string {
  const cookies = parseCookies(req);
  const existing = cookies[VISITOR_SESSION_COOKIE];
  if (existing && /^[a-f0-9]{64}$/.test(existing)) {
    return sha256Hex(`vs:${existing}`);
  }
  const freshToken = generateRandomHex(32);
  appendSetCookie(res, VISITOR_SESSION_COOKIE, freshToken, {
    maxAgeSeconds: 24 * 60 * 60,
    secure: isHttpsRequest(req),
    crossSiteIframe: isCrossSiteIframeRequest(req),
  });
  return sha256Hex(`vs:${freshToken}`);
}

function rotateVisitorSessionHash(req: Request, res: Response): string {
  const freshToken = generateRandomHex(32);
  appendSetCookie(res, VISITOR_SESSION_COOKIE, freshToken, {
    maxAgeSeconds: 24 * 60 * 60,
    secure: isHttpsRequest(req),
    crossSiteIframe: isCrossSiteIframeRequest(req),
  });
  return sha256Hex(`vs:${freshToken}`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildPlaceEnrichmentQueries(
  admin: NonNullable<ReturnType<typeof getSupabaseAdmin>>,
  placeIds: string[]
) {
  if (placeIds.length === 0) {
    return Promise.resolve({
      categories: [] as PublicCategoryRow[],
      observations: [] as PublicAccessibilityRow[],
      coverages: [] as PublicCoverageRow[],
      badges: [] as PublicBadgeRow[],
      evidences: [] as PublicEvidenceRow[],
    });
  }

  return Promise.all([
    admin.from('public_categories').select('id, code, name, parent_id'),
    admin
      .from('public_accessibility')
      .select(
        'observation_id, place_id, criterion_id, code, label, value_type, unit, observed_value, verification_status, observed_at, valid_until, public_summary'
      )
      .in('place_id', placeIds),
    admin
      .from('public_accessibility_coverage')
      .select('place_id, applicable_count, evidence_count, unknown_applicability_count, evidence_coverage_percent')
      .in('place_id', placeIds),
    admin
      .from('public_badges')
      .select('place_id, badge_code, granted_at, valid_until')
      .in('place_id', placeIds),
    admin
      .from('public_evidence')
      .select('id, place_id, criterion_id, external_url, created_at')
      .in('place_id', placeIds),
  ]).then(([cats, obs, cov, bdg, evd]) => ({
    categories: (cats.data || []) as PublicCategoryRow[],
    observations: (obs.data || []) as PublicAccessibilityRow[],
    coverages: (cov.data || []) as PublicCoverageRow[],
    badges: (bdg.data || []) as PublicBadgeRow[],
    evidences: (evd.data || []) as PublicEvidenceRow[],
  }));
}

let loggedInitDiagnostics = false;

export function createGatewayApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  type CompleteAuthOutcome =
    | { ok: true; status: number; data: Record<string, unknown> }
    | { ok: false; status: number; code: string; message: string };

  const inFlightWaCompletions = new Map<string, Promise<CompleteAuthOutcome>>();

  if (!loggedInitDiagnostics) {
    loggedInitDiagnostics = true;
    console.info('[d10-gateway] initialized', JSON.stringify(getSafeRuntimeDiagnostics()));
  }

  app.use('/api/providers', createProviderWebhookRouter());
  app.use(
    express.json({
      limit: '512kb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    })
  );

  // Security headers, explicit CORS (for split Vercel -> EasyPanel Gateway), and Origin validation
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');

    const corsOrigin = getAllowedCorsOrigin(req);
    if (corsOrigin) {
      res.setHeader('Access-Control-Allow-Origin', corsOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, X-Video-Title, X-Video-City, X-Video-Filename, X-Organization-Id, X-Place-Id, X-Run-Pipeline'
      );
    }

    if (req.method === 'OPTIONS') {
      res.status(corsOrigin || !req.headers.origin ? 204 : 403).end();
      return;
    }

    if (
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      req.path !== '/auth/whatsapp/send-sms-hook'
    ) {
      if (!isAllowedMutatingOrigin(req)) {
        sendError(res, 403, 'FORBIDDEN_ORIGIN', 'Origen de solicitud no permitido.');
        return;
      }
    }
    next();
  });

  // =========================================================================
  // HEALTH & READINESS
  // =========================================================================
  app.get('/api/publish/capabilities', (_req, res) => {
    const p = privateProviderReadiness();
    const voices = configuredVoices();
    const hasVoices = voices.es.length > 0 || voices.en.length > 0;
    const render = Boolean(p.r2 && p.ffmpegService);
    const publish = Boolean(render && p.groq && p.openrouter);
    const speech = Boolean(p.openrouter);
    const voiceover = Boolean(publish && hasVoices);
    const commercialText = Boolean(p.openrouter);
    sendOk(res, { contractVersion: 1, publish, speech, voiceover, render, commercialText });
  });

  app.get('/api/health', (_req, res) => {
    const readiness = getServiceReadiness();
    sendOk(res, {
      status: readiness.supabaseAdminReady ? 'ready' : 'pending_configuration',
      readiness,
    });
  });

  // =========================================================================
  // AUTH: USERNAME CHECK
  // =========================================================================
  app.get('/api/auth/username-available', async (req, res) => {
    const rateKey = getClientRateKey(req, 'username-check');
    if (!checkRateLimit(rateKey, 40, 60_000)) {
      sendError(res, 429, 'RATE_LIMITED', 'Demasiadas consultas. Espera un momento.');
      return;
    }

    const raw = typeof req.query.username === 'string' ? req.query.username : '';
    const validation = normalizeAndValidateUsername(raw);
    if (!validation.valid) {
      sendOk(res, {
        username: validation.username,
        valid: false,
        available: false,
        message: validation.reason || 'Usuario inválido.',
      });
      return;
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      sendError(
        res,
        503,
        'SERVICE_UNAVAILABLE',
        'El servicio de verificación de usuarios aún no está configurado en el servidor.'
      );
      return;
    }

    const { data, error } = await admin.rpc('check_username_available', {
      p_username: validation.username,
    });

    if (error) {
      // Fallback: if incremental RPC is not yet installed, report syntax validity only (no fake DB hit)
      const mapped = mapSupabaseError(error);
      if (mapped.code === 'MIGRATION_PENDING') {
        sendOk(res, {
          username: validation.username,
          valid: true,
          available: true,
          checkedInDatabase: false,
          message: `@${validation.username} cumple el formato. La disponibilidad definitiva se validará al confirmar.`,
        });
        return;
      }
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    const available = Boolean(data);
    sendOk(res, {
      username: validation.username,
      valid: true,
      available,
      checkedInDatabase: true,
      message: available
        ? `@${validation.username} está disponible.`
        : `@${validation.username} ya está ocupado. Elige otro.`,
    });
  });

  // =========================================================================
  // AUTH: WHATSAPP INBOUND CHALLENGE START
  // =========================================================================
  app.post('/api/auth/whatsapp/start', async (req, res) => {
    const correlationId = getCorrelationId(req);
    res.setHeader('X-Correlation-Id', correlationId);

    const rateKey = getClientRateKey(req, 'wa-start');
    if (!checkRateLimit(rateKey, 15, 60_000)) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'RATE_LIMITED',
        detail: { route: 'start' },
      });
      sendError(res, 429, 'RATE_LIMITED', 'Has realizado demasiados intentos. Espera unos minutos.');
      return;
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'error',
        errorCode: 'SERVICE_UNAVAILABLE',
        detail: { route: 'start' },
      });
      sendError(
        res,
        503,
        'SERVICE_UNAVAILABLE',
        'El registro con WhatsApp requiere configurar Supabase en el servidor.'
      );
      return;
    }

    const body = (req.body || {}) as {
      intent?: string;
      name?: string;
      username?: string;
      phone?: string;
    };

    const rawIntent = typeof body.intent === 'string' ? body.intent.trim().toLowerCase() : 'signup';
    if (rawIntent !== 'login' && rawIntent !== 'signup') {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'INVALID_AUTH_INTENT',
        detail: { route: 'start' },
      });
      sendError(res, 400, 'INVALID_AUTH_INTENT', 'Modo de autenticación inválido.');
      return;
    }
    const intent: 'login' | 'signup' = rawIntent;

    let validatedName: string | null = null;
    let validatedUsername: string | null = null;

    if (intent === 'signup') {
      const nameCheck = sanitizeDisplayName(body.name || '');
      if (!nameCheck.valid) {
        await recordAuthStageEvent({
          correlationId,
          stage: 'whatsapp_auth_error',
          outcome: 'rejected',
          errorCode: 'INVALID_NAME',
          detail: { route: 'start', intent },
        });
        sendError(res, 400, 'INVALID_NAME', nameCheck.reason || 'Nombre inválido.');
        return;
      }

      const userCheck = normalizeAndValidateUsername(body.username || '');
      if (!userCheck.valid) {
        await recordAuthStageEvent({
          correlationId,
          stage: 'whatsapp_auth_error',
          outcome: 'rejected',
          errorCode: 'INVALID_USERNAME',
          detail: { route: 'start', intent },
        });
        sendError(res, 400, 'INVALID_USERNAME', userCheck.reason || 'Usuario inválido.');
        return;
      }

      validatedName = nameCheck.name;
      validatedUsername = userCheck.username;
    }

    const phoneE164 = normalizePhoneE164(body.phone || '');
    if (!phoneE164) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'INVALID_PHONE',
        detail: { route: 'start', intent },
      });
      sendError(
        res,
        400,
        'INVALID_PHONE',
        'Ingresa un número de WhatsApp válido con código de país (ej. +52 473 100 0399).'
      );
      return;
    }

    // Generate cryptographically random 67-char token ('D10' + 64 lowercase hex) and independent browser cookie
    const { token, tokenHash } = generateWhatsAppChallengeToken();
    const browserNonce = generateRandomHex(32);
    const browserHash = sha256Hex(browserNonce);

    let challengeId: unknown = null;
    let rpcUsed = 'begin_whatsapp_challenge_v2';
    const { data: challengeV2Id, error: v2Err } = await admin.rpc('begin_whatsapp_challenge_v2', {
      p_phone: phoneE164,
      p_intent: intent,
      p_name: validatedName,
      p_username: validatedUsername,
      p_token_hash: tokenHash,
      p_browser_hash: browserHash,
    });

    if (v2Err) {
      const mappedV2 = mapSupabaseError(v2Err, 'No se pudo iniciar la verificación por WhatsApp.');
      if (mappedV2.code === 'MIGRATION_PENDING') {
        if (intent === 'login') {
          await recordAuthStageEvent({
            correlationId,
            stage: 'whatsapp_auth_error',
            outcome: 'error',
            errorCode: 'MIGRATION_PENDING',
            detail: { route: 'start', intent, rpc: 'begin_whatsapp_challenge_v2' },
          });
          sendError(
            res,
            503,
            'MIGRATION_PENDING',
            'Falta aplicar la migración SQL 09 en Supabase para iniciar sesión con WhatsApp sin volver a registrarte.'
          );
          return;
        }
        // Signup compatibility fallback if migration 09 is not yet applied
        rpcUsed = 'begin_whatsapp_challenge';
        const { data: legacyId, error: legacyErr } = await admin.rpc('begin_whatsapp_challenge', {
          p_phone: phoneE164,
          p_name: validatedName,
          p_username: validatedUsername,
          p_token_hash: tokenHash,
          p_browser_hash: browserHash,
        });
        if (legacyErr || !legacyId) {
          const mappedLegacy = mapSupabaseError(
            legacyErr,
            'No se pudo iniciar la verificación por WhatsApp.'
          );
          await recordAuthStageEvent({
            correlationId,
            stage: 'whatsapp_auth_error',
            outcome: 'error',
            errorCode: mappedLegacy.code,
            detail: { route: 'start', intent, rpc: rpcUsed },
          });
          sendError(res, mappedLegacy.status, mappedLegacy.code, mappedLegacy.message);
          return;
        }
        challengeId = legacyId;
      } else {
        await recordAuthStageEvent({
          correlationId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: mappedV2.code,
          detail: { route: 'start', intent, rpc: rpcUsed },
        });
        sendError(res, mappedV2.status, mappedV2.code, mappedV2.message);
        return;
      }
    } else if (!challengeV2Id) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'error',
        errorCode: 'INTERNAL_ERROR',
        detail: { route: 'start', intent, rpc: rpcUsed },
      });
      sendError(res, 500, 'INTERNAL_ERROR', 'No se pudo iniciar la verificación por WhatsApp.');
      return;
    } else {
      challengeId = challengeV2Id;
    }

    const cfg = getServerConfig();
    const message =
      intent === 'login'
        ? [
            'Hola Diezd10, quiero iniciar sesión en mi cuenta.',
            '',
            `Código de verificación: ${token}`,
          ].join('\n')
        : [
            'Hola Diezd10, quiero registrarme en la plataforma.',
            '',
            `Nombre: ${validatedName}`,
            `Usuario: @${validatedUsername}`,
            '',
            `Código de verificación: ${token}`,
          ].join('\n');

    const whatsappUrl = `https://wa.me/${cfg.whatsappReceiver}?text=${encodeURIComponent(message)}`;
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const crossSiteIframe = isCrossSiteIframeRequest(req);

    appendSetCookie(res, WA_BROWSER_COOKIE, browserNonce, {
      maxAgeSeconds: 15 * 60,
      secure: isHttpsRequest(req),
      crossSiteIframe,
    });

    await recordAuthStageEvent({
      correlationId,
      challengeId: String(challengeId),
      stage: 'whatsapp_start_success',
      outcome: 'ok',
      detail: { crossSiteIframe, intent, rpc: rpcUsed },
    });

    sendOk(res, {
      challengeId: String(challengeId),
      intent,
      expiresAt,
      whatsappUrl,
      normalizedPhoneMasked: `***${phoneE164.slice(-4)}`,
      username: validatedUsername,
    });
  });

  // =========================================================================
  // AUTH: WHATSAPP CHALLENGE STATUS POLL
  // =========================================================================
  app.get('/api/auth/whatsapp/status', async (req, res) => {
    const correlationId = getCorrelationId(req);
    res.setHeader('X-Correlation-Id', correlationId);

    const rateKey = getClientRateKey(req, 'wa-status');
    if (!checkRateLimit(rateKey, 60, 60_000)) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'RATE_LIMITED',
        detail: { route: 'status' },
        persistToDb: false,
      });
      sendError(res, 429, 'RATE_LIMITED', 'Demasiadas consultas de estado. Espera unos segundos.');
      return;
    }

    const challengeId = typeof req.query.challengeId === 'string' ? req.query.challengeId.trim() : '';
    if (!UUID_REGEX.test(challengeId)) {
      sendError(res, 400, 'INVALID_CHALLENGE_ID', 'Identificador de verificación inválido.');
      return;
    }

    const cookies = parseCookies(req);
    const browserNonce = cookies[WA_BROWSER_COOKIE];
    if (!browserNonce || !/^[a-f0-9]{64}$/.test(browserNonce)) {
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'BROWSER_COOKIE_MISSING',
        detail: { route: 'status', crossSiteIframe: isCrossSiteIframeRequest(req) },
      });
      sendOk(res, { challengeId, status: 'invalid', reason: 'BROWSER_COOKIE_MISSING' });
      return;
    }

    const admin = getSupabaseAdmin();
    if (!admin) {
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_auth_error',
        outcome: 'error',
        errorCode: 'SERVICE_UNAVAILABLE',
        detail: { route: 'status' },
      });
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Servicio de verificación no disponible.');
      return;
    }

    const browserHash = sha256Hex(browserNonce);
    const { data, error } = await admin.rpc('whatsapp_challenge_status', {
      p_id: challengeId,
      p_browser_hash: browserHash,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'Error al consultar la verificación.');
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_auth_error',
        outcome: 'error',
        errorCode: mapped.code,
        detail: { route: 'status' },
      });
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    const status = String(data || 'invalid');
    if (status === 'confirmed') {
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_status_confirmed',
        outcome: 'ok',
      });
    } else if (status === 'pending') {
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_status_pending',
        outcome: 'pending',
        persistToDb: false,
      });
    } else {
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: `CHALLENGE_${status.toUpperCase()}`,
        detail: { route: 'status', status },
      });
    }

    sendOk(res, {
      challengeId,
      status,
    });
  });

  // =========================================================================
  // AUTH: SUPABASE SEND SMS HOOK (Stateless OTP Bridge, zero outbound messages)
  // =========================================================================
  app.post('/api/auth/whatsapp/send-sms-hook', async (req: RawBodyRequest, res) => {
    const correlationId = getCorrelationId(req);
    res.setHeader('X-Correlation-Id', correlationId);

    const cfg = getServerConfig();
    const webhookId = req.headers['webhook-id'] as string | undefined;
    const webhookTimestamp = req.headers['webhook-timestamp'] as string | undefined;
    const webhookSignature = req.headers['webhook-signature'] as string | undefined;

    await recordAuthStageEvent({
      correlationId,
      stage: 'whatsapp_sms_hook_received',
      outcome: 'ok',
      detail: {
        hasRawBody: typeof req.rawBody === 'string' && req.rawBody.length > 0,
        hasWebhookId: Boolean(webhookId),
        hasTimestamp: Boolean(webhookTimestamp),
        hasSignature: Boolean(webhookSignature),
      },
    });

    if (!cfg.sendSmsHookSecret) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'error',
        errorCode: 'HOOK_SECRET_MISSING',
        detail: { route: 'send-sms-hook' },
      });
      res.status(503).json({
        error: { http_code: 503, message: 'Send SMS Hook secret not configured' },
      });
      return;
    }

    const rawBody = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body || {});
    const verified = verifyStandardWebhookSignature({
      rawBody,
      webhookId,
      webhookTimestamp,
      webhookSignature,
      secret: cfg.sendSmsHookSecret,
    });

    if (!verified) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'INVALID_WEBHOOK_SIGNATURE',
        detail: {
          route: 'send-sms-hook',
          hasRawBody: typeof req.rawBody === 'string',
        },
      });
      res.status(401).json({
        error: { http_code: 401, message: 'Invalid webhook signature' },
      });
      return;
    }

    await recordAuthStageEvent({
      correlationId,
      stage: 'whatsapp_sms_hook_verified',
      outcome: 'ok',
    });

    const admin = getSupabaseAdmin();
    if (!admin) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'error',
        errorCode: 'SUPABASE_ADMIN_UNAVAILABLE',
        detail: { route: 'send-sms-hook' },
      });
      res.status(503).json({
        error: { http_code: 503, message: 'Supabase admin unavailable' },
      });
      return;
    }

    const payload = req.body as {
      user?: { phone?: string };
      sms?: { otp?: string };
    };
    const normalizedPhone = normalizePhoneE164(payload?.user?.phone || '');
    const otp = typeof payload?.sms?.otp === 'string' ? payload.sms.otp.trim() : '';

    if (!normalizedPhone || !otp || otp.length < 4 || otp.length > 12) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'INVALID_HOOK_PAYLOAD',
        detail: {
          route: 'send-sms-hook',
          hasPhone: Boolean(normalizedPhone),
          otpLength: otp.length,
        },
      });
      res.status(400).json({
        error: { http_code: 400, message: 'Invalid phone or OTP payload' },
      });
      return;
    }

    const encryptedOtp = encryptOtpForDb(otp, `${cfg.sessionSecret}:${cfg.sendSmsHookSecret}`);
    const otpHash = sha256Hex(`${cfg.sendSmsHookSecret}:${normalizedPhone}:${otp}`);

    const { error } = await admin.rpc('store_whatsapp_internal_otp', {
      p_phone: normalizedPhone,
      p_encrypted_otp: encryptedOtp,
      p_otp_hash: otpHash,
      p_expires_seconds: 120,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'OTP rejected');
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: mapped.code === 'MIGRATION_PENDING' ? 'MIGRATION_PENDING' : 'OTP_STORE_REJECTED',
        detail: { route: 'send-sms-hook' },
      });
      res.status(403).json({
        error: { http_code: 403, message: 'OTP rejected: no active confirmed challenge ticket' },
      });
      return;
    }

    await recordAuthStageEvent({
      correlationId,
      stage: 'whatsapp_internal_otp_stored',
      outcome: 'ok',
    });

    // Standard Supabase Send SMS Hook response: HTTP 200 JSON {} without sending any external SMS/WhatsApp
    res.status(200).json({});
  });

  // =========================================================================
  // AUTH: COMPLETE WHATSAPP VERIFICATION -> REAL SUPABASE AUTH SESSION
  // =========================================================================
  app.post('/api/auth/whatsapp/complete', async (req, res) => {
    const correlationId = getCorrelationId(req);
    res.setHeader('X-Correlation-Id', correlationId);

    const rateKey = getClientRateKey(req, 'wa-complete');
    if (!checkRateLimit(rateKey, 15, 60_000)) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'RATE_LIMITED',
        detail: { route: 'complete' },
      });
      sendError(res, 429, 'RATE_LIMITED', 'Demasiados intentos. Espera un minuto.');
      return;
    }

    const body = (req.body || {}) as { challengeId?: string };
    const challengeId = typeof body.challengeId === 'string' ? body.challengeId.trim() : '';
    if (!UUID_REGEX.test(challengeId)) {
      await recordAuthStageEvent({
        correlationId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'INVALID_CHALLENGE_ID',
        detail: { route: 'complete' },
      });
      sendError(res, 400, 'INVALID_CHALLENGE_ID', 'Identificador de verificación inválido.');
      return;
    }

    const cookies = parseCookies(req);
    const browserNonce = cookies[WA_BROWSER_COOKIE];
    if (!browserNonce || !/^[a-f0-9]{64}$/.test(browserNonce)) {
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_auth_error',
        outcome: 'rejected',
        errorCode: 'BROWSER_MISMATCH',
        detail: { route: 'complete', cookiePresent: Boolean(browserNonce) },
      });
      sendError(
        res,
        403,
        'BROWSER_MISMATCH',
        'La verificación debe completarse desde el mismo navegador donde iniciaste el registro.'
      );
      return;
    }

    const admin = getSupabaseAdmin();
    const anonClient = createUserSupabaseClient();
    const cfg = getServerConfig();

    if (!admin || !anonClient) {
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_auth_error',
        outcome: 'error',
        errorCode: 'SERVICE_UNAVAILABLE',
        detail: { route: 'complete' },
      });
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Configuración de Supabase incompleta en el servidor.');
      return;
    }

    const browserHash = sha256Hex(browserNonce);
    const flightKey = `${challengeId}:${browserHash}`;

    const existingFlight = inFlightWaCompletions.get(flightKey);
    if (existingFlight) {
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_complete_received',
        outcome: 'ok',
        detail: { joinedInFlight: true },
      });
      const shared = await existingFlight;
      if (shared.ok) {
        sendOk(res, shared.data, shared.status);
      } else {
        sendError(res, shared.status, shared.code, shared.message);
      }
      return;
    }

    const runCompletion = async (): Promise<CompleteAuthOutcome> => {
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_complete_received',
        outcome: 'ok',
        detail: { joinedInFlight: false },
      });

      // 1. Check challenge state in SQL
      const { data: statusVal, error: statusErr } = await admin.rpc('whatsapp_challenge_status', {
        p_id: challengeId,
        p_browser_hash: browserHash,
      });

      if (statusErr) {
        const mapped = mapSupabaseError(statusErr);
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: mapped.code,
          detail: { step: 'whatsapp_challenge_status' },
        });
        return { ok: false, status: mapped.status, code: mapped.code, message: mapped.message };
      }

      if (statusVal === 'pending') {
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'rejected',
          errorCode: 'CHALLENGE_PENDING',
        });
        return {
          ok: false,
          status: 409,
          code: 'CHALLENGE_PENDING',
          message:
            'Todavía no recibimos tu mensaje en WhatsApp. Envía el mensaje preparado y vuelve a comprobar.',
        };
      }
      if (statusVal === 'expired') {
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'rejected',
          errorCode: 'CHALLENGE_EXPIRED',
        });
        return {
          ok: false,
          status: 410,
          code: 'CHALLENGE_EXPIRED',
          message: 'El enlace de verificación expiró (10 minutos). Genera uno nuevo para continuar.',
        };
      }
      if (statusVal === 'consumed') {
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'rejected',
          errorCode: 'CHALLENGE_CONSUMED',
        });
        return {
          ok: false,
          status: 409,
          code: 'CHALLENGE_CONSUMED',
          message: 'Esta verificación ya fue utilizada. Si cerraste sesión, inicia un nuevo enlace.',
        };
      }
      if (statusVal !== 'confirmed') {
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'rejected',
          errorCode: 'INVALID_CHALLENGE',
          detail: { status: String(statusVal || 'unknown') },
        });
        return {
          ok: false,
          status: 400,
          code: 'INVALID_CHALLENGE',
          message: 'La verificación no es válida para este navegador.',
        };
      }

      if (!cfg.sendSmsHookSecret) {
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: 'OTP_HOOK_NOT_CONFIGURED',
        });
        return {
          ok: false,
          status: 503,
          code: 'OTP_HOOK_NOT_CONFIGURED',
          message:
            'Tu mensaje de WhatsApp se confirmó, pero falta configurar el puente Send SMS Hook en Supabase y Vercel para emitir sesiones.',
        };
      }

      // 2. Resolve challenge intent (migration 09; safe fallback to 'signup' if 09 is not yet installed)
      let authIntent: 'login' | 'signup' = 'signup';
      const { data: metaRows, error: metaErr } = await admin.rpc('get_whatsapp_challenge_meta', {
        p_challenge: challengeId,
        p_browser_hash: browserHash,
      });
      if (!metaErr) {
        const metaRow = Array.isArray(metaRows) ? metaRows[0] : metaRows;
        if (metaRow?.auth_intent === 'login') {
          authIntent = 'login';
        }
      } else if (mapSupabaseError(metaErr).code !== 'MIGRATION_PENDING') {
        const mappedMeta = mapSupabaseError(
          metaErr,
          'No se pudo validar el tipo de verificación en Supabase.'
        );
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: mappedMeta.code,
          detail: { step: 'get_whatsapp_challenge_meta' },
        });
        return {
          ok: false,
          status: mappedMeta.status,
          code: mappedMeta.code,
          message: mappedMeta.message,
        };
      }

      // 3. Issue short-lived OTP authorization ticket in DB (migration 05/07/08) & get confirmed phone
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_otp_ticket_requested',
        outcome: 'ok',
        detail: { intent: authIntent },
      });

      const { data: ticketRows, error: ticketErr } = await admin.rpc('issue_whatsapp_otp_ticket', {
        p_challenge: challengeId,
        p_browser_hash: browserHash,
      });

      if (ticketErr) {
        const mapped = mapSupabaseError(
          ticketErr,
          'No se pudo preparar la sesión telefónica en Supabase.'
        );
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: mapped.code,
          detail: { step: 'issue_whatsapp_otp_ticket', intent: authIntent },
        });
        return { ok: false, status: mapped.status, code: mapped.code, message: mapped.message };
      }

      const ticket = Array.isArray(ticketRows) ? ticketRows[0] : ticketRows;
      const phoneE164 = typeof ticket?.phone_e164 === 'string' ? ticket.phone_e164 : null;
      if (!phoneE164) {
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: 'INVALID_CHALLENGE',
          detail: { step: 'ticket_missing_phone', intent: authIntent },
        });
        return {
          ok: false,
          status: 400,
          code: 'INVALID_CHALLENGE',
          message: 'No encontramos el teléfono confirmado para esta solicitud.',
        };
      }

      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_otp_ticket_created',
        outcome: 'ok',
        detail: { intent: authIntent },
      });

      // 4. Trigger native Supabase Auth Phone OTP (shouldCreateUser strictly false for login)
      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_signin_otp_requested',
        outcome: 'ok',
        detail: { intent: authIntent, shouldCreateUser: authIntent === 'signup' },
      });

      const { error: otpReqErr } = await anonClient.auth.signInWithOtp({
        phone: phoneE164,
        options: { shouldCreateUser: authIntent === 'signup' },
      });

      if (otpReqErr) {
        const otpErrMsg = String(otpReqErr.message || '').toLowerCase();
        const otpErrCode = String((otpReqErr as { code?: unknown }).code || '').toLowerCase();
        const otpErrStatus = Number((otpReqErr as { status?: unknown }).status || 0);
        const isAccountNotFound =
          authIntent === 'login' &&
          (otpErrCode === 'otp_disabled' ||
            otpErrCode === 'user_not_found' ||
            otpErrMsg.includes('signups not allowed') ||
            otpErrMsg.includes('user not found') ||
            otpErrMsg.includes('signup is disabled') ||
            otpErrStatus === 422);

        if (isAccountNotFound) {
          try {
            await admin.rpc('close_whatsapp_challenge', {
              p_challenge: challengeId,
              p_browser_hash: browserHash,
            });
          } catch {
            // best-effort challenge close
          }
          await recordAuthStageEvent({
            correlationId,
            challengeId,
            stage: 'whatsapp_auth_error',
            outcome: 'rejected',
            errorCode: 'ACCOUNT_NOT_FOUND',
            detail: { step: 'signInWithOtp', intent: authIntent },
          });
          return {
            ok: false,
            status: 404,
            code: 'ACCOUNT_NOT_FOUND',
            message:
              'No encontramos una cuenta registrada con este número de WhatsApp. Puedes crear tu cuenta en la pestaña Registrarse.',
          };
        }

        const mapped = mapSupabaseError(
          otpReqErr,
          'Supabase Auth no pudo generar la verificación telefónica. Revisa que Phone Auth y el Send SMS Hook estén activos.'
        );
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: 'OTP_HOOK_NOT_CONFIGURED',
          detail: { step: 'signInWithOtp', intent: authIntent, upstreamCode: mapped.code },
        });
        return {
          ok: false,
          status: 502,
          code: 'OTP_HOOK_NOT_CONFIGURED',
          message: mapped.message,
        };
      }

      // 4. Consume single-use encrypted OTP written by Send SMS Hook
      // Uses challenge-scoped RPC when migration 07 is installed, with transparent fallback to migration 05
      let otpPlain: string | null = null;
      let otpHashInvalid = false;
      let useChallengeScopedConsume = true;

      for (let attempt = 0; attempt < 24; attempt += 1) {
        let otpRow: { encrypted_otp?: string; otp_hash?: string } | null = null;

        if (useChallengeScopedConsume) {
          const { data: scopedRows, error: scopedErr } = await admin.rpc(
            'consume_whatsapp_internal_otp_for_challenge',
            {
              p_challenge: challengeId,
              p_phone: phoneE164,
            }
          );
          if (scopedErr && mapSupabaseError(scopedErr).code === 'MIGRATION_PENDING') {
            useChallengeScopedConsume = false;
          } else {
            otpRow = (Array.isArray(scopedRows) ? scopedRows[0] : scopedRows) || null;
          }
        }

        if (!useChallengeScopedConsume) {
          const { data: legacyRows } = await admin.rpc('consume_whatsapp_internal_otp', {
            p_phone: phoneE164,
          });
          otpRow = (Array.isArray(legacyRows) ? legacyRows[0] : legacyRows) || null;
        }

        if (otpRow?.encrypted_otp) {
          const decrypted = decryptOtpFromDb(
            String(otpRow.encrypted_otp),
            `${cfg.sessionSecret}:${cfg.sendSmsHookSecret}`
          );
          if (!decrypted) {
            otpHashInvalid = true;
            break;
          }
          if (otpRow.otp_hash) {
            const expectedHash = sha256Hex(`${cfg.sendSmsHookSecret}:${phoneE164}:${decrypted}`);
            if (!constantTimeStringEqual(String(otpRow.otp_hash), expectedHash)) {
              otpHashInvalid = true;
              break;
            }
          }
          otpPlain = decrypted;
          break;
        }
        await sleep(250);
      }

      if (otpHashInvalid) {
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'rejected',
          errorCode: 'OTP_INTEGRITY_FAILED',
        });
        return {
          ok: false,
          status: 502,
          code: 'OTP_INTEGRITY_FAILED',
          message: 'No se pudo validar la integridad del código interno de sesión. Intenta nuevamente.',
        };
      }

      if (!otpPlain) {
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: 'OTP_HOOK_TIMEOUT',
        });
        return {
          ok: false,
          status: 504,
          code: 'OTP_HOOK_TIMEOUT',
          message:
            'No se recibió confirmación del Send SMS Hook a tiempo. Verifica la URL del hook en Supabase Auth.',
        };
      }

      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_internal_otp_consumed',
        outcome: 'ok',
        detail: { challengeScopedConsume: useChallengeScopedConsume },
      });

      // 5. Exchange OTP for genuine Supabase Auth session
      const { data: verifyData, error: verifyErr } = await anonClient.auth.verifyOtp({
        phone: phoneE164,
        token: otpPlain,
        type: 'sms',
      });
      otpPlain = null;

      if (verifyErr || !verifyData?.session || !verifyData?.user) {
        const mapped = mapSupabaseError(verifyErr, 'No se pudo validar la sesión en Supabase Auth.');
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: mapped.code || 'VERIFY_OTP_FAILED',
          detail: { step: 'verifyOtp' },
        });
        return { ok: false, status: 502, code: mapped.code, message: mapped.message };
      }

      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_verify_otp_success',
        outcome: 'ok',
      });

      // 6. Atomically link verified identity via api.complete_whatsapp_identity
      const { data: workspaceId, error: linkErr } = await admin.rpc('complete_whatsapp_identity', {
        p_challenge: challengeId,
        p_browser_hash: browserHash,
        p_auth_user: verifyData.user.id,
      });

      if (linkErr) {
        // Strictly revoke provisional Auth session if Diezd10 profile linking fails
        try {
          const tempClient = createUserSupabaseClient(verifyData.session.access_token);
          await tempClient?.auth.signOut();
        } catch {
          // ignore cleanup error
        }
        const mapped = mapSupabaseError(linkErr, 'No se pudo vincular tu perfil en Diezd10.');
        if (mapped.code === 'ACCOUNT_NOT_FOUND') {
          try {
            await admin.rpc('close_whatsapp_challenge', {
              p_challenge: challengeId,
              p_browser_hash: browserHash,
            });
          } catch {
            // best-effort challenge close
          }
        }
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: mapped.code === 'ACCOUNT_NOT_FOUND' ? 'rejected' : 'error',
          errorCode: mapped.code,
          detail: { step: 'complete_whatsapp_identity', intent: authIntent },
        });
        return { ok: false, status: mapped.status, code: mapped.code, message: mapped.message };
      }

      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_identity_completed',
        outcome: 'ok',
        detail: { intent: authIntent },
      });

      // 7. Verify persisted profile & WhatsApp verification state before confirming session
      const authedClient = createUserSupabaseClient(verifyData.session.access_token);
      if (!authedClient) {
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: 'PROFILE_CLIENT_FAILED',
        });
        return {
          ok: false,
          status: 500,
          code: 'PROFILE_VERIFICATION_FAILED',
          message: 'No se pudo verificar el perfil creado para esta sesión.',
        };
      }

      const [{ data: profile, error: profileErr }, { data: socialProfile, error: socialErr }] =
        await Promise.all([
          fetchMyProfileResilient(authedClient),
          authedClient
            .from('my_social_profile')
            .select(
              'id, full_name, username, whatsapp_verified_at, discover_by_phone, allow_whatsapp_contact, personal_workspace_id'
            )
            .maybeSingle(),
        ]);

      const verifiedTimestamp = socialProfile?.whatsapp_verified_at || profile?.whatsapp_verified_at;
      const resolvedUsername = socialProfile?.username || profile?.username;

      if (
        profileErr ||
        socialErr ||
        !profile ||
        !verifiedTimestamp ||
        !resolvedUsername
      ) {
        try {
          await authedClient.auth.signOut();
        } catch {
          // ignore cleanup error
        }
        await recordAuthStageEvent({
          correlationId,
          challengeId,
          stage: 'whatsapp_auth_error',
          outcome: 'error',
          errorCode: 'PROFILE_VERIFICATION_FAILED',
          detail: {
            hasProfile: Boolean(profile),
            hasSocialProfile: Boolean(socialProfile),
            hasVerifiedAt: Boolean(socialProfile?.whatsapp_verified_at),
          },
        });
        return {
          ok: false,
          status: 500,
          code: 'PROFILE_VERIFICATION_FAILED',
          message: 'Tu identidad se verificó, pero no se pudo confirmar tu perfil en Diezd10.',
        };
      }

      await recordAuthStageEvent({
        correlationId,
        challengeId,
        stage: 'whatsapp_session_established',
        outcome: 'ok',
        detail: { intent: authIntent },
      });

      return {
        ok: true,
        status: 200,
        data: {
          authIntent,
          session: {
            access_token: verifyData.session.access_token,
            refresh_token: verifyData.session.refresh_token,
            expires_in: verifyData.session.expires_in,
            expires_at: verifyData.session.expires_at,
            token_type: verifyData.session.token_type,
            user: verifyData.user,
          },
          profile,
          socialProfile,
          personalWorkspaceId: workspaceId || socialProfile?.personal_workspace_id || null,
          whatsappVerified: true,
          correlationId,
        },
      };
    };

    const flightPromise = runCompletion().finally(() => {
      inFlightWaCompletions.delete(flightKey);
    });
    inFlightWaCompletions.set(flightKey, flightPromise);

    const outcome = await flightPromise;
    if (outcome.ok) {
      sendOk(res, outcome.data, outcome.status);
    } else {
      sendError(res, outcome.status, outcome.code, outcome.message);
    }
  });

  // =========================================================================
  // AUTH: EMAIL PROFILE SYNC (Honest capability boundary, never fakes WhatsApp)
  // =========================================================================
  app.post('/api/auth/email/sync-profile', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión primero con tu correo electrónico.');
      return;
    }

    if (!authUser.emailConfirmedAt) {
      sendError(
        res,
        403,
        'EMAIL_NOT_VERIFIED',
        'Confirma tu correo electrónico antes de completar tu perfil.'
      );
      return;
    }

    const body = (req.body || {}) as { name?: string; username?: string };
    const nameCheck = sanitizeDisplayName(body.name || 'Usuario Diezd10');
    const userCheck = normalizeAndValidateUsername(body.username || '');

    if (body.username && !userCheck.valid) {
      sendError(res, 400, 'INVALID_USERNAME', userCheck.reason || 'Nombre de usuario inválido.');
      return;
    }

    // Attempt incremental migration RPC if present; otherwise read existing profile
    const { data: existingProfile } = await fetchMyProfileResilient(authUser.userClient);

    if (!existingProfile && nameCheck.valid && userCheck.valid) {
      const { error: rpcErr } = await authUser.userClient.rpc('register_email_profile', {
        p_full_name: nameCheck.name,
        p_username: userCheck.username,
      });

      if (rpcErr) {
        const mapped = mapSupabaseError(rpcErr);
        if (mapped.code === 'MIGRATION_PENDING') {
          sendOk(res, {
            authenticated: true,
            emailVerified: true,
            whatsappVerified: false,
            profileComplete: false,
            socialActionsEnabled: false,
            migrationPending: true,
            message:
              'Tu sesión con correo está activa. Las funciones sociales (colecciones y comentarios) requieren confirmar WhatsApp o aplicar la migración incremental de correo.',
          });
          return;
        }
        sendError(res, mapped.status, mapped.code, mapped.message);
        return;
      }
    }

    const [{ data: profile }, { data: socialProfile }] = await Promise.all([
      fetchMyProfileResilient(authUser.userClient),
      authUser.userClient
        .from('my_social_profile')
        .select('id, full_name, username, whatsapp_verified_at, discover_by_phone, allow_whatsapp_contact, personal_workspace_id')
        .maybeSingle(),
    ]);

    const whatsappVerified = Boolean(
      (socialProfile?.whatsapp_verified_at || profile?.whatsapp_verified_at) &&
        (socialProfile?.username || profile?.username)
    );

    sendOk(res, {
      authenticated: true,
      emailVerified: Boolean(authUser.emailConfirmedAt),
      whatsappVerified,
      profileComplete: Boolean(profile),
      socialActionsEnabled: whatsappVerified,
      profile: profile || null,
      socialProfile: socialProfile || null,
    });
  });

  // =========================================================================
  // AUTH: CURRENT SESSION INTROSPECTION
  // =========================================================================
  app.get('/api/auth/session', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendOk(res, {
        authenticated: false,
        emailVerified: false,
        whatsappVerified: false,
        profile: null,
        socialProfile: null,
        personalWorkspace: null,
      });
      return;
    }

    const [{ data: profile }, { data: socialProfile }, { data: workspace }] = await Promise.all([
      fetchMyProfileResilient(authUser.userClient),
      authUser.userClient
        .from('my_social_profile')
        .select('id, full_name, username, whatsapp_verified_at, discover_by_phone, allow_whatsapp_contact, personal_workspace_id')
        .maybeSingle(),
      authUser.userClient
        .from('my_personal_workspace')
        .select('workspace_id, plan_code, status, period_start, period_end')
        .maybeSingle(),
    ]);

    const whatsappVerified = Boolean(
      (socialProfile?.whatsapp_verified_at || profile?.whatsapp_verified_at) &&
        (socialProfile?.username || profile?.username)
    );

    sendOk(res, {
      authenticated: true,
      userId: authUser.userId,
      email: authUser.email,
      emailVerified: Boolean(authUser.emailConfirmedAt),
      whatsappVerified,
      profile: profile || null,
      socialProfile: socialProfile || null,
      personalWorkspace: workspace || null,
    });
  });

  // =========================================================================
  // DISCOVERY: CATEGORIES & CRITERIA
  // =========================================================================
  app.get('/api/categories', async (_req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Configuración de Supabase pendiente.');
      return;
    }
    const { data, error } = await admin
      .from('public_categories')
      .select('id, code, name, parent_id')
      .order('name', { ascending: true });
    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudieron cargar las categorías.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }
    sendOk(res, { categories: data || [] });
  });

  app.get('/api/criteria', async (_req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Configuración de Supabase pendiente.');
      return;
    }
    const { data, error } = await admin
      .from('public_criteria')
      .select('id, code, version, category_code, label, value_type, unit')
      .order('category_code', { ascending: true });
    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudieron cargar los criterios de accesibilidad.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }
    sendOk(res, { criteria: data || [] });
  });

  // =========================================================================
  // DISCOVERY: REAL FEED WITH 3-VIEW SERVER GATE
  // =========================================================================
  app.get('/api/feed', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      sendError(
        res,
        503,
        'SERVICE_UNAVAILABLE',
        'Falta configurar las credenciales de Supabase en el servidor para cargar el feed.'
      );
      return;
    }

    const authUser = await resolveAuthenticatedUser(req);
    const isRegistered = Boolean(authUser);

    const cursorRaw = typeof req.query.cursor === 'string' ? Number(req.query.cursor) : 0;
    const cursor = Number.isFinite(cursorRaw) && cursorRaw >= 0 ? Math.floor(cursorRaw) : 0;

    // Fetch published video rows via service_role (public_feed is revoked from anon/authenticated)
    const { data: feedRowsRaw, error: feedErr } = await admin
      .from('public_feed')
      .select(
        'content_id, place_id, title, description, language, published_at, asset_id, hosting_provider, playback_type, external_video_id, public_url, duration_seconds, width_px, height_px, last_availability_check'
      )
      .order('published_at', { ascending: false })
      .limit(50);

    if (feedErr) {
      const mapped = mapSupabaseError(feedErr, 'No se pudo consultar el feed público.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    const feedRows = (feedRowsRaw || []) as PublicFeedRow[];
    if (feedRows.length === 0) {
      sendOk(res, {
        items: [],
        total: 0,
        cursor: 0,
        emptyReason: 'NO_PUBLISHED_CONTENT',
        gate: { registered: isRegistered, used: 0, remaining: isRegistered ? null : 3, limit: 3 },
      });
      return;
    }

    // Registered users can browse full published catalog
    if (isRegistered) {
      const placeIds = Array.from(
        new Set(feedRows.map((f) => f.place_id).filter((id): id is string => Boolean(id)))
      );
      const [{ data: placesRaw }, enrich] = await Promise.all([
        placeIds.length > 0
          ? admin
              .from('public_places')
              .select(
                'id, name, description, address, postal_code, public_phone, public_website, public_whatsapp, public_hours, latitude, longitude, category_id, zone_id, area_id, country_code'
              )
              .in('id', placeIds)
          : Promise.resolve({ data: [] }),
        buildPlaceEnrichmentQueries(admin, placeIds),
      ]);

      const placesMap = new Map(((placesRaw || []) as PublicPlaceRow[]).map((p) => [p.id, p]));
      const catMap = new Map(enrich.categories.map((c) => [c.id, c]));

      const items = feedRows
        .map((feed) => {
          const place = feed.place_id ? placesMap.get(feed.place_id) : undefined;
          if (!place) return null;
          return mapPlaceAndMediaToDto({
            place,
            primaryFeed: feed,
            allFeedsForPlace: feedRows.filter((f) => f.place_id === place.id),
            category: place.category_id ? catMap.get(place.category_id) : null,
            observations: enrich.observations.filter((o) => o.place_id === place.id),
            coverage: enrich.coverages.find((c) => c.place_id === place.id) || null,
            badges: enrich.badges.filter((b) => b.place_id === place.id),
            evidences: enrich.evidences.filter((e) => e.place_id === place.id),
          });
        })
        .filter(Boolean);

      sendOk(res, {
        items,
        total: items.length,
        cursor,
        gate: { registered: true, used: 0, remaining: null },
      });
      return;
    }

    // Anonymous visitor: enforce 3-view combined gate ONLY for requested item at cursor
    const targetIndex = Math.min(cursor, feedRows.length - 1);
    const targetFeed = feedRows[targetIndex];
    let sessionHash = getOrCreateVisitorSessionHash(req, res);

    let { data: gateResult, error: gateErr } = await admin.rpc('consume_visitor_content', {
      p_session_hash: sessionHash,
      p_kind: 'content',
      p_target: targetFeed.content_id,
    });

    if (!gateErr && gateResult?.reason === 'expired') {
      sessionHash = rotateVisitorSessionHash(req, res);
      const retry = await admin.rpc('consume_visitor_content', {
        p_session_hash: sessionHash,
        p_kind: 'content',
        p_target: targetFeed.content_id,
      });
      gateResult = retry.data;
      gateErr = retry.error;
    }

    if (gateErr) {
      const mapped = mapSupabaseError(gateErr, 'No se pudo validar el acceso del visitante.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    if (!gateResult?.allowed) {
      sendError(
        res,
        403,
        'REGISTRATION_REQUIRED',
        'Regístrate para continuar descubriendo lugares.',
        {
          gate: {
            registered: false,
            allowed: false,
            reason: gateResult?.reason || 'register',
            used: Number(gateResult?.used ?? 3),
            remaining: Number(gateResult?.remaining ?? 0),
            limit: 3,
            blockedCursor: targetIndex,
            blockedContentId: targetFeed.content_id,
          },
        }
      );
      return;
    }

    const placeId = targetFeed.place_id;
    const placeRes = placeId
      ? await admin
          .from('public_places')
          .select(
            'id, name, description, address, postal_code, public_phone, public_website, public_whatsapp, public_hours, latitude, longitude, category_id, zone_id, area_id, country_code'
          )
          .eq('id', placeId)
          .maybeSingle()
      : { data: null };

    const place = placeRes.data as PublicPlaceRow | null;
    if (!place) {
      sendError(res, 404, 'NOT_AVAILABLE', 'El lugar asociado no está disponible.');
      return;
    }

    const enrich = await buildPlaceEnrichmentQueries(admin, [place.id]);
    const catMap = new Map(enrich.categories.map((c) => [c.id, c]));
    const dto = mapPlaceAndMediaToDto({
      place,
      primaryFeed: targetFeed,
      allFeedsForPlace: feedRows.filter((f) => f.place_id === place.id),
      category: place.category_id ? catMap.get(place.category_id) : null,
      observations: enrich.observations,
      coverage: enrich.coverages[0] || null,
      badges: enrich.badges,
      evidences: enrich.evidences,
    });

    sendOk(res, {
      items: [dto],
      cursor: targetIndex,
      total: feedRows.length,
      hasMore: targetIndex + 1 < feedRows.length,
      nextCursor: targetIndex + 1 < feedRows.length ? targetIndex + 1 : null,
      gate: {
        registered: false,
        allowed: true,
        used: Number(gateResult.used ?? 1),
        remaining: Number(gateResult.remaining ?? 2),
        limit: 3,
      },
    });
  });

  // =========================================================================
  // DISCOVERY: SINGLE PLACE PROFILE (+ 3-VIEW GATE IF NEW PLACE)
  // =========================================================================
  app.get('/api/places/:id', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Configuración de Supabase pendiente.');
      return;
    }

    const placeId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(placeId)) {
      sendError(res, 400, 'INVALID_PLACE_ID', 'Identificador de lugar inválido.');
      return;
    }

    const authUser = await resolveAuthenticatedUser(req);
    let gateInfo: Record<string, unknown> = {
      registered: Boolean(authUser),
      used: 0,
      remaining: authUser ? null : 3,
      limit: 3,
    };

    if (!authUser) {
      let sessionHash = getOrCreateVisitorSessionHash(req, res);
      let { data: gateResult, error: gateErr } = await admin.rpc('consume_visitor_content', {
        p_session_hash: sessionHash,
        p_kind: 'place',
        p_target: placeId,
      });
      if (!gateErr && gateResult?.reason === 'expired') {
        sessionHash = rotateVisitorSessionHash(req, res);
        const retry = await admin.rpc('consume_visitor_content', {
          p_session_hash: sessionHash,
          p_kind: 'place',
          p_target: placeId,
        });
        gateResult = retry.data;
        gateErr = retry.error;
      }
      if (gateErr) {
        const mapped = mapSupabaseError(gateErr, 'No se pudo consultar el perfil del lugar.');
        sendError(res, mapped.status, mapped.code, mapped.message);
        return;
      }
      if (!gateResult?.allowed) {
        const reason = String(gateResult?.reason || 'register');
        if (reason === 'unavailable') {
          sendError(res, 404, 'NOT_AVAILABLE', 'Este lugar aún no está publicado.');
          return;
        }
        sendError(
          res,
          403,
          'REGISTRATION_REQUIRED',
          'Regístrate para continuar descubriendo lugares.',
          {
            gate: {
              registered: false,
              allowed: false,
              reason,
              used: Number(gateResult?.used ?? 3),
              remaining: 0,
              limit: 3,
              blockedPlaceId: placeId,
            },
          }
        );
        return;
      }
      gateInfo = {
        registered: false,
        allowed: true,
        used: Number(gateResult.used ?? 1),
        remaining: Number(gateResult.remaining ?? 2),
        limit: 3,
      };
    }

    const [{ data: placeRaw, error: placeErr }, { data: feedsRaw }, enrich] = await Promise.all([
      admin
        .from('public_places')
        .select(
          'id, name, description, address, postal_code, public_phone, public_website, public_whatsapp, public_hours, latitude, longitude, category_id, zone_id, area_id, country_code'
        )
        .eq('id', placeId)
        .maybeSingle(),
      admin
        .from('public_feed')
        .select(
          'content_id, place_id, title, description, language, published_at, asset_id, hosting_provider, playback_type, external_video_id, public_url, duration_seconds, width_px, height_px, last_availability_check'
        )
        .eq('place_id', placeId)
        .order('published_at', { ascending: false }),
      buildPlaceEnrichmentQueries(admin, [placeId]),
    ]);

    if (placeErr) {
      const mapped = mapSupabaseError(placeErr, 'Error al cargar el lugar.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }
    if (!placeRaw) {
      sendError(res, 404, 'NOT_AVAILABLE', 'Este lugar no existe o aún no está publicado.');
      return;
    }

    const place = placeRaw as PublicPlaceRow;
    const feeds = (feedsRaw || []) as PublicFeedRow[];
    const catMap = new Map(enrich.categories.map((c) => [c.id, c]));

    const dto = mapPlaceAndMediaToDto({
      place,
      primaryFeed: feeds[0] || null,
      allFeedsForPlace: feeds,
      category: place.category_id ? catMap.get(place.category_id) : null,
      observations: enrich.observations,
      coverage: enrich.coverages[0] || null,
      badges: enrich.badges,
      evidences: enrich.evidences,
    });

    sendOk(res, { place: dto, gate: gateInfo });
  });

  // =========================================================================
  // DISCOVERY: ACCESSIBILITY & COMPATIBILITY
  // =========================================================================
  app.get('/api/places/:id/accessibility', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Configuración de Supabase pendiente.');
      return;
    }
    const placeId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(placeId)) {
      sendError(res, 400, 'INVALID_PLACE_ID', 'Identificador de lugar inválido.');
      return;
    }

    const enrich = await buildPlaceEnrichmentQueries(admin, [placeId]);
    sendOk(res, {
      observations: enrich.observations,
      coverage: enrich.coverages[0] || null,
      badges: enrich.badges,
      evidences: enrich.evidences,
    });
  });

  app.post('/api/places/:id/compatibility', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Configuración de Supabase pendiente.');
      return;
    }
    const placeId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(placeId)) {
      sendError(res, 400, 'INVALID_PLACE_ID', 'Identificador de lugar inválido.');
      return;
    }

    const body = (req.body || {}) as {
      requirements?: Array<{
        criterion_id: string;
        importance: 'required' | 'preferred';
        comparison: 'eq' | 'gte' | 'lte';
        desired_value: boolean | number | string;
      }>;
    };

    const requirements = Array.isArray(body.requirements) ? body.requirements.slice(0, 50) : [];
    const { data, error } = await admin.rpc('evaluate_compatibility', {
      p_place: placeId,
      p_requirements: requirements,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo evaluar la compatibilidad de este lugar.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    sendOk(res, { compatibility: data });
  });

  // =========================================================================
  // DISCOVERY: PARAMETERIZED SEARCH + OPTIONAL GEO NEARBY
  // =========================================================================
  app.get('/api/search', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      sendError(
        res,
        503,
        'SERVICE_UNAVAILABLE',
        'La búsqueda requiere configurar Supabase en el servidor.'
      );
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : '';
    const categoryLabel = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const pageRaw = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
    const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 12;
    const latRaw = typeof req.query.lat === 'string' ? Number(req.query.lat) : NaN;
    const lonRaw = typeof req.query.lon === 'string' ? Number(req.query.lon) : NaN;

    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
    const limit = Number.isFinite(limitRaw) && limitRaw >= 1 ? Math.min(30, Math.floor(limitRaw)) : 12;
    const offset = (page - 1) * limit;

    let nearbyIds: string[] | null = null;
    if (Number.isFinite(latRaw) && Number.isFinite(lonRaw)) {
      const { data: nearbyRows } = await admin.rpc('nearby_places', {
        p_lat: latRaw,
        p_lon: lonRaw,
        p_radius_m: 15000,
        p_limit: 50,
      });
      if (Array.isArray(nearbyRows)) {
        nearbyIds = nearbyRows.map((r: { place_id: string }) => r.place_id);
      }
    }

    let query = admin
      .from('public_places')
      .select(
        'id, name, description, address, postal_code, public_phone, public_website, public_whatsapp, public_hours, latitude, longitude, category_id, zone_id, area_id, country_code',
        { count: 'exact' }
      );

    if (UUID_REGEX.test(categoryId)) {
      query = query.eq('category_id', categoryId);
    }
    if (nearbyIds && nearbyIds.length > 0) {
      query = query.in('id', nearbyIds);
    }
    if (q) {
      // Strip PostgREST wildcard operators for safe parameterized .or() filtering
      const safeQ = q.replace(/[%*,()]/g, ' ').trim();
      if (safeQ) {
        query = query.or(`name.ilike.%${safeQ}%,description.ilike.%${safeQ}%,address.ilike.%${safeQ}%`);
      }
    }

    const { data: placesRaw, count, error } = await query
      .order('name', { ascending: true })
      .range(offset, offset + limit - 1);

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo completar la búsqueda.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    const places = (placesRaw || []) as PublicPlaceRow[];
    const placeIds = places.map((p) => p.id);

    const [{ data: feedsRaw }, enrich] = await Promise.all([
      placeIds.length > 0
        ? admin
            .from('public_feed')
            .select(
              'content_id, place_id, title, description, language, published_at, asset_id, hosting_provider, playback_type, external_video_id, public_url, duration_seconds, width_px, height_px, last_availability_check'
            )
            .in('place_id', placeIds)
        : Promise.resolve({ data: [] }),
      buildPlaceEnrichmentQueries(admin, placeIds),
    ]);

    const feeds = (feedsRaw || []) as PublicFeedRow[];
    const catMap = new Map(enrich.categories.map((c) => [c.id, c]));

    let results = places.map((place) => {
      const placeFeeds = feeds.filter((f) => f.place_id === place.id);
      return mapPlaceAndMediaToDto({
        place,
        primaryFeed: placeFeeds[0] || null,
        allFeedsForPlace: placeFeeds,
        category: place.category_id ? catMap.get(place.category_id) : null,
        observations: enrich.observations.filter((o) => o.place_id === place.id),
        coverage: enrich.coverages.find((c) => c.place_id === place.id) || null,
        badges: enrich.badges.filter((b) => b.place_id === place.id),
        evidences: enrich.evidences.filter((e) => e.place_id === place.id),
      });
    });

    if (categoryLabel && categoryLabel !== 'Todos') {
      results = results.filter((item) =>
        item.filterCategories.includes(categoryLabel as any)
      );
    }

    sendOk(res, {
      results,
      page,
      limit,
      total: count ?? results.length,
      hasMore: offset + results.length < (count ?? results.length),
    });
  });

  // =========================================================================
  // PERSONAL AUTHENTICATED ROUTES (/api/me/* - ALWAYS uses user JWT, NEVER service_role)
  // =========================================================================
  app.get('/api/me', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para consultar tu perfil.');
      return;
    }

    const [
      { data: profile },
      { data: socialProfile },
      { data: workspace },
      { data: orgs },
    ] = await Promise.all([
      fetchMyProfileResilient(authUser.userClient),
      authUser.userClient
        .from('my_social_profile')
        .select('id, full_name, username, whatsapp_verified_at, discover_by_phone, allow_whatsapp_contact, personal_workspace_id')
        .maybeSingle(),
      authUser.userClient
        .from('my_personal_workspace')
        .select('workspace_id, plan_code, status, period_start, period_end')
        .maybeSingle(),
      authUser.userClient
        .from('my_organizations')
        .select('id, name, role, status'),
    ]);

    sendOk(res, {
      userId: authUser.userId,
      email: authUser.email,
      emailVerified: Boolean(authUser.emailConfirmedAt),
      whatsappVerified: authUser.whatsappVerified,
      profile: profile || null,
      socialProfile: socialProfile || null,
      personalWorkspace: workspace || null,
      organizations: orgs || [],
    });
  });

  app.patch('/api/me/profile', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para actualizar tu perfil.');
      return;
    }

    const body = (req.body || {}) as {
      fullName?: string;
    };

    const patch: Record<string, string | null> = {};

    if (typeof body.fullName === 'string') {
      const check = sanitizeDisplayName(body.fullName);
      if (!check.valid) {
        sendError(res, 400, 'INVALID_NAME', check.reason || 'Nombre inválido.');
        return;
      }
      patch.full_name = check.name;
    }

    if (Object.keys(patch).length === 0) {
      sendError(res, 400, 'EMPTY_PATCH', 'No se indicaron cambios para actualizar.');
      return;
    }

    const { error } = await authUser.userClient
      .from('my_profile')
      .update(patch)
      .eq('id', authUser.userId);

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo actualizar tu perfil en este momento.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    const { data: updated } = await fetchMyProfileResilient(authUser.userClient);
    sendOk(res, { updated: true, profile: updated || null });
  });

  app.get('/api/me/preferences', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para ver tus preferencias guardadas.');
      return;
    }

    const [{ data: appSettings }, { data: profiles }, { data: requirements }] = await Promise.all([
      authUser.userClient
        .from('my_app_settings')
        .select('language, autoplay, captions, audio_description, preferred_response')
        .maybeSingle(),
      authUser.userClient
        .from('my_experience_profiles')
        .select('id, name, created_at')
        .order('created_at', { ascending: true }),
      authUser.userClient
        .from('my_requirements')
        .select('profile_id, criterion_id, importance, comparison, desired_value'),
    ]);

    sendOk(res, {
      appSettings: appSettings || null,
      experienceProfiles: profiles || [],
      requirements: requirements || [],
    });
  });

  app.put('/api/me/preferences', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para guardar tus preferencias.');
      return;
    }

    const body = (req.body || {}) as {
      appSettings?: {
        language?: string;
        autoplay?: boolean;
        captions?: boolean;
        audio_description?: boolean;
        preferred_response?: 'text' | 'audio' | 'both';
      };
      socialPrivacy?: {
        discoverByPhone: boolean;
        allowWhatsAppContact: boolean;
      };
      personalizationConsent?: {
        granted: boolean;
        policyVersion?: string;
      };
      experienceProfile?: {
        id?: string | null;
        name: string;
        requirements: Array<{
          criterion_id: string;
          importance: 'required' | 'preferred';
          comparison: 'eq' | 'gte' | 'lte';
          desired_value: boolean | number | string;
        }>;
      };
    };

    if (body.appSettings) {
      const s = body.appSettings;
      const responseMode =
        s.preferred_response === 'audio' || s.preferred_response === 'both' ? s.preferred_response : 'text';
      const { error } = await authUser.userClient.rpc('save_app_settings', {
        p_language: (s.language || 'es-MX').slice(0, 16),
        p_autoplay: Boolean(s.autoplay),
        p_captions: Boolean(s.captions),
        p_audio_description: Boolean(s.audio_description),
        p_response: responseMode,
      });
      if (error) {
        const mapped = mapSupabaseError(error, 'No se pudieron guardar los ajustes de aplicación.');
        sendError(res, mapped.status, mapped.code, mapped.message);
        return;
      }
    }

    if (body.personalizationConsent !== undefined) {
      const { error } = await authUser.userClient.rpc('record_consent', {
        p_purpose: 'personalization',
        p_version: (body.personalizationConsent.policyVersion || 'v1.2').slice(0, 50),
        p_granted: Boolean(body.personalizationConsent.granted),
      });
      if (error) {
        const mapped = mapSupabaseError(error, 'No se pudo actualizar tu consentimiento.');
        sendError(res, mapped.status, mapped.code, mapped.message);
        return;
      }
    }

    if (body.experienceProfile) {
      const { error } = await authUser.userClient.rpc('save_experience_profile', {
        p_id: body.experienceProfile.id || null,
        p_name: (body.experienceProfile.name || 'Perfil principal').slice(0, 80),
        p_requirements: Array.isArray(body.experienceProfile.requirements)
          ? body.experienceProfile.requirements
          : [],
      });
      if (error) {
        const mapped = mapSupabaseError(error, 'No se pudo guardar tu perfil de necesidades.');
        sendError(res, mapped.status, mapped.code, mapped.message);
        return;
      }
    }

    if (body.socialPrivacy) {
      const { error } = await authUser.userClient.rpc('set_social_privacy', {
        p_discover: Boolean(body.socialPrivacy.discoverByPhone),
        p_contact: Boolean(body.socialPrivacy.allowWhatsAppContact),
      });
      if (error) {
        const mapped = mapSupabaseError(error, 'No se pudo actualizar tu privacidad social.');
        sendError(res, mapped.status, mapped.code, mapped.message);
        return;
      }
    }

    sendOk(res, { saved: true });
  });

  // =========================================================================
  // PERSONAL COLLECTIONS & SAVED CARDS
  // =========================================================================
  app.get('/api/me/collections', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para consultar tus colecciones.');
      return;
    }

    const [{ data: collections, error: colErr }, { data: items, error: itemErr }] = await Promise.all([
      authUser.userClient
        .from('my_collections')
        .select('id, title, description, visibility, created_at, updated_at')
        .order('created_at', { ascending: true }),
      authUser.userClient
        .from('my_collection_items')
        .select('id, collection_id, place_id, content_id, experience_id, personal_note, sort_order, created_at, available')
        .order('sort_order', { ascending: true }),
    ]);

    if (colErr || itemErr) {
      const mapped = mapSupabaseError(colErr || itemErr, 'No se pudieron cargar tus colecciones.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    sendOk(res, {
      collections: collections || [],
      items: items || [],
    });
  });

  app.post('/api/me/collections', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para crear una colección.');
      return;
    }

    const body = (req.body || {}) as { title?: string; visibility?: 'private' | 'public' };
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const visibility = body.visibility === 'public' ? 'public' : 'private';

    if (!title) {
      sendError(res, 400, 'INVALID_TITLE', 'Ingresa un nombre para la colección.');
      return;
    }

    const { data, error } = await authUser.userClient.rpc('create_collection', {
      p_title: title,
      p_visibility: visibility,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo crear la colección.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    sendOk(res, { id: data }, 201);
  });

  app.patch('/api/me/collections/:id', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para editar la colección.');
      return;
    }
    const collectionId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(collectionId)) {
      sendError(res, 400, 'INVALID_ID', 'Colección inválida.');
      return;
    }

    const body = (req.body || {}) as {
      title?: string;
      visibility?: 'private' | 'public';
      description?: string | null;
    };

    const { error } = await authUser.userClient.rpc('update_collection', {
      p_collection: collectionId,
      p_title: String(body.title || '').trim().slice(0, 120),
      p_visibility: body.visibility === 'public' ? 'public' : 'private',
      p_description: body.description ? String(body.description).slice(0, 1000) : null,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo actualizar la colección.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }
    sendOk(res, { updated: true });
  });

  app.delete('/api/me/collections/:id', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para eliminar colecciones.');
      return;
    }
    const collectionId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(collectionId)) {
      sendError(res, 400, 'INVALID_ID', 'Colección inválida.');
      return;
    }

    const { error } = await authUser.userClient.rpc('delete_collection', {
      p_collection: collectionId,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo eliminar la colección.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }
    sendOk(res, { deleted: true });
  });

  app.post('/api/me/collections/items', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para guardar lugares o videos.');
      return;
    }

    const body = (req.body || {}) as {
      collectionId?: string;
      placeId?: string | null;
      contentId?: string | null;
      experienceId?: string | null;
      note?: string | null;
    };

    let targetCollectionId = body.collectionId && UUID_REGEX.test(body.collectionId) ? body.collectionId : null;

    // Ensure idempotent default private collection "Favoritos" when no collectionId provided
    if (!targetCollectionId) {
      const { data: cols } = await authUser.userClient
        .from('my_collections')
        .select('id, title')
        .order('created_at', { ascending: true });

      const fav = (cols || []).find((c) => c.title.toLowerCase() === 'favoritos') || (cols || [])[0];
      if (fav?.id) {
        targetCollectionId = fav.id;
      } else {
        const { data: createdId, error: createErr } = await authUser.userClient.rpc('create_collection', {
          p_title: 'Favoritos',
          p_visibility: 'private',
        });
        if (createErr || !createdId) {
          const mapped = mapSupabaseError(createErr, 'No se pudo crear tu colección de Favoritos.');
          sendError(res, mapped.status, mapped.code, mapped.message);
          return;
        }
        targetCollectionId = String(createdId);
      }
    }

    // Strictly pass ONE destination target (place OR content OR experience)
    const placeId = body.placeId && UUID_REGEX.test(body.placeId) ? body.placeId : null;
    const contentId = !placeId && body.contentId && UUID_REGEX.test(body.contentId) ? body.contentId : null;
    const experienceId =
      !placeId && !contentId && body.experienceId && UUID_REGEX.test(body.experienceId)
        ? body.experienceId
        : null;

    if (!placeId && !contentId && !experienceId) {
      sendError(res, 400, 'INVALID_TARGET', 'Debes indicar un lugar, video o experiencia válida para guardar.');
      return;
    }

    const { data: itemId, error } = await authUser.userClient.rpc('save_collection_card', {
      p_collection: targetCollectionId,
      p_place: placeId,
      p_content: contentId,
      p_experience: experienceId,
      p_note: body.note ? String(body.note).slice(0, 2000) : null,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo guardar en tu colección.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    sendOk(res, { id: itemId, collectionId: targetCollectionId }, 201);
  });

  app.patch('/api/me/collections/items/:id', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para reordenar elementos.');
      return;
    }
    const itemId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(itemId)) {
      sendError(res, 400, 'INVALID_ID', 'Elemento inválido.');
      return;
    }

    const position = Number((req.body as { position?: number })?.position ?? 0);
    const { error } = await authUser.userClient.rpc('reorder_collection_card', {
      p_item: itemId,
      p_position: Number.isFinite(position) ? Math.floor(position) : 0,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo actualizar el orden.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }
    sendOk(res, { updated: true });
  });

  app.delete('/api/me/collections/items/:id', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para quitar guardados.');
      return;
    }
    const itemId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(itemId)) {
      sendError(res, 400, 'INVALID_ID', 'Elemento inválido.');
      return;
    }

    const { error } = await authUser.userClient.rpc('remove_collection_card', {
      p_item: itemId,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo quitar el elemento guardado.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }
    sendOk(res, { deleted: true });
  });

  // =========================================================================
  // COMMUNITY COMMENTS (Read via service_role; Write strictly via User JWT)
  // =========================================================================
  app.get('/api/comments', async (req, res) => {
    const admin = getSupabaseAdmin();
    if (!admin) {
      sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Configuración de Supabase pendiente.');
      return;
    }

    const placeId = typeof req.query.placeId === 'string' ? req.query.placeId.trim() : '';
    const contentId = typeof req.query.contentId === 'string' ? req.query.contentId.trim() : '';

    if (!UUID_REGEX.test(placeId) && !UUID_REGEX.test(contentId)) {
      sendOk(res, { comments: [], myComments: [], myLikedIds: [] });
      return;
    }

    let q = admin
      .from('public_comments')
      .select('id, place_id, content_id, parent_id, body, input_method, author_label, is_merchant, created_at, edited_at, published_at, reaction_count')
      .order('created_at', { ascending: false })
      .limit(100);

    if (UUID_REGEX.test(placeId)) {
      q = q.eq('place_id', placeId);
    }
    if (UUID_REGEX.test(contentId)) {
      q = q.eq('content_id', contentId);
    }

    const { data: comments, error } = await q;
    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudieron cargar los comentarios.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    const authUser = await resolveAuthenticatedUser(req);
    let myComments: unknown[] = [];
    let myLikedIds: string[] = [];

    if (authUser) {
      const [mine, reactions] = await Promise.all([
        authUser.userClient
          .from('my_comments')
          .select('id, place_id, content_id, parent_id, body, input_method, status, revision, created_at, edited_at')
          .order('created_at', { ascending: false }),
        authUser.userClient.from('my_comment_reactions').select('comment_id'),
      ]);
      myComments = mine.data || [];
      myLikedIds = (reactions.data || []).map((r: { comment_id: string }) => r.comment_id);
    }

    sendOk(res, {
      comments: comments || [],
      myComments,
      myLikedIds,
    });
  });

  app.post('/api/comments', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para publicar un comentario.');
      return;
    }

    const body = (req.body || {}) as {
      placeId?: string;
      contentId?: string | null;
      parentId?: string | null;
      text?: string;
      inputMethod?: 'text' | 'voice';
      requestId?: string;
    };

    const placeId = typeof body.placeId === 'string' && UUID_REGEX.test(body.placeId) ? body.placeId : null;
    if (!placeId) {
      sendError(res, 400, 'INVALID_PLACE_ID', 'El comentario debe vincularse a un lugar publicado válido.');
      return;
    }

    const requestId =
      typeof body.requestId === 'string' && UUID_REGEX.test(body.requestId)
        ? body.requestId
        : crypto.randomUUID();

    const { data, error } = await authUser.userClient.rpc('create_comment', {
      p_place: placeId,
      p_body: String(body.text || '').trim().slice(0, 2000),
      p_request_id: requestId,
      p_content: body.contentId && UUID_REGEX.test(body.contentId) ? body.contentId : null,
      p_parent: body.parentId && UUID_REGEX.test(body.parentId) ? body.parentId : null,
      p_input_method: body.inputMethod === 'voice' ? 'voice' : 'text',
      p_as_merchant: null,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo enviar tu comentario.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }

    sendOk(res, { id: data, status: 'pending' }, 201);
  });

  app.post('/api/comments/:id/reaction', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para reaccionar a comentarios.');
      return;
    }
    const commentId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(commentId)) {
      sendError(res, 400, 'INVALID_ID', 'Comentario inválido.');
      return;
    }
    const liked = Boolean((req.body as { liked?: boolean })?.liked);
    const { data, error } = await authUser.userClient.rpc('set_comment_reaction', {
      p_comment: commentId,
      p_liked: liked,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo registrar tu reacción.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }
    sendOk(res, { reactionCount: Number(data ?? 0), liked });
  });

  app.post('/api/comments/:id/report', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para reportar un comentario.');
      return;
    }
    const commentId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(commentId)) {
      sendError(res, 400, 'INVALID_ID', 'Comentario inválido.');
      return;
    }
    const body = (req.body || {}) as { reason?: string; details?: string };
    const { data, error } = await authUser.userClient.rpc('report_comment', {
      p_comment: commentId,
      p_reason: body.reason || 'other',
      p_details: body.details ? String(body.details).slice(0, 500) : null,
    });

    if (error) {
      const mapped = mapSupabaseError(error, 'No se pudo registrar el reporte.');
      sendError(res, mapped.status, mapped.code, mapped.message);
      return;
    }
    sendOk(res, { reportId: data });
  });

  // =========================================================================
  // EDITORIAL VIDEO REVIEW TOOL (?test_videos=1 — Draft IDs only, ZERO DB write)
  // =========================================================================
  app.get('/api/review-videos', async (req, res) => {
    const cfg = getServerConfig();
    if (cfg.reviewAccessKey) {
      const provided = typeof req.query.key === 'string' ? req.query.key.trim() : '';
      if (provided !== cfg.reviewAccessKey) {
        sendError(
          res,
          403,
          'REVIEW_KEY_REQUIRED',
          'Esta pantalla de revisión requiere la clave privada de revisión configurada en el entorno.'
        );
        return;
      }
    }

    // Never expose internal draft tables or unpublished PII; return the 15 static YouTube test items (§26-27)
    // and optional boolean indicating whether each YouTube ID already appears in published api.public_feed.
    const admin = getSupabaseAdmin();
    const publishedSet = new Set<string>();

    if (admin) {
      try {
        const { data: pubRows } = await admin
          .from('public_feed')
          .select('external_video_id')
          .in(
            'external_video_id',
            INITIAL_REVIEW_VIDEO_CATALOG.map((item) => item.youtubeId)
          );
        for (const row of pubRows || []) {
          if (row.external_video_id) publishedSet.add(String(row.external_video_id));
        }
      } catch (err) {
        console.warn('[d10-gateway] review-videos public_feed lookup skipped:', err instanceof Error ? err.message : 'unknown_error');
      }
    }

    sendOk(res, {
      items: INITIAL_REVIEW_VIDEO_CATALOG.map((item) => ({
        ...item,
        publishedInPublicFeed: publishedSet.has(item.youtubeId),
      })),
    });
  });

  // =========================================================================
  // PRIVATE VIDEO PIPELINE (R2 + FFmpeg + Groq + OpenRouter + Supabase)
  // =========================================================================

  async function resolveVideoOwnerScope(
    authUser: NonNullable<Awaited<ReturnType<typeof resolveAuthenticatedUser>>>,
    requestedOrgId?: string | null
  ): Promise<{ organizationId: string | null; ownerScope: string; forbiddenOrg: boolean }> {
    const cleanOrg = typeof requestedOrgId === 'string' ? requestedOrgId.trim() : '';
    if (!cleanOrg) {
      return { organizationId: null, ownerScope: `user-${authUser.userId}`, forbiddenOrg: false };
    }
    if (!UUID_REGEX.test(cleanOrg)) {
      return { organizationId: null, ownerScope: `user-${authUser.userId}`, forbiddenOrg: true };
    }
    const { data: orgs, error } = await authUser.userClient
      .from('my_organizations')
      .select('id, status')
      .eq('id', cleanOrg);

    if (error || !Array.isArray(orgs) || orgs.length === 0) {
      return { organizationId: null, ownerScope: `user-${authUser.userId}`, forbiddenOrg: true };
    }
    return {
      organizationId: cleanOrg,
      ownerScope: `org-${cleanOrg}`,
      forbiddenOrg: false,
    };
  }

  app.get('/api/videos/capabilities', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para consultar las capacidades de video.');
      return;
    }
    const cfg = getServerConfig();
    const ffmpegCaps = await checkFfmpegCapabilities();
    sendOk(res, {
      ...ffmpegCaps,
      providers: privateProviderReadiness(),
      limits: {
        maxUploadMb: cfg.videoMaxUploadMb,
        maxDurationSec: cfg.videoMaxDurationSec,
      },
    });
  });

  app.post('/api/videos/upload-url', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para solicitar enlace de carga.');
      return;
    }
    if (!checkRateLimit(getClientRateKey(req, `video-upload-url:${authUser.userId}`), 15, 60_000)) {
      sendError(res, 429, 'RATE_LIMITED', 'Demasiadas solicitudes de carga. Espera un minuto.');
      return;
    }

    const readiness = privateProviderReadiness();
    if (!readiness.r2) {
      sendError(
        res,
        503,
        'R2_NOT_CONFIGURED',
        'El almacenamiento privado de video (R2) no está configurado en el Gateway.'
      );
      return;
    }

    const cfg = getServerConfig();
    const body = (req.body || {}) as {
      filename?: string;
      contentType?: string;
      sizeBytes?: number;
      organizationId?: string;
    };

    const contentType = (body.contentType || 'video/mp4').split(';')[0].trim().toLowerCase();
    if (!isValidVideoMimeType(contentType)) {
      sendError(res, 400, 'INVALID_VIDEO_TYPE', 'Formato de video no permitido. Usa MP4, MOV o WebM.');
      return;
    }

    const maxBytes = cfg.videoMaxUploadMb * 1024 * 1024;
    if (typeof body.sizeBytes !== 'number' || !Number.isFinite(body.sizeBytes) || body.sizeBytes <= 0 || body.sizeBytes > maxBytes) {
      sendError(
        res,
        400,
        'INVALID_VIDEO_SIZE',
        `El tamaño del video debe ser mayor a 0 y menor o igual a ${cfg.videoMaxUploadMb} MB.`
      );
      return;
    }

    const scope = await resolveVideoOwnerScope(authUser, body.organizationId);
    if (scope.forbiddenOrg) {
      sendError(res, 403, 'FORBIDDEN_ORGANIZATION', 'No tienes acceso a la organización indicada.');
      return;
    }

    const jobId = crypto.randomUUID();
    const sanitized = sanitizeUploadFilename(body.filename || 'video.mp4');
    const r2Key = `originals/${scope.ownerScope}/${jobId}/${sanitized.filename}`;

    const signed = createR2PresignedUrl({
      method: 'PUT',
      bucket: 'originals',
      key: r2Key,
      contentType,
      expiresInSeconds: 300,
    });

    sendOk(res, {
      jobId,
      r2Key,
      uploadUrl: signed.url,
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
      },
      expiresInSeconds: signed.expiresInSeconds,
      expiresAt: signed.expiresAt,
    });
  });

  app.post(
    '/api/videos/upload-direct',
    express.raw({
      type: ['video/*', 'application/octet-stream'],
      limit: `${getServerConfig().videoMaxUploadMb + 5}mb`,
    }),
    async (req, res) => {
      const authUser = await resolveAuthenticatedUser(req);
      if (!authUser) {
        sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para subir y procesar videos.');
        return;
      }
      if (!checkRateLimit(getClientRateKey(req, `video-upload-direct:${authUser.userId}`), 6, 60_000)) {
        sendError(res, 429, 'RATE_LIMITED', 'Límite de subidas alcanzado. Espera un momento.');
        return;
      }

      const cfg = getServerConfig();
      const maxBytes = cfg.videoMaxUploadMb * 1024 * 1024;
      const contentType = String(req.headers['content-type'] || 'video/mp4')
        .split(';')[0]
        .trim()
        .toLowerCase();

      if (!isValidVideoMimeType(contentType)) {
        sendError(res, 400, 'INVALID_VIDEO_TYPE', 'Tipo MIME de video no soportado.');
        return;
      }

      if (!Buffer.isBuffer(req.body) || req.body.byteLength === 0) {
        sendError(res, 400, 'EMPTY_UPLOAD', 'No se recibieron bytes de video en la solicitud.');
        return;
      }

      if (req.body.byteLength > maxBytes) {
        sendError(
          res,
          413,
          'VIDEO_TOO_LARGE',
          `El video excede el límite permitido de ${cfg.videoMaxUploadMb} MB.`
        );
        return;
      }

      const orgHeader = typeof req.headers['x-organization-id'] === 'string' ? req.headers['x-organization-id'] : '';
      const scope = await resolveVideoOwnerScope(authUser, orgHeader);
      if (scope.forbiddenOrg) {
        sendError(res, 403, 'FORBIDDEN_ORGANIZATION', 'No tienes acceso a la organización indicada.');
        return;
      }

      const rawFilename =
        typeof req.headers['x-video-filename'] === 'string' ? req.headers['x-video-filename'] : 'video.mp4';
      const sanitized = sanitizeUploadFilename(rawFilename);
      const rawTitle =
        typeof req.headers['x-video-title'] === 'string' ? req.headers['x-video-title'] : sanitized.filename;
      const rawCity =
        typeof req.headers['x-video-city'] === 'string' ? req.headers['x-video-city'] : '';
      const rawPlaceId =
        typeof req.headers['x-place-id'] === 'string' ? req.headers['x-place-id'].trim() : '';

      if (rawPlaceId && !UUID_REGEX.test(rawPlaceId)) {
        sendError(res, 400, 'INVALID_PLACE_ID', 'El identificador de lugar es inválido.');
        return;
      }

      const runPipeline = String(req.headers['x-run-pipeline'] || '').toLowerCase() === 'true';

      if (!runPipeline) {
        if (!privateProviderReadiness().r2) {
          sendError(res, 503, 'R2_NOT_CONFIGURED', 'R2 no está configurado para guardar el original.');
          return;
        }
        const jobId = crypto.randomUUID();
        const r2Key = `originals/${scope.ownerScope}/${jobId}/${sanitized.filename}`;
        await r2Object('PUT', 'originals', r2Key, new Uint8Array(req.body), contentType);
        sendOk(res, { jobId, r2Key, sizeBytes: req.body.byteLength }, 201);
        return;
      }

      try {
        const job = await runVideoPipelineJob({
          userId: authUser.userId,
          organizationId: scope.organizationId,
          ownerScope: scope.ownerScope,
          placeId: rawPlaceId || null,
          title: rawTitle,
          cityHint: rawCity,
          sourceType: 'upload',
          uploadedBuffer: new Uint8Array(req.body),
          uploadedContentType: contentType,
          uploadedFilename: sanitized.filename,
        });
        sendOk(res, { job }, 201);
      } catch (err) {
        const safeMsg = redactSecrets(
          err instanceof Error ? err.message : 'No se pudo procesar el video.'
        );
        sendError(res, 502, 'VIDEO_PIPELINE_FAILED', safeMsg);
      }
    }
  );

  app.post('/api/videos/jobs', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para procesar un video.');
      return;
    }
    if (!checkRateLimit(getClientRateKey(req, `video-jobs:${authUser.userId}`), 8, 60_000)) {
      sendError(res, 429, 'RATE_LIMITED', 'Demasiados trabajos de video. Espera un momento.');
      return;
    }

    const body = (req.body || {}) as {
      sourceType?: 'r2' | 'url';
      r2Key?: string;
      videoUrl?: string;
      title?: string;
      cityHint?: string;
      placeId?: string;
      organizationId?: string;
      additionalInstructions?: string;
      allowOpenAiFallback?: boolean;
    };

    if (body.sourceType !== 'r2' && body.sourceType !== 'url') {
      sendError(res, 400, 'INVALID_SOURCE_TYPE', 'sourceType debe ser "r2" o "url".');
      return;
    }

    if (body.placeId && !UUID_REGEX.test(body.placeId)) {
      sendError(res, 400, 'INVALID_PLACE_ID', 'El identificador del lugar no es un UUID válido.');
      return;
    }

    const scope = await resolveVideoOwnerScope(authUser, body.organizationId);
    if (scope.forbiddenOrg) {
      sendError(res, 403, 'FORBIDDEN_ORGANIZATION', 'No perteneces a la organización especificada.');
      return;
    }

    if (body.sourceType === 'r2') {
      const cleanKey = (body.r2Key || '').trim();
      if (!cleanKey.startsWith(`originals/${scope.ownerScope}/`)) {
        sendError(
          res,
          403,
          'FORBIDDEN_R2_KEY',
          'La clave de almacenamiento no pertenece al espacio de trabajo autorizado.'
        );
        return;
      }
    }

    try {
      const job = await runVideoPipelineJob({
        userId: authUser.userId,
        organizationId: scope.organizationId,
        ownerScope: scope.ownerScope,
        placeId: body.placeId || null,
        title: body.title,
        cityHint: body.cityHint,
        additionalInstructions: body.additionalInstructions,
        sourceType: body.sourceType,
        r2Key: body.r2Key?.trim(),
        videoUrl: body.videoUrl?.trim(),
        allowOpenAiFallback: Boolean(body.allowOpenAiFallback),
      });
      sendOk(res, { job }, 201);
    } catch (err) {
      const safeMsg = redactSecrets(
        err instanceof Error ? err.message : 'No se pudo completar el procesamiento de video.'
      );
      sendError(res, 502, 'VIDEO_PIPELINE_FAILED', safeMsg);
    }
  });

  app.get('/api/videos/jobs', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para consultar tus trabajos de video.');
      return;
    }
    const jobs = listVideoJobsForUser(authUser.userId);
    sendOk(res, { jobs });
  });

  app.get('/api/videos/jobs/:id', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para consultar este trabajo.');
      return;
    }
    const jobId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(jobId)) {
      sendError(res, 400, 'INVALID_JOB_ID', 'Identificador de trabajo inválido.');
      return;
    }

    const job = getVideoJobById(jobId);
    if (!job || job.userId !== authUser.userId) {
      sendError(res, 404, 'VIDEO_JOB_NOT_FOUND', 'Trabajo de video no encontrado.');
      return;
    }

    if (job.processedR2Key && privateProviderReadiness().r2) {
      const refreshed = createR2PresignedUrl({
        method: 'GET',
        bucket: 'processed',
        key: job.processedR2Key,
        expiresInSeconds: 300,
      });
      job.processedSignedUrl = refreshed.url;
      job.processedSignedUrlExpiresAt = refreshed.expiresAt;
    }

    sendOk(res, { job });
  });

  app.get('/api/videos/signed-url', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para obtener un enlace firmado.');
      return;
    }
    if (!privateProviderReadiness().r2) {
      sendError(res, 503, 'R2_NOT_CONFIGURED', 'R2 no está configurado en el servidor.');
      return;
    }

    const bucket = req.query.bucket === 'originals' ? 'originals' : req.query.bucket === 'processed' ? 'processed' : null;
    const key = typeof req.query.key === 'string' ? req.query.key.trim() : '';
    const orgId = typeof req.query.organizationId === 'string' ? req.query.organizationId.trim() : '';
    if (!bucket || !key) {
      sendError(res, 400, 'INVALID_SIGNED_URL_QUERY', 'Se requieren bucket y key.');
      return;
    }

    const scope = await resolveVideoOwnerScope(authUser, orgId);
    if (scope.forbiddenOrg) {
      sendError(res, 403, 'FORBIDDEN_ORGANIZATION', 'No tienes acceso a la organización.');
      return;
    }

    if (!key.startsWith(`${bucket}/${scope.ownerScope}/`)) {
      sendError(res, 403, 'FORBIDDEN_R2_KEY', 'No tienes permiso para acceder a este objeto.');
      return;
    }

    try {
      const signed = createR2PresignedUrl({
        method: 'GET',
        bucket,
        key,
        expiresInSeconds: 300,
      });
      sendOk(res, signed);
    } catch (err) {
      sendError(
        res,
        400,
        'SIGNED_URL_ERROR',
        redactSecrets(err instanceof Error ? err.message : 'No se pudo generar enlace firmado.')
      );
    }
  });

  app.delete('/api/videos/jobs/:id', async (req, res) => {
    const authUser = await resolveAuthenticatedUser(req);
    if (!authUser) {
      sendError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión para eliminar recursos de video.');
      return;
    }
    const jobId = String(req.params.id || '').trim();
    if (!UUID_REGEX.test(jobId)) {
      sendError(res, 400, 'INVALID_JOB_ID', 'Identificador de trabajo inválido.');
      return;
    }

    const job = getVideoJobById(jobId);
    if (!job || job.userId !== authUser.userId) {
      sendError(res, 404, 'VIDEO_JOB_NOT_FOUND', 'Trabajo de video no encontrado.');
      return;
    }

    if (privateProviderReadiness().r2) {
      if (job.originalR2Key) {
        await r2Object('DELETE', 'originals', job.originalR2Key).catch(() => null);
      }
      if (job.processedR2Key) {
        await r2Object('DELETE', 'processed', job.processedR2Key).catch(() => null);
      }
    }

    sendOk(res, { deleted: true, jobId });
  });
  // =========================================================================
  // RAG DIEZD10: HYBRID QUERY ENGINE (Supabase Rag 10 + OpenRouter grounding)
  // =========================================================================
  app.post('/api/rag/query', async (req, res) => {
    const rateKey = getClientRateKey(req, 'rag-query');
    if (!checkRateLimit(rateKey, 30, 60_000)) {
      sendError(res, 429, 'RATE_LIMITED', 'Demasiadas consultas al asistente. Espera un momento.');
      return;
    }

    const body = (req.body || {}) as { query?: string; placeId?: string; limit?: number };
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 500) : '';
    if (!query) {
      sendError(res, 400, 'INVALID_QUERY', 'Escribe una pregunta sobre accesibilidad o lugares en Diezd10.');
      return;
    }

    const authUser = await resolveAuthenticatedUser(req);
    const admin = getSupabaseAdmin();
    const limit = typeof body.limit === 'number' && Number.isFinite(body.limit) ? Math.min(8, Math.max(1, Math.floor(body.limit))) : 5;

    let cards: Array<Record<string, unknown>> = [];
    let mode = 'lexical_public';

    const dsn = firstEnv('D10_INTEGRATION_DATABASE_URL');
    if (authUser && dsn) {
      try {
        const ragPool = createIntegrationPool(dsn);
        cards = (await discover(ragPool, authUser.userId, 'web', { query })) as Array<Record<string, unknown>>;
        mode = firstEnv('OPENAI_API_KEY', 'D10_KNOW03_OPENAI_KEY') ? 'hybrid_know04' : 'lexical_know04';
        await ragPool.end().catch(() => {});
      } catch {
        // Fall through to Supabase verified public catalog search if integration DB / consent is unavailable
      }
    }

    if (cards.length === 0 && admin) {
      const tokens = query
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3)
        .slice(0, 5);
      const { data: placesData } = await admin
        .from('public_places')
        .select('id, name, description, address, category_id')
        .limit(40);
      const placeList = (placesData || []) as PublicPlaceRow[];
      const matched = placeList
        .filter((p) => {
          if (body.placeId && UUID_REGEX.test(body.placeId) && p.id === body.placeId) return true;
          if (tokens.length === 0) return true;
          const hay = `${p.name} ${p.description || ''} ${p.address || ''}`.toLowerCase();
          return tokens.some((t) => hay.includes(t));
        })
        .slice(0, limit);

      const matchedIds = matched.map((m) => m.id);
      const enrich = await buildPlaceEnrichmentQueries(admin, matchedIds);
      const catMap = new Map(enrich.categories.map((c) => [c.id, c]));

      cards = matched.map((p) => {
        const obs = enrich.observations.filter((o) => o.place_id === p.id);
        const cov = enrich.coverages.find((c) => c.place_id === p.id);
        return {
          placeId: p.id,
          name: p.name,
          category: (p.category_id && catMap.get(p.category_id)?.name) || 'Lugar',
          address: p.address || '',
          description: p.description || '',
          coveragePercent: cov?.evidence_coverage_percent ?? null,
          observations: obs.slice(0, 6).map((o) => ({
            code: o.code,
            label: o.label,
            value: o.observed_value,
            summary: o.public_summary,
            status: o.verification_status,
          })),
        };
      });
    }

    let answer = '';
    const hasOpenRouter = Boolean(firstEnv('OPENROUTER_API_KEY', 'D10_OPENROUTER_KEY'));
    if (hasOpenRouter && cards.length > 0) {
      try {
        const completion = await openRouterChat(
          [
            {
              role: 'system',
              content:
                'Eres el asistente de accesibilidad de Diezd10. Responde en español de forma clara y honesta usando ÚNICAMENTE los datos verificados en el contexto. No inventes características no documentadas; distingue ausencia de datos de incompatibilidad.',
            },
            {
              role: 'user',
              content: JSON.stringify({ query, places: cards }),
            },
          ],
          firstEnv('D10_OPENROUTER_MODEL') || 'google/gemini-2.5-flash',
          { temperature: 0.2, maxTokens: 500 }
        );
        const choices = Array.isArray(completion.choices) ? completion.choices : [];
        const textOut = (choices[0] as { message?: { content?: unknown } } | undefined)?.message?.content;
        if (typeof textOut === 'string' && textOut.trim()) {
          answer = textOut.trim();
        }
      } catch {
        // Safe non-LLM summary fallback below
      }
    }

    if (!answer) {
      answer =
        cards.length > 0
          ? `Encontré ${cards.length} ${cards.length === 1 ? 'lugar verificado' : 'lugares verificados'} en Diezd10 para "${query}". Revisa los atributos documentados y evita asumir datos faltantes.`
          : admin
            ? `No encontré coincidencias publicadas en Diezd10 para "${query}". Prueba con otra ciudad, categoría o necesidad de accesibilidad.`
            : 'El catálogo de Diezd10 aún está cargando la conexión al servidor. Intenta nuevamente en unos segundos.';
    }

    sendOk(res, {
      query,
      mode,
      answer,
      cards,
      authenticated: Boolean(authUser),
    });
  });

  app.use('/api/admin', createAdminRouter(resolveAuthenticatedUser));
  app.use('/api/internal/pub02', createPub02Router(async req => (await resolveAuthenticatedUser(req))?.userId ?? null));
  app.use('/api/integration', createIntegrationRouter(resolveAuthenticatedUser));

  // Catch unknown /api routes cleanly as JSON (never fall through to HTML index)
  app.use('/api', (_req, res) => {
    sendError(res, 404, 'ENDPOINT_NOT_FOUND', 'Ruta del Gateway no encontrada.');
  });

  // Global Express 5 JSON error handler (prevents uncaught async rejections from crashing serverless runtime)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      return;
    }

    const errObj = err as { status?: number; type?: string; name?: string; message?: string } | null;
    if (errObj?.type === 'entity.parse.failed' || (err instanceof SyntaxError && errObj?.status === 400)) {
      sendError(res, 400, 'INVALID_JSON', 'El cuerpo JSON de la solicitud es inválido.');
      return;
    }

    console.error('[d10-gateway] Unhandled route error:', {
      method: req.method,
      path: req.path,
      errorName: errObj?.name || 'Error',
      message: errObj?.message || 'Unexpected error',
    });

    sendError(
      res,
      500,
      'INTERNAL_ERROR',
      'Ocurrió un error interno al procesar la solicitud en el Gateway.'
    );
  });

  return app;
}

