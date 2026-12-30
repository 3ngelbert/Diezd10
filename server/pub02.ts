import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import express, { type Request } from 'express';
import { AwsClient } from 'aws4fetch';
import { createIntegrationPool } from './integrationDb.js';

const LIMIT = 100 * 1024 * 1024;
const ORIGINAL = 'd10-media-originals';
const PROCESSED = 'd10-media-processed';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fail = (code: string, status = 502): never => { throw new Failure(code, status); };
class Failure extends Error { constructor(code: string, readonly status: number) { super(code); } }
const equal = (a: string,b: string) => timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const validId = (v: unknown): v is string => typeof v === 'string' && uuid.test(v);
const record = (x: unknown): Record<string, unknown> => x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : fail('INVALID_RESPONSE');
const nonEmpty = (x: unknown): string => typeof x === 'string' && x.length > 0 ? x : fail('INVALID_RESPONSE');
const boundedRead = async (r: globalThis.Response, limit = LIMIT) => {
  if (!r.ok || !r.body || Number(r.headers.get('content-length')) > limit) { await r.body?.cancel().catch(() => {}); return fail('INVALID_MEDIA_RESPONSE'); }
  let size = 0; const chunks: Uint8Array[] = []; const reader = r.body.getReader();
  try { for (;;) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.length; if (size > limit) fail('INVALID_MEDIA_SIZE'); chunks.push(chunk.value); } }
  finally { await reader.cancel().catch(() => {}); }
  if (!size) fail('INVALID_MEDIA_SIZE');
  return Buffer.concat(chunks, size);
};

type Scope = { actor: string; org: string; content: string; maxSeconds: number; canDownload: boolean };
type Probe = { sha256: string; bytes: number; duration: number; width: number; height: number; audio: boolean; videoCodec: string; audioCodec: unknown };
const DRAFT_SCOPE = `SELECT p.code AS plan_code,
 EXISTS (SELECT 1 FROM commerce.entitlements e WHERE e.plan_id=p.id AND e.feature_code='manual_download' AND e.enabled) AS can_download
 FROM content.content_items c
 JOIN core.organizations o ON o.id=c.organization_id
 JOIN core.organization_members m ON m.organization_id=o.id AND m.user_id=$1
 JOIN commerce.subscriptions s ON s.organization_id=o.id AND s.status='active'
   AND (s.provider='free' OR (s.period_start<=now() AND s.period_end>now()))
 JOIN commerce.plans p ON p.id=s.plan_id
 WHERE o.id=$2 AND c.id=$3 AND o.status='active' AND m.status='active'
 AND m.role IN ('owner','admin','editor') AND c.status='draft' AND c.kind='video'
 AND c.rights_status='authorized' AND EXISTS (
   SELECT 1 FROM content.content_permissions p WHERE p.content_id=c.id AND p.purpose='processing' AND p.granted
   AND p.recorded_at=(SELECT max(x.recorded_at) FROM content.content_permissions x WHERE x.content_id=c.id AND x.purpose='processing')
 ) AND NOT EXISTS (
   SELECT 1 FROM content.content_permissions p WHERE p.content_id=c.id AND p.purpose='processing' AND NOT p.granted
   AND p.recorded_at=(SELECT max(x.recorded_at) FROM content.content_permissions x WHERE x.content_id=c.id AND x.purpose='processing')
 )`;

