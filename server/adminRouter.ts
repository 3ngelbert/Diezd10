import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import type { Pool } from 'pg';
import { getServiceReadiness } from './config.js';
import { createIntegrationPool } from './integrationDb.js';
import { firstEnv, openAiEmbedTexts, redactSecrets } from './privateProviders.js';
import { parseEditorialActivation, RAG_DIMENSIONS, RAG_MODEL } from './ragContracts.js';
import { checkRateLimit } from './security.js';
import { createUserSupabaseClient, getSupabaseAdmin } from './supabaseAdmin.js';
import { listVideoJobsForUser } from './videoPipeline.js';

export type ResolvedAuthActor = {
  token: string;
  userId: string;
  email: string | null;
  emailConfirmedAt: string | null;
  phone: string | null;
  phoneConfirmedAt: string | null;
  userClient: NonNullable<ReturnType<typeof createUserSupabaseClient>>;
  whatsappVerified: boolean;
};

export type ResolveAuthFn = (req: Request) => Promise<ResolvedAuthActor | null>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let sharedPool: Pool | null = null;

function getAdminIntegrationPool(): Pool | null {
  const dsn = firstEnv('D10_INTEGRATION_DATABASE_URL');
  if (!dsn) return null;
  if (!sharedPool) {
    sharedPool = createIntegrationPool(dsn);
  }
  return sharedPool;
}

function parseCsvIds(raw: string): Set<string> {
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => UUID_RE.test(s))
  );
}

function parseCsvEmails(raw: string): Set<string> {
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes('@'))
  );
}

export async function isSuperAdminUser(actor: Pick<ResolvedAuthActor, 'userId' | 'email' | 'emailConfirmedAt'>): Promise<boolean> {
  const allowedIds = parseCsvIds(
    [
      firstEnv('D10_SUPERADMIN_USER_IDS'),
      firstEnv('D10_ADMIN_USER_IDS'),
      firstEnv('D10_INTEGRATION_OPERATOR_IDS'),
    ]
      .filter(Boolean)
      .join(',')
  );

  if (allowedIds.has(actor.userId.toLowerCase())) {
    return true;
  }

  const allowedEmails = parseCsvEmails(firstEnv('D10_SUPERADMIN_EMAILS', 'D10_ADMIN_EMAILS'));
  if (actor.emailConfirmedAt && actor.email && allowedEmails.has(actor.email.trim().toLowerCase())) {
    return true;
  }

  const pool = getAdminIntegrationPool();
  if (pool) {
    try {
      const q = await pool.query(
        `SELECT 1 FROM private.d10_superadmins WHERE user_id = $1 AND active = true LIMIT 1`,
        [actor.userId]
      );
      if (q.rowCount && q.rowCount > 0) return true;
    } catch {
      // Table may not be migrated yet; fail closed unless RPC confirms
    }
  }

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin.rpc('is_superadmin', { p_user_id: actor.userId });
      if (!error && data === true) return true;
    } catch {
      // RPC optional until SQL 11 is applied
    }
  }

  return false;
}

function sendOk(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ ok: true, data });
}

function sendErr(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ ok: false, error: { code, message } });
}

function validateYouTubeUrl(rawUrl: string): { youtubeId: string; canonicalUrl: string } {
  const parsed = new URL(rawUrl.trim());
  if (
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    parsed.port ||
    !['www.youtube.com', 'youtube.com', 'm.youtube.com', 'youtu.be'].includes(parsed.hostname)
  ) {
    throw new Error('URL de YouTube inválida.');
  }
  const id =
    parsed.hostname === 'youtu.be'
      ? parsed.pathname.slice(1)
      : parsed.pathname.startsWith('/shorts/')
        ? parsed.pathname.slice(8)
        : parsed.searchParams.get('v');
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) {
    throw new Error('El identificador del video de YouTube debe tener 11 caracteres.');
  }
  return { youtubeId: id, canonicalUrl: `https://www.youtube.com/shorts/${id}` };
}

export function createAdminRouter(resolveAuthenticatedUser: ResolveAuthFn): express.Router {
  const router = express.Router();

  async function requireSuperAdmin(req: Request): Promise<ResolvedAuthActor | null> {
    return resolveAuthenticatedUser(req);
  }

  const withSuperAdmin =
    (handler: (req: Request, res: Response, actor: ResolvedAuthActor) => Promise<void>) =>
    async (req: Request, res: Response) => {
      try {
        const actor = await requireSuperAdmin(req);
        if (!actor) {
          sendErr(res, 401, 'UNAUTHENTICATED', 'Debes iniciar sesión para acceder al panel administrativo.');
          return;
        }
        if (!checkRateLimit(`admin:${actor.userId}`, 90, 60_000)) {
          sendErr(res, 429, 'RATE_LIMITED', 'Demasiadas solicitudes administrativas. Espera unos segundos.');
          return;
        }
        const okRole = await isSuperAdminUser(actor);
        if (!okRole) {
          sendErr(
            res,
            403,
            'SUPERADMIN_REQUIRED',
            'Acceso denegado: esta cuenta no tiene permisos de superadministrador.'
          );
          return;
        }
        await handler(req, res, actor);
      } catch (err) {
        sendErr(
          res,
          500,
          'ADMIN_ERROR',
          redactSecrets(err instanceof Error ? err.message : 'Error interno en D10 Admin.')
        );
      }
    };

  router.get(
    '/session',
    withSuperAdmin(async (_req, res, actor) => {
      sendOk(res, {
        isSuperAdmin: true,
        role: 'superadmin',
        userId: actor.userId,
        email: actor.email,
        whatsappVerified: actor.whatsappVerified,
      });
    })
  );

  router.get(
    '/overview',
    withSuperAdmin(async (_req, res, actor) => {
      const admin = getSupabaseAdmin();
      const pool = getAdminIntegrationPool();
      const readiness = getServiceReadiness();

      let publishedPlaces = 0;
      let publishedFeedItems = 0;
      let authUsersCount = 0;
      let organizationsCount = 0;
      let knowledgeSourcesCount = 0;
      let pendingJobsCount = 0;
      let draftContentCount = 0;

      if (admin) {
        const [placesRes, feedRes, usersRes] = await Promise.all([
          admin.from('public_places').select('id', { count: 'exact', head: true }),
          admin.from('public_feed').select('content_id', { count: 'exact', head: true }),
          admin.auth.admin.listUsers({ page: 1, perPage: 1 }).catch(() => ({ data: null })),
        ]);
        publishedPlaces = placesRes.count ?? 0;
        publishedFeedItems = feedRes.count ?? 0;
        const usersPayload = usersRes?.data as { total?: number; users?: unknown[] } | null;
        authUsersCount =
          typeof usersPayload?.total === 'number'
            ? usersPayload.total
            : Array.isArray(usersPayload?.users)
              ? usersPayload.users.length
              : 0;
      }

      if (pool) {
        try {
          const stats = await pool.query(`
            SELECT
              (SELECT count(*)::int FROM core.organizations WHERE status = 'active') AS orgs,
              (SELECT count(*)::int FROM knowledge.sources) AS sources,
              (SELECT count(*)::int FROM content.content_items WHERE status IN ('draft', 'in_review')) AS drafts,
              (SELECT count(*)::int FROM private.d10_preview_jobs WHERE status IN ('queued', 'running', 'review_required')) AS pending_jobs
          `);
          const row = stats.rows[0] || {};
          organizationsCount = Number(row.orgs || 0);
          knowledgeSourcesCount = Number(row.sources || 0);
          draftContentCount = Number(row.drafts || 0);
          pendingJobsCount = Number(row.pending_jobs || 0);
        } catch {
          // Safe partial fallback if integration DB lacks optional tables
        }
      }

      sendOk(res, {
        actor: { userId: actor.userId, email: actor.email },
        metrics: {
          publishedPlaces,
          publishedFeedItems,
          authUsersCount,
          organizationsCount,
          knowledgeSourcesCount,
          draftContentCount,
          pendingJobsCount,
        },
        readiness,
        integrationDbConnected: Boolean(pool),
      });
    })
  );

  router.get(
    '/users',
    withSuperAdmin(async (req, res) => {
      const admin = getSupabaseAdmin();
      if (!admin) {
        sendOk(res, { users: [], sourceStatus: 'supabase_unconfigured' });
        return;
      }
      const query = String(req.query.q || '').trim().toLowerCase();
      const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
      if (error) {
        sendErr(res, 502, 'ADMIN_USERS_ERROR', redactSecrets(error.message));
        return;
      }

      const pool = getAdminIntegrationPool();
      const profileById = new Map<string, { full_name?: string; whatsapp_e164?: string; username?: string }>();
      if (pool) {
        try {
          const pRes = await pool.query(
            `SELECT p.id, p.full_name, p.whatsapp_e164, s.username
             FROM core.profiles p
             LEFT JOIN core.social_profiles s ON s.id = p.id
             LIMIT 200`
          );
          for (const row of pRes.rows) {
            profileById.set(String(row.id), row);
          }
        } catch {
          // Optional enrichment
        }
      }

      const users = (data?.users || [])
        .map((u) => {
          const prof = profileById.get(u.id);
          return {
            id: u.id,
            email: u.email || null,
            phone: prof?.whatsapp_e164 || u.phone || null,
            fullName:
              prof?.full_name ||
              (typeof u.user_metadata?.full_name === 'string' ? u.user_metadata.full_name : '') ||
              'Usuario',
            username:
              prof?.username ||
              (typeof u.user_metadata?.username === 'string' ? u.user_metadata.username : null),
            createdAt: u.created_at,
            lastSignInAt: u.last_sign_in_at || null,
            emailConfirmed: Boolean(u.email_confirmed_at),
            phoneConfirmed: Boolean(u.phone_confirmed_at),
          };
        })
        .filter((u) =>
          !query
            ? true
            : [u.fullName, u.email || '', u.phone || '', u.username || '', u.id]
                .join(' ')
                .toLowerCase()
                .includes(query)
        );

      sendOk(res, { users, total: users.length });
    })
  );

  router.get(
    '/businesses',
    withSuperAdmin(async (_req, res) => {
      const pool = getAdminIntegrationPool();
      if (!pool) {
        sendOk(res, { organizations: [], sourceStatus: 'integration_db_unconfigured' });
        return;
      }

      const q = await pool.query(`
        SELECT o.id, o.name, o.slug, o.tenant_kind, o.status, o.created_at,
          p.code AS plan_code, p.name AS plan_name, s.status AS subscription_status,
          (SELECT count(*)::int FROM core.organization_members m WHERE m.organization_id = o.id AND m.status = 'active') AS members_count,
          (SELECT count(*)::int FROM content.content_items c WHERE c.organization_id = o.id) AS content_count
        FROM core.organizations o
        LEFT JOIN commerce.subscriptions s ON s.organization_id = o.id AND s.status = 'active'
        LEFT JOIN commerce.plans p ON p.id = s.plan_id
        ORDER BY o.created_at DESC
        LIMIT 100
      `);
      sendOk(res, { organizations: q.rows });
    })
  );

  router.get(
    '/places',
    withSuperAdmin(async (req, res) => {
      const admin = getSupabaseAdmin();
      if (!admin) {
        sendOk(res, { places: [], sourceStatus: 'supabase_unconfigured' });
        return;
      }
      const query = String(req.query.q || '').trim().toLowerCase();
      const [placesRes, covRes, catRes] = await Promise.all([
        admin
          .from('public_places')
          .select('id, name, description, address, public_phone, category_id, country_code')
          .limit(150),
        admin
          .from('public_accessibility_coverage')
          .select('place_id, applicable_count, evidence_count, evidence_coverage_percent'),
        admin.from('public_categories').select('id, name, code'),
      ]);

      const covMap = new Map((covRes.data || []).map((c: any) => [c.place_id, c]));
      const catMap = new Map((catRes.data || []).map((c: any) => [c.id, c]));

      const places = (placesRes.data || [])
        .map((p: any) => ({
          ...p,
          categoryName: catMap.get(p.category_id)?.name || 'Lugares',
          coverage: covMap.get(p.id) || null,
        }))
        .filter((p: any) =>
          !query
            ? true
            : `${p.name || ''} ${p.address || ''} ${p.categoryName || ''}`.toLowerCase().includes(query)
        );

      sendOk(res, { places });
    })
  );

  router.get(
    '/content',
    withSuperAdmin(async (_req, res) => {
      const admin = getSupabaseAdmin();
      const pool = getAdminIntegrationPool();
      const items: unknown[] = [];

      if (pool) {
        try {
          const q = await pool.query(`
            SELECT c.id, c.organization_id, c.place_id, c.kind, c.title, c.description,
              c.status, c.visibility, c.rights_status, c.published_at, c.created_at, c.updated_at,
              (SELECT a.hosting_provider FROM content.media_assets a WHERE a.content_id = c.id ORDER BY a.created_at DESC LIMIT 1) AS hosting_provider,
              (SELECT a.external_video_id FROM content.media_assets a WHERE a.content_id = c.id ORDER BY a.created_at DESC LIMIT 1) AS external_video_id
            FROM content.content_items c
            ORDER BY c.updated_at DESC
            LIMIT 100
          `);
          items.push(...q.rows);
        } catch {
          // fallback below
        }
      }

      if (items.length === 0 && admin) {
        const { data } = await admin
          .from('public_feed')
          .select('content_id, place_id, title, description, language, published_at, hosting_provider, external_video_id')
          .order('published_at', { ascending: false })
          .limit(80);
        for (const row of data || []) {
          items.push({
            id: row.content_id,
            place_id: row.place_id,
            kind: 'video',
            title: row.title,
            description: row.description,
            status: 'published',
            visibility: 'public',
            rights_status: 'authorized',
            published_at: row.published_at,
            hosting_provider: row.hosting_provider,
            external_video_id: row.external_video_id,
          });
        }
      }

      sendOk(res, { items });
    })
  );

  router.post(
    '/content/:id/review',
    withSuperAdmin(async (req, res, actor) => {
      const contentId = String(req.params.id || '').trim();
      if (!UUID_RE.test(contentId)) {
        sendErr(res, 400, 'INVALID_CONTENT_ID', 'Identificador de contenido inválido.');
        return;
      }

      const body = (req.body || {}) as { decision?: string; notes?: string };
      const decision = typeof body.decision === 'string' ? body.decision.trim().toLowerCase() : '';
      if (!['approve', 'publish', 'reject', 'draft'].includes(decision)) {
        sendErr(res, 400, 'INVALID_DECISION', 'Decisión editorial inválida (approve, publish, reject, draft).');
        return;
      }

      const targetStatus =
        decision === 'publish' || decision === 'approve'
          ? 'published'
          : decision === 'reject'
            ? 'rejected'
            : 'draft';
      const targetVisibility = targetStatus === 'published' ? 'public' : 'private';

      const admin = getSupabaseAdmin();
      if (admin) {
        const { data, error } = await admin.rpc('admin_review_content', {
          p_actor_id: actor.userId,
          p_content_id: contentId,
          p_status: targetStatus,
          p_visibility: targetVisibility,
          p_notes: typeof body.notes === 'string' ? body.notes.slice(0, 500) : null,
        });
        if (!error && data) {
          sendOk(res, { contentId, status: targetStatus, visibility: targetVisibility, result: data });
          return;
        }
      }

      const pool = getAdminIntegrationPool();
      if (!pool) {
        sendErr(res, 503, 'REVIEW_DB_UNCONFIGURED', 'Falta aplicar SQL 11 o configurar la base privada para editar estados.');
        return;
      }

      const updated = await pool.query(
        `UPDATE content.content_items
         SET status = $2,
             visibility = $3,
             published_at = CASE WHEN $2 = 'published' THEN coalesce(published_at, now()) ELSE published_at END,
             updated_at = now()
         WHERE id = $1
         RETURNING id, status, visibility, published_at`,
        [contentId, targetStatus, targetVisibility]
      );

      if (!updated.rowCount) {
        sendErr(res, 404, 'CONTENT_NOT_FOUND', 'No se encontró el registro de contenido.');
        return;
      }

      sendOk(res, { item: updated.rows[0] });
    })
  );

  router.post(
    '/imports',
    withSuperAdmin(async (req, res, actor) => {
      const body = (req.body || {}) as { youtubeUrl?: string; city?: string; requestId?: string };
      let parsed: { youtubeId: string; canonicalUrl: string };
      try {
        parsed = validateYouTubeUrl(String(body.youtubeUrl || ''));
      } catch (err) {
        sendErr(res, 400, 'INVALID_YOUTUBE_URL', err instanceof Error ? err.message : 'URL inválida.');
        return;
      }
      const city = String(body.city || '').trim().slice(0, 120);
      if (!city) {
        sendErr(res, 400, 'CITY_REQUIRED', 'Indica la ciudad de referencia para importar.');
        return;
      }
      const requestId =
        typeof body.requestId === 'string' && UUID_RE.test(body.requestId)
          ? body.requestId
          : crypto.randomUUID();

      const pool = getAdminIntegrationPool();
      const invokerUrl = firstEnv('D10_ADMIN_PRIVATE_INVOKER_URL') || 'https://diezd10-n8n.m3mwdo.easypanel.host/webhook/wf26-importar';
      const invokerHeader = (firstEnv('D10_ADMIN_PRIVATE_INVOKER_HEADER') || 'Authorization').toLowerCase();
      const invokerToken = firstEnv('D10_ADMIN_PRIVATE_INVOKER_TOKEN');

      if (invokerToken.length >= 16 && !pool) {
        const endpoint = new URL(invokerUrl);
        if (endpoint.origin !== 'https://diezd10-n8n.m3mwdo.easypanel.host' || endpoint.pathname !== '/webhook/wf26-importar') {
          sendErr(res, 400, 'INVALID_WF26_URL', 'La URL del invocador WF26 no coincide con el origen oficial.');
          return;
        }
        const reply = await fetch(endpoint, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(90_000),
          headers: { [invokerHeader]: invokerToken, 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: parsed.canonicalUrl, ciudad: city }),
        });
        if (!reply.ok) {
          sendErr(res, 502, 'WF26_FAILED', `WF26 respondió HTTP ${reply.status}`);
          return;
        }
        const draft = await reply.json().catch(() => null);
        sendOk(res, { jobId: requestId, status: 'review_required', youtubeId: parsed.youtubeId, city, draft }, 202);
        return;
      }

      if (!pool) {
        sendErr(
          res,
          503,
          'ADMIN_IMPORT_UNCONFIGURED',
          'Configura D10_ADMIN_PRIVATE_INVOKER_TOKEN o D10_INTEGRATION_DATABASE_URL para importar con WF26.'
        );
        return;
      }

      const payload = {
        requestId,
        youtubeId: parsed.youtubeId,
        youtubeUrl: parsed.canonicalUrl,
        city,
      };
      const reqHash = crypto.createHash('sha256').update(JSON.stringify(['admin_import', payload])).digest('hex');

      const ins = await pool.query(
        `INSERT INTO private.d10_preview_jobs(actor_id, organization_id, content_id, action, request_id, request_hash, payload)
         VALUES($1, NULL, NULL, 'admin_import', $2, $3, $4::jsonb)
         ON CONFLICT (actor_id, request_id) DO NOTHING
         RETURNING id, status`,
        [actor.userId, requestId, reqHash, JSON.stringify(payload)]
      );

      if (!ins.rowCount) {
        const existing = await pool.query(
          `SELECT id, status FROM private.d10_preview_jobs WHERE actor_id = $1 AND request_id = $2`,
          [actor.userId, requestId]
        );
        sendOk(res, { jobId: existing.rows[0]?.id || requestId, status: existing.rows[0]?.status || 'queued' }, 202);
        return;
      }

      sendOk(res, { jobId: ins.rows[0].id, status: ins.rows[0].status, youtubeId: parsed.youtubeId, city }, 202);
    })
  );

  router.get(
    '/knowledge',
    withSuperAdmin(async (_req, res) => {
      const pool = getAdminIntegrationPool();
      if (!pool) {
        sendOk(res, { sources: [], documents: [], sourceStatus: 'integration_db_unconfigured' });
        return;
      }

      const [sourcesRes, docsRes] = await Promise.all([
        pool.query(
          `SELECT id, place_id, source_type, title, purposes, verification_status, created_at
           FROM knowledge.sources
           ORDER BY created_at DESC
           LIMIT 100`
        ),
        pool.query(
          `SELECT d.id, d.source_id, d.title, d.version, d.status, d.content_hash, d.retention_until, d.created_at,
            (SELECT count(*)::int FROM knowledge.chunks c WHERE c.document_id = d.id) AS chunk_count,
            (SELECT count(*)::int FROM knowledge.chunks c WHERE c.document_id = d.id AND c.embedding IS NOT NULL) AS embedded_count
           FROM knowledge.documents d
           ORDER BY d.created_at DESC
           LIMIT 100`
        ),
      ]);

      sendOk(res, {
        sources: sourcesRes.rows,
        documents: docsRes.rows,
        embeddingModel: RAG_MODEL,
        embeddingDimensions: RAG_DIMENSIONS,
      });
    })
  );

  router.post(
    '/knowledge/ingest',
    withSuperAdmin(async (req, res) => {
      const admin = getSupabaseAdmin();
      if (!admin) {
        sendErr(res, 503, 'SUPABASE_UNCONFIGURED', 'Configura Supabase Service Role para ingestar conocimiento.');
        return;
      }
      const openAiKey = firstEnv('OPENAI_API_KEY', 'D10_KNOW03_OPENAI_KEY');
      if (!openAiKey) {
        sendErr(
          res,
          503,
          'OPENAI_EMBEDDINGS_UNCONFIGURED',
          'Configura OPENAI_API_KEY (o D10_KNOW03_OPENAI_KEY) para generar embeddings de 1536 dimensiones.'
        );
        return;
      }

      const body = (req.body || {}) as {
        sourceId?: string;
        title?: string;
        chunks?: unknown[];
        activate?: boolean;
      };
      if (!body.sourceId || !UUID_RE.test(body.sourceId)) {
        sendErr(res, 400, 'INVALID_SOURCE_ID', 'sourceId debe ser un UUID válido.');
        return;
      }
      const title = String(body.title || '').trim().slice(0, 300);
      if (!title || !Array.isArray(body.chunks) || body.chunks.length === 0 || body.chunks.length > 300) {
        sendErr(res, 400, 'INVALID_CHUNKS', 'Proporciona un título y entre 1 y 300 fragmentos.');
        return;
      }

      const prep = await admin.rpc('know03_prepare', {
        p_source: body.sourceId,
        p_title: title,
        p_chunks: body.chunks,
      });
      if (prep.error || !prep.data?.documentId) {
        sendErr(res, 502, 'KNOW03_PREPARE_FAILED', redactSecrets(prep.error?.message || 'Error preparando documento RAG.'));
        return;
      }

      const j = prep.data;
      if (j.status === 'claimed' && Array.isArray(j.batch) && j.batch.length > 0) {
        const vectors = await openAiEmbedTexts(
          j.batch.map((c: any) => String(c.body || '')),
          RAG_MODEL,
          RAG_DIMENSIONS
        );
        const stored = await admin.rpc('know03_store', {
          p_source: body.sourceId,
          p_document: j.documentId,
          p_lease: j.leaseId,
          p_vectors: j.batch.map((c: any, idx: number) => ({
            chunkId: c.chunkId,
            embedding: vectors[idx],
          })),
        });
        if (stored.error) {
          sendErr(res, 502, 'KNOW03_STORE_FAILED', redactSecrets(stored.error.message));
          return;
        }
      }

      let activated = false;
      const pool = getAdminIntegrationPool();
      if (body.activate && pool && j.contentHash) {
        const validated = parseEditorialActivation({
          sourceId: body.sourceId,
          documentId: j.documentId,
          contentHash: j.contentHash,
        });
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('SELECT api.know03_check_source($1)', [validated.sourceId]);
          await client.query(
            `UPDATE knowledge.documents SET status = 'superseded' WHERE source_id = $1 AND status = 'active'`,
            [validated.sourceId]
          );
          await client.query(
            `UPDATE knowledge.documents SET status = 'active' WHERE id = $1 AND content_hash = $2 AND status = 'draft'`,
            [validated.documentId, validated.contentHash]
          );
          await client.query('COMMIT');
          activated = true;
        } catch (err) {
          await client.query('ROLLBACK').catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      }

      sendOk(res, {
        documentId: j.documentId,
        contentHash: j.contentHash,
        status: activated ? 'active' : j.status,
        activated,
      });
    })
  );

  router.get(
    '/plans',
    withSuperAdmin(async (_req, res) => {
      const pool = getAdminIntegrationPool();
      if (pool) {
        try {
          const [plansRes, limitsRes, entsRes] = await Promise.all([
            pool.query(`SELECT id, code, name, tenant_kind, available FROM commerce.plans ORDER BY code`),
            pool.query(`SELECT plan_id, resource_code, period_unit, quantity FROM commerce.plan_limits`),
            pool.query(`SELECT plan_id, feature_code, enabled FROM commerce.entitlements`),
          ]);
          sendOk(res, {
            plans: plansRes.rows,
            limits: limitsRes.rows,
            entitlements: entsRes.rows,
          });
          return;
        } catch {
          // fall back to public_plans
        }
      }

      const admin = getSupabaseAdmin();
      if (admin) {
        const { data } = await admin.from('public_plans').select('*');
        sendOk(res, { plans: data || [], limits: [], entitlements: [] });
        return;
      }

      sendOk(res, { plans: [], limits: [], entitlements: [] });
    })
  );

  router.get(
    '/jobs',
    withSuperAdmin(async (_req, res, actor) => {
      const pool = getAdminIntegrationPool();
      let previewJobs: unknown[] = [];
      let mediaJobs: unknown[] = [];

      if (pool) {
        try {
          const [pjRes, mjRes] = await Promise.all([
            pool.query(
              `SELECT id, actor_id, organization_id, content_id, action, status, created_at, updated_at
               FROM private.d10_preview_jobs
               ORDER BY created_at DESC
               LIMIT 50`
            ),
            pool.query(
              `SELECT id, organization_id, content_id, asset_id, action, status, attempts, created_at, updated_at
               FROM content.processing_jobs
               ORDER BY created_at DESC
               LIMIT 50`
            ),
          ]);
          previewJobs = pjRes.rows;
          mediaJobs = mjRes.rows;
        } catch {
          // Safe partial fallback
        }
      }

      sendOk(res, {
        previewJobs,
        mediaJobs,
        studioJobs: listVideoJobsForUser(actor.userId),
      });
    })
  );

  return router;
}