export function createPub02Router(resolveUser: (req: Request) => Promise<string | null>) {
  const router = express.Router();
  if (!process.env.D10_PUB02_READONLY_DATABASE_URL || !process.env.D10_FFMPEG_SERVER_TOKEN) return router;
  const env = (name: string) => process.env[name] || fail('PUB02_NOT_CONFIGURED', 503);
  const db = createIntegrationPool(env('D10_PUB02_READONLY_DATABASE_URL'));
  const r2 = new AwsClient({ accessKeyId: env('D10_R2_ACCESS_KEY_ID'), secretAccessKey: env('D10_R2_SECRET_ACCESS_KEY'), region: 'auto', service: 's3', retries: 0 });
  const account = env('D10_R2_ACCOUNT_ID');
  if (!/^[a-f0-9]{32}$/.test(account)) fail('PUB02_NOT_CONFIGURED', 503);
  const supabase = new URL(env('SUPABASE_URL'));
  if (supabase.origin !== 'https://pcdlacldxbfgmqblgnbh.supabase.co' || supabase.username || supabase.password) fail('PUB02_WRONG_PROJECT', 503);
  const ff = new URL(process.env.D10_FFMPEG_PRIVATE_URL || process.env.D10_FFMPEG_SERVICE_URL || 'http://diezd10_d10-ffmpeg:8000');
  const invoke = new URL(env('D10_PUB02_PRIVATE_BRIDGE_URL'));
  if (process.env.NODE_EXTRA_CA_CERTS !== '/usr/local/share/ca-certificates/d10-pub02-root.crt') fail('PUB02_NOT_CONFIGURED', 503);
  if (!['http://diezd10_d10-ffmpeg:8000/'].includes(ff.href) || invoke.href !== 'https://diezd10_d10-pub02-proxy/d10/pub02/compress') fail('PUB02_NOT_PRIVATE', 503);
  const bridgeToken = env('D10_PUB02_BRIDGE_TOKEN');
  if (bridgeToken.length < 32) fail('PUB02_NOT_CONFIGURED', 503);
  const operators = new Set((process.env.D10_PUB02_OPERATOR_IDS || '').split(',').map(s => s.trim()).filter(validId));

  const objectUrl = (bucket: string, key: string) => {
    const segments = key.split('/');
    if (segments.some(s => !/^[a-zA-Z0-9_.-]+$/.test(s) || s === '.' || s === '..')) return fail('INVALID_STORAGE_KEY');
    return new URL(`https://${account}.r2.cloudflarestorage.com/${bucket}/${segments.map(encodeURIComponent).join('/')}`);
  };
  const get = async (bucket: string, key: string, max?: number) => boundedRead(await r2.fetch(objectUrl(bucket, key), { redirect: 'error', signal: AbortSignal.timeout(40_000) }), max);
  const createOnly = async (bucket: string, key: string, bytes: Buffer, type: string) => {
    const r = await r2.fetch(objectUrl(bucket, key), { method: 'PUT', aws: { allHeaders: true }, headers: { 'If-None-Match': '*', 'Content-Type': type }, body: new Uint8Array(bytes), redirect: 'error', signal: AbortSignal.timeout(40_000) });
    if (!r.ok && r.status !== 412) return fail('R2_WRITE_UNCONFIRMED');
    await r.body?.cancel();
    return r.status !== 412;
  };
  const rpc = async (name: 'd10_preview_pub02_reserve'|'pub02_confirm_and_claim'|'pub02_finish_compression', params: Record<string, unknown>) => {
    const token = env('SUPABASE_SERVICE_ROLE_KEY');
    const r = await fetch(new URL(`/rest/v1/rpc/${name}`, supabase), { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000), headers: { apikey: token, Authorization: `Bearer ${token}`, 'Content-Profile': 'api', 'Content-Type': 'application/json' }, body: JSON.stringify(params) });
    if (!r.ok) { await r.body?.cancel(); return fail('PUB02_RPC_REJECTED_OR_UNAVAILABLE'); }
    return record(JSON.parse((await boundedRead(r, 32_768)).toString()));
  };
  const probe = async (bytes: Buffer): Promise<Probe> => {
    const r = await fetch(new URL('/probe', ff), { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(45_000), headers: { Authorization: `Bearer ${env('D10_FFMPEG_SERVER_TOKEN')}`, 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.length) }, body: new Uint8Array(bytes) });
    if ([413, 415, 422].includes(r.status)) { await r.body?.cancel(); return fail('UNSUPPORTED_VIDEO', 422); }
    const p = record(JSON.parse((await boundedRead(r, 64_000)).toString()));
    const duration = p.duration_seconds;
    if (p.sha256 !== sha(bytes) || p.file_size_bytes !== bytes.length || typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0 || duration > 120 || !String(p.format).split(',').some(f => f === 'mov' || f === 'mp4')) return fail('INVALID_PROBE', 422);
    if (!Number.isInteger(p.display_width_px) || !Number.isInteger(p.display_height_px) || Number(p.display_width_px) < 1 || Number(p.display_height_px) < 1 || typeof p.has_audio !== 'boolean') return fail('INVALID_PROBE');
    return { sha256: p.sha256, bytes: bytes.length, duration, width: Number(p.display_width_px), height: Number(p.display_height_px), audio: p.has_audio, videoCodec: nonEmpty(p.video_codec), audioCodec: p.audio_codec };
  };
  const guard = async (req: Request): Promise<Scope> => {
    const actor = await resolveUser(req);
    const { org, content } = req.params;
    if (!actor || (operators.size > 0 && !operators.has(actor))) return fail('NOT_FOUND', 404);
    if (!validId(org) || !validId(content)) return fail('NOT_FOUND', 404);
    const got = await db.query(DRAFT_SCOPE, [actor, org, content]);
    const access = got.rows[0];
    if (got.rowCount !== 1 || !access || !['free','personal_free','essential','business','growth','personal_premium'].includes(access.plan_code)) return fail('NOT_FOUND', 404);
    return { actor, org, content, maxSeconds: ['essential','business','growth','personal_premium'].includes(access.plan_code) ? 120 : 60, canDownload:access.can_download===true };
  };

  let working = false;
  const media = express.raw({ limit: LIMIT, type: 'application/octet-stream', inflate: false });
  router.post('/:org/:content/uploads/:upload/:ext', async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      res.locals.scope = await guard(req);
      if (!req.is('application/octet-stream') || !/^\d+$/.test(req.get('content-length') || '') || Number(req.get('content-length')) < 1 || Number(req.get('content-length')) > LIMIT) return fail('UNSUPPORTED_VIDEO', 415);
      if (working) return fail('WORKER_BUSY', 503);
      working = true;
      let released = false;
      const release = () => { if (!released) { released = true; working = false; } };
      res.once('finish', release);
      res.locals.release = release;
      media(req, res, (error?: unknown) => { if (error) { release(); next(new Failure('INVALID_MEDIA_SIZE', 400)); } else next(); });
    } catch (err) { next(err); }
  }, async (req, res, next) => {
    try {
      const s: Scope = res.locals.scope;
      const { upload, ext } = req.params;
      if (!validId(upload) || (ext !== 'mp4' && ext !== 'mov') || !Buffer.isBuffer(req.body) || !req.body.length) return fail('UNSUPPORTED_VIDEO', 422);
      const p = await probe(req.body);
      if (p.duration > s.maxSeconds) return fail('PLAN_DURATION_EXCEEDED', 422);
      // R2 manifest binds the verified bytes before the transactional RPC reserves quota.
      const manifestKey = `_pub02/manifest/${s.org}/${upload}.json`;
      const manifest = Buffer.from(JSON.stringify({ org: s.org, content: s.content, upload, ext, sha256: p.sha256, bytes: p.bytes, duration: p.duration }));
      const prior = await db.query('SELECT 1 FROM content.media_assets WHERE id=$1', [upload]);
      if (!prior.rowCount) await createOnly(ORIGINAL, manifestKey, manifest, 'application/json');
      if (!(await get(ORIGINAL, manifestKey, 4096)).equals(manifest)) return fail('UPLOAD_ID_CONFLICT', 409);
      const c = await rpc('d10_preview_pub02_reserve', { p_actor:s.actor, p_organization_id:s.org, p_content_id:s.content, p_original_asset_id:upload, p_extension:ext, p_original_bytes:p.bytes, p_duration_seconds:p.duration });
      if (c.organizationId !== s.org || c.contentId !== s.content || c.originalAssetId !== upload || c.requestKey !== `pub02:${upload}` || !validId(c.jobId)) return fail('INVALID_RESERVATION');
      const originalKey = nonEmpty(c.originalKey);
      if (originalKey.startsWith('_pub02/')) return fail('INVALID_STORAGE_KEY');
      const status = nonEmpty(c.status);
      if (status === 'succeeded') { res.json({ jobId: c.jobId, status }); return; }
      if (status !== 'queued' && status !== 'running') return fail('RESERVATION_NOT_RETRYABLE', 409);
      const info = (await db.query(`SELECT status, (lease_until > now()) AS leased
        FROM content.processing_jobs WHERE organization_id=$1 AND content_id=$2 AND id=$3 AND asset_id=$4 AND action='compress_video'`, [s.org,s.content,c.jobId,upload])).rows[0];
      if (!info || !['queued','running'].includes(info.status)) return fail('RESERVATION_NOT_RETRYABLE', 409);
      if (info.status === 'running' && info.leased) { res.status(202).json({ jobId:c.jobId, status:'running' }); return; }
      await createOnly(ORIGINAL, originalKey, req.body, 'application/octet-stream');
      const original = await get(ORIGINAL, originalKey);
      const actual = await probe(original);
      if (actual.sha256 !== p.sha256 || actual.bytes !== p.bytes || actual.duration !== p.duration) return fail('ORIGINAL_CHANGED', 409);
      const worker = randomUUID();
      const claim = await rpc('pub02_confirm_and_claim', { p_organization_id:s.org, p_job_id:c.jobId, p_worker:worker, p_verified_bytes:actual.bytes, p_verified_duration:actual.duration });
      if (claim.claimed === false) { res.status(202).json({ jobId:c.jobId, status:'not_claimed' }); return; }
      const lease = Date.parse(nonEmpty(claim.leaseUntil));
      if (claim.claimed !== true || claim.organizationId !== s.org || claim.jobId !== c.jobId || claim.workerId !== worker || claim.resultAssetId !== worker || claim.originalKey !== originalKey || !Number.isFinite(lease) || lease <= Date.now()) return fail('INVALID_CLAIM');
      const raw = await fetch(invoke, { method:'POST', redirect:'error', signal:AbortSignal.timeout(Math.min(340_000, lease-Date.now())), headers:{ Authorization:`Bearer ${bridgeToken}`, 'Content-Type':'application/octet-stream', 'Content-Length':String(original.length), 'X-D10-File-Extension':ext }, body:new Uint8Array(original) });
      if (raw.headers.get('content-type')?.split(';')[0] !== 'video/mp4') return fail('INVALID_PUB01_RESPONSE');
      const result = await boundedRead(raw);
      const out = await probe(result);
      if (out.videoCodec !== 'h264' || out.audio !== p.audio || (out.audio && out.audioCodec !== 'aac') || out.width > 1080 || out.height > 1920 || Math.abs(out.duration - p.duration) > 0.5) return fail('INVALID_PROCESSED_VIDEO');
      if (Date.now() >= lease) return fail('LEASE_EXPIRED', 409);
      if (p.duration > (await guard(req)).maxSeconds) return fail('PLAN_DURATION_EXCEEDED', 422);
      const processedKey = `processed/${s.org}/${s.content}/${worker}.mp4`;
      await createOnly(PROCESSED, processedKey, result, 'video/mp4');
      if (sha(await get(PROCESSED, processedKey)) !== out.sha256) return fail('OUTPUT_CHANGED', 409);
      if (Date.now() >= lease) return fail('LEASE_EXPIRED', 409);
      await guard(req);
      const done = await rpc('pub02_finish_compression', { p_organization_id:s.org, p_job_id:c.jobId, p_worker:worker, p_output_bytes:out.bytes, p_duration_seconds:out.duration, p_width:out.width, p_height:out.height });
      if (done.status !== 'succeeded' || done.jobId !== c.jobId || done.resultAssetId !== worker || done.processedKey !== processedKey) return fail('INVALID_FINISH');
      res.json({ jobId:c.jobId, resultAssetId:worker, status:'succeeded' });
    } catch (err) { next(err); } finally { res.locals.release?.(); }
  });

  router.get('/:org/:content/uploads/:upload/status', async (req, res, next) => {
    res.set('Cache-Control','private, no-store');
    try {
      const s = await guard(req);
      if (!validId(req.params.upload)) return fail('NOT_FOUND', 404);
      const v = (await db.query(`SELECT id, status, attempts, max_attempts, (lease_until > now()) AS lease_active,
        (run_after='infinity'::timestamptz) AS awaiting_original FROM content.processing_jobs
        WHERE organization_id=$1 AND content_id=$2 AND asset_id=$3 AND request_key=$4 AND action='compress_video'`,
        [s.org,s.content,req.params.upload,`pub02:${req.params.upload}`])).rows[0];
      if (!v) return fail('NOT_FOUND', 404);
      return res.json({ jobId:v.id, status:v.status, attempts:v.attempts, maxAttempts:v.max_attempts, leaseActive:v.lease_active===true, awaitingOriginal:v.awaiting_original===true });
    } catch (err) { next(err); }
  });

  router.get('/:org/:content/assets/:asset/signed-download', async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      const s = await guard(req);
      const asset = req.params.asset;
      if (!s.canDownload || !validId(asset)) return fail('NOT_FOUND', 404);
      const key = `processed/${s.org}/${s.content}/${asset}.mp4`;
      const output = await db.query(`SELECT 1 FROM content.media_assets a
        WHERE a.id=$1 AND a.content_id=$2 AND a.storage_path=$3
        AND a.asset_role='processed' AND a.visibility='private' AND a.hosting_provider='r2'
        AND a.processing_status='ready' AND a.deleted_at IS NULL
        AND (a.retention_until IS NULL OR a.retention_until>now()+interval '60 seconds')
        AND EXISTS (SELECT 1 FROM content.processing_jobs j WHERE j.organization_id=$4 AND j.content_id=$2
          AND j.asset_id=a.parent_asset_id AND j.action='compress_video' AND j.status='succeeded')`,
        [asset,s.content,`${PROCESSED}/${key}`,s.org]);
      if (!output.rowCount) return fail('NOT_FOUND', 404);
      const url = objectUrl(PROCESSED, key);
      const exists = await r2.fetch(url, { method:'HEAD', redirect:'error', signal:AbortSignal.timeout(5000) });
      if (!exists.ok || Number(exists.headers.get('content-length')) <= 0) return fail('NOT_FOUND', 404);
      url.searchParams.set('X-Amz-Expires','60');
      const signed = await r2.sign(url, { method:'GET', aws:{signQuery:true} });
      res.json({ url:signed.url, expiresInSeconds:60 });
    } catch (err) { next(err); }
  });
  router.use((err: unknown, _req: Request, res: express.Response, _next: express.NextFunction) => {
    // Do not serialize upstream responses, request headers, filenames, or presigned URLs.
    if (res.headersSent) return;
    const status = err instanceof Failure ? err.status : 502;
    res.status(status).json({ error: err instanceof Failure ? err.message : 'PUB02_TEMPORARY_FAILURE' });
  });
  return router;
}
