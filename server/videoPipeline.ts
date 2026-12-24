import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { getServerConfig } from './config.js';
import {
  createR2PresignedUrl,
  extractStructuredContentFromTranscript,
  GroqTranscriptionResult,
  groqTranscribe,
  privateProviderReadiness,
  r2Object,
  redactSecrets,
  StructuredVideoInsights,
} from './privateProviders.js';
import { getSupabaseAdmin } from './supabaseAdmin.js';

const execFileAsync = promisify(execFile);

export type VideoPipelineStage =
  | 'queued'
  | 'registering'
  | 'storing_original'
  | 'processing_ffmpeg'
  | 'extracting_audio'
  | 'transcribing_groq'
  | 'analyzing_openrouter'
  | 'saving_supabase'
  | 'storing_processed'
  | 'succeeded'
  | 'failed';

export interface VideoProbeInfo {
  durationSeconds: number;
  widthPx: number | null;
  heightPx: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
  formatName: string;
}

export interface VideoJobRecord {
  jobId: string;
  requestKey: string;
  userId: string;
  organizationId: string | null;
  ownerScope: string;
  placeId: string | null;
  contentId: string;
  originalAssetId: string;
  processedAssetId: string | null;
  title: string;
  cityHint: string;
  additionalInstructions: string;
  sourceType: 'r2' | 'url' | 'upload';
  originalR2Key: string | null;
  processedR2Key: string | null;
  status: 'queued' | 'running' | 'succeeded' | 'failed';
  stage: VideoPipelineStage;
  probe: VideoProbeInfo | null;
  transcription: GroqTranscriptionResult | null;
  insights: StructuredVideoInsights | null;
  processedSignedUrl: string | null;
  processedSignedUrlExpiresAt: string | null;
  supabasePersistence: 'saved' | 'migration_pending' | 'unconfigured' | 'error';
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

const ALLOWED_VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.webm', '.m4v', '.mkv']);
const ALLOWED_VIDEO_MIME_PREFIXES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/x-matroska'];

// In-memory job registry for active Gateway instance (backed by Supabase when RPC/tables are available)
const jobStore = new Map<string, VideoJobRecord>();

export function getVideoJobById(jobId: string): VideoJobRecord | null {
  return jobStore.get(jobId) || null;
}

export function listVideoJobsForUser(userId: string): VideoJobRecord[] {
  return Array.from(jobStore.values())
    .filter((job) => job.userId === userId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 30);
}

export function sanitizeUploadFilename(rawName: string): { filename: string; ext: string } {
  const base = path.basename((rawName || 'video.mp4').trim());
  const rawExt = path.extname(base).toLowerCase();
  const ext = ALLOWED_VIDEO_EXTENSIONS.has(rawExt) ? rawExt : '.mp4';
  const stem = base
    .slice(0, base.length - rawExt.length)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return {
    filename: `${stem || 'video'}${ext}`,
    ext,
  };
}

export function isValidVideoMimeType(mimeType: string): boolean {
  const clean = (mimeType || '').split(';')[0].trim().toLowerCase();
  return ALLOWED_VIDEO_MIME_PREFIXES.includes(clean);
}

export async function checkFfmpegCapabilities(): Promise<{
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
}> {
  const checkBin = async (bin: string) => {
    try {
      await execFileAsync(bin, ['-version'], { timeout: 5000 });
      return true;
    } catch {
      return false;
    }
  };
  const [ffmpegAvailable, ffprobeAvailable] = await Promise.all([
    checkBin('ffmpeg'),
    checkBin('ffprobe'),
  ]);
  return { ffmpegAvailable, ffprobeAvailable };
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast / reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // Unique local
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // Link-local
    }
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(lower.slice('::ffff:'.length));
    }
    return false;
  }
  return true;
}

export async function validateExternalVideoUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('La URL del video no es válida.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten URLs HTTPS seguras para descargar video.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('La URL no puede contener credenciales embebidas.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('El destino de red indicado no está permitido.');
  }

  if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    throw new Error(
      'Las URLs de YouTube se reproducen mediante embed oficial y no se descargan por FFmpeg. Sube un archivo MP4/MOV/WebM autorizado o proporciona un enlace HTTPS directo de archivo.'
    );
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('La dirección IP destino no está permitida.');
    }
    return parsed;
  }

  const resolved = await dns.lookup(host, { all: true });
  if (!resolved.length || resolved.some((entry) => isPrivateOrReservedIp(entry.address))) {
    throw new Error('El host resuelto apunta a una red privada no permitida.');
  }

  return parsed;
}

async function downloadSafeExternalVideo(
  rawUrl: string,
  maxBytes: number
): Promise<{ bytes: Uint8Array; contentType: string; ext: string }> {
  let currentUrl = await validateExternalVideoUrl(rawUrl);

  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60_000);
    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Redirección inválida al descargar el video.');
      }
      const nextUrl = new URL(location, currentUrl);
      currentUrl = await validateExternalVideoUrl(nextUrl.toString());
      continue;
    }

    if (!response.ok) {
      throw new Error(`No fue posible descargar el video remoto (HTTP ${response.status}).`);
    }

    const lenHeader = Number(response.headers.get('content-length'));
    if (Number.isFinite(lenHeader) && lenHeader > maxBytes) {
      throw new Error(
        `El video remoto supera el límite permitido de ${Math.round(maxBytes / (1024 * 1024))} MB.`
      );
    }

    const contentType = (response.headers.get('content-type') || 'video/mp4').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('video/') && contentType !== 'application/octet-stream') {
      throw new Error(`El recurso remoto no devolvió un video compatible (${contentType}).`);
    }

    if (!response.body) {
      throw new Error('El servidor remoto no envió contenido de video.');
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error(
            `El video supera el tamaño máximo permitido de ${Math.round(maxBytes / (1024 * 1024))} MB.`
          );
        }
        chunks.push(value);
      }
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const { ext } = sanitizeUploadFilename(path.basename(currentUrl.pathname) || 'video.mp4');
    return {
      bytes: merged,
      contentType: contentType === 'application/octet-stream' ? 'video/mp4' : contentType,
      ext,
    };
  }

  throw new Error('Demasiadas redirecciones al descargar el video.');
}

function assertConfinedPath(baseDir: string, targetPath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Ruta temporal fuera de confinamiento.');
  }
  return resolvedTarget;
}

export async function probeVideoFile(inputPath: string): Promise<VideoProbeInfo> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      inputPath,
    ],
    { timeout: 25_000 }
  );

  const parsed = JSON.parse(stdout || '{}') as {
    format?: { duration?: string; format_name?: string };
    streams?: Array<{
      codec_type?: string;
      width?: number;
      height?: number;
      duration?: string;
    }>;
  };

  const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');

  const rawDur = Number(parsed.format?.duration || videoStream?.duration || audioStream?.duration || 0);
  const durationSeconds = Number.isFinite(rawDur) && rawDur > 0 ? Number(rawDur.toFixed(2)) : 0;

  return {
    durationSeconds,
    widthPx: typeof videoStream?.width === 'number' && videoStream.width > 0 ? videoStream.width : null,
    heightPx: typeof videoStream?.height === 'number' && videoStream.height > 0 ? videoStream.height : null,
    hasVideo: Boolean(videoStream),
    hasAudio: Boolean(audioStream),
    formatName: String(parsed.format?.format_name || 'unknown'),
  };
}

export async function transcodeProcessedVideo(
  inputPath: string,
  outputPath: string,
  hasAudio: boolean
): Promise<Uint8Array> {
  const args = [
    '-y',
    '-i',
    inputPath,
    '-vf',
    "scale='min(1080,iw)':-2",
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '24',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
  ];

  if (hasAudio) {
    args.push('-c:a', 'aac', '-b:a', '128k', '-ac', '2');
  } else {
    args.push('-an');
  }

  args.push(outputPath);

  await execFileAsync('ffmpeg', args, { timeout: 180_000 });
  const buf = await fs.readFile(outputPath);
  return new Uint8Array(buf);
}

export async function extractAudioMp3(inputPath: string, audioOutputPath: string): Promise<Uint8Array> {
  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-i',
      inputPath,
      '-vn',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-b:a',
      '48k',
      '-f',
      'mp3',
      audioOutputPath,
    ],
    { timeout: 120_000 }
  );
  const buf = await fs.readFile(audioOutputPath);
  return new Uint8Array(buf);
}

async function persistJobInSupabase(job: VideoJobRecord): Promise<'saved' | 'migration_pending' | 'unconfigured' | 'error'> {
  const admin = getSupabaseAdmin();
  if (!admin) return 'unconfigured';

  try {
    const captionSegmentsPayload = (job.transcription?.segments || []).map((seg, index) => ({
      sequence: index,
      start_ms: Math.max(0, Math.round(seg.startSec * 1000)),
      end_ms: Math.max(Math.round(seg.startSec * 1000) + 200, Math.round(seg.endSec * 1000)),
      body: seg.text,
    }));

    const { error: rpcError } = await admin.rpc('save_video_pipeline_results', {
      p_job_id: job.jobId,
      p_request_key: job.requestKey,
      p_user_id: job.userId,
      p_organization_id: job.organizationId,
      p_place_id: job.placeId,
      p_content_id: job.contentId,
      p_original_asset_id: job.originalAssetId,
      p_processed_asset_id: job.processedAssetId,
      p_title: job.insights?.publicationDraft.title || job.title,
      p_description: job.insights?.description || '',
      p_original_storage_path: job.originalR2Key,
      p_processed_storage_path: job.processedR2Key,
      p_duration_seconds: job.probe?.durationSeconds || null,
      p_width_px: job.probe?.widthPx || null,
      p_height_px: job.probe?.heightPx || null,
      p_language: job.transcription?.language || 'es-MX',
      p_transcript: job.transcription?.text || '',
      p_transcript_model: job.transcription?.model || null,
      p_caption_segments: captionSegmentsPayload,
      p_status: job.status,
      p_error: job.errorMessage,
    });

    if (!rpcError) {
      return 'saved';
    }

    const msg = `${rpcError.code || ''} ${rpcError.message || ''}`.toLowerCase();
    if (msg.includes('could not find the function') || msg.includes('schema cache')) {
      return 'migration_pending';
    }
    console.warn('[d10-video] Supabase pipeline save returned error:', redactSecrets(rpcError.message));
    return 'error';
  } catch (err) {
    console.warn(
      '[d10-video] Supabase pipeline persistence exception:',
      redactSecrets(err instanceof Error ? err.message : 'unknown_error')
    );
    return 'error';
  }
}

export interface StartVideoPipelineInput {
  userId: string;
  organizationId: string | null;
  ownerScope: string;
  placeId?: string | null;
  title?: string;
  cityHint?: string;
  additionalInstructions?: string;
  sourceType: 'r2' | 'url' | 'upload';
  r2Key?: string;
  videoUrl?: string;
  uploadedBuffer?: Uint8Array;
  uploadedContentType?: string;
  uploadedFilename?: string;
  requestKey?: string;
  allowOpenAiFallback?: boolean;
  skipAiProviders?: boolean;
}

export async function runVideoPipelineJob(
  input: StartVideoPipelineInput
): Promise<VideoJobRecord> {
  const cfg = getServerConfig();
  const maxBytes = cfg.videoMaxUploadMb * 1024 * 1024;
  const readiness = privateProviderReadiness();

  const jobId = crypto.randomUUID();
  const contentId = crypto.randomUUID();
  const originalAssetId = crypto.randomUUID();
  const processedAssetId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const requestKey = (input.requestKey || `vid-${jobId}`).slice(0, 180);

  const job: VideoJobRecord = {
    jobId,
    requestKey,
    userId: input.userId,
    organizationId: input.organizationId,
    ownerScope: input.ownerScope,
    placeId: input.placeId || null,
    contentId,
    originalAssetId,
    processedAssetId: null,
    title: (input.title || 'Video Diezd10').trim().slice(0, 140),
    cityHint: (input.cityHint || '').trim().slice(0, 120),
    additionalInstructions: (input.additionalInstructions || '').trim().slice(0, 400),
    sourceType: input.sourceType,
    originalR2Key: input.r2Key || null,
    processedR2Key: null,
    status: 'running',
    stage: 'registering',
    probe: null,
    transcription: null,
    insights: null,
    processedSignedUrl: null,
    processedSignedUrlExpiresAt: null,
    supabasePersistence: 'unconfigured',
    errorMessage: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    finishedAt: null,
  };

  jobStore.set(jobId, job);

  const jobDir = await fs.mkdtemp(path.join(os.tmpdir(), 'd10-video-'));

  try {
    const caps = await checkFfmpegCapabilities();
    if (!caps.ffmpegAvailable || !caps.ffprobeAvailable) {
      throw new Error(
        'FFmpeg/FFprobe no están disponibles en este entorno de ejecución (requiere Gateway privado en EasyPanel).'
      );
    }

    // Step 1 & 3: Obtain original bytes and store in private R2 originals bucket when applicable
    let originalBytes: Uint8Array;
    let ext = '.mp4';
    let originalContentType = input.uploadedContentType || 'video/mp4';

    job.stage = 'storing_original';
    job.updatedAt = new Date().toISOString();

    if (input.sourceType === 'r2') {
      if (!input.r2Key) {
        throw new Error('Se requiere r2Key para procesar un video desde R2.');
      }
      if (!readiness.r2) {
        throw new Error('Cloudflare R2 no está configurado en el servidor.');
      }
      const fetched = await r2Object('GET', 'originals', input.r2Key);
      if (!fetched || fetched.byteLength === 0) {
        throw new Error('El objeto original en R2 está vacío o no existe.');
      }
      if (fetched.byteLength > maxBytes) {
        throw new Error(`El archivo en R2 excede el límite de ${cfg.videoMaxUploadMb} MB.`);
      }
      originalBytes = fetched;
      ext = sanitizeUploadFilename(input.r2Key).ext;
      job.originalR2Key = input.r2Key;
    } else if (input.sourceType === 'url') {
      if (!input.videoUrl) {
        throw new Error('Se requiere videoUrl para procesar un video por enlace.');
      }
      const downloaded = await downloadSafeExternalVideo(input.videoUrl, maxBytes);
      originalBytes = downloaded.bytes;
      originalContentType = downloaded.contentType;
      ext = downloaded.ext;
      if (readiness.r2) {
        const key = `originals/${input.ownerScope}/${jobId}/original${ext}`;
        await r2Object('PUT', 'originals', key, originalBytes, originalContentType);
        job.originalR2Key = key;
      }
    } else {
      if (!input.uploadedBuffer || input.uploadedBuffer.byteLength === 0) {
        throw new Error('No se recibió contenido de video para procesar.');
      }
      if (input.uploadedBuffer.byteLength > maxBytes) {
        throw new Error(`El archivo supera el límite de ${cfg.videoMaxUploadMb} MB.`);
      }
      originalBytes = input.uploadedBuffer;
      const sanitized = sanitizeUploadFilename(input.uploadedFilename || 'video.mp4');
      ext = sanitized.ext;
      if (readiness.r2) {
        const key = `originals/${input.ownerScope}/${jobId}/${sanitized.filename}`;
        await r2Object('PUT', 'originals', key, originalBytes, originalContentType);
        job.originalR2Key = key;
      }
    }

    const inputPath = assertConfinedPath(jobDir, path.join(jobDir, `input${ext}`));
    const processedPath = assertConfinedPath(jobDir, path.join(jobDir, 'processed.mp4'));
    const audioPath = assertConfinedPath(jobDir, path.join(jobDir, 'audio.mp3'));

    await fs.writeFile(inputPath, originalBytes);

    // Step 4: Probe & FFmpeg transcode
    job.stage = 'processing_ffmpeg';
    job.updatedAt = new Date().toISOString();

    const probe = await probeVideoFile(inputPath);
    job.probe = probe;

    if (!probe.hasVideo) {
      throw new Error('El archivo recibido no contiene una pista de video válida.');
    }
    if (probe.durationSeconds > cfg.videoMaxDurationSec) {
      throw new Error(
        `La duración del video (${probe.durationSeconds}s) supera el límite permitido (${cfg.videoMaxDurationSec}s).`
      );
    }

    const processedBytes = await transcodeProcessedVideo(inputPath, processedPath, probe.hasAudio);

    // Step 5 & 6: Extract audio & transcribe via Groq
    if (probe.hasAudio) {
      job.stage = 'extracting_audio';
      job.updatedAt = new Date().toISOString();

      const audioBytes = await extractAudioMp3(inputPath, audioPath);

      if (!input.skipAiProviders) {
        if (!readiness.groq) {
          throw new Error('Groq (GROQ_API_KEY) no está configurado para transcripción.');
        }
        job.stage = 'transcribing_groq';
        job.updatedAt = new Date().toISOString();

        const audioBlob = new Blob([new Uint8Array(audioBytes)], { type: 'audio/mpeg' });
        job.transcription = await groqTranscribe(audioBlob, 'audio.mp3', {
          language: 'es',
          responseFormat: 'verbose_json',
        });
      }
    } else {
      job.transcription = {
        text: '',
        language: 'es',
        durationSeconds: probe.durationSeconds,
        model: 'none-no-audio-stream',
        segments: [],
      };
    }

    // Step 7 & 8: Analyze transcript via OpenRouter & build structured JSON
    if (!input.skipAiProviders && job.transcription?.text) {
      if (!readiness.openrouter) {
        throw new Error(
          'OpenRouter (OPENROUTER_API_KEY y D10_OPENROUTER_MODEL) no está configurado para análisis.'
        );
      }
      job.stage = 'analyzing_openrouter';
      job.updatedAt = new Date().toISOString();

      job.insights = await extractStructuredContentFromTranscript({
        transcript: job.transcription.text,
        cityHint: job.cityHint,
        placeHint: job.title,
        additionalInstructions: job.additionalInstructions,
        allowOpenAiFallback: Boolean(input.allowOpenAiFallback),
      });
    }

    // Step 10: Upload processed video to private R2 bucket and sign GET URL
    if (readiness.r2) {
      job.stage = 'storing_processed';
      job.updatedAt = new Date().toISOString();

      const processedKey = `processed/${input.ownerScope}/${jobId}/processed.mp4`;
      await r2Object('PUT', 'processed', processedKey, processedBytes, 'video/mp4');
      job.processedR2Key = processedKey;
      job.processedAssetId = processedAssetId;

      const signed = createR2PresignedUrl({
        method: 'GET',
        bucket: 'processed',
        key: processedKey,
        expiresInSeconds: 300,
      });
      job.processedSignedUrl = signed.url;
      job.processedSignedUrlExpiresAt = signed.expiresAt;
    }

    // Step 9: Persist structured results & metadata in Supabase (when configured/migrated)
    job.stage = 'saving_supabase';
    job.status = 'succeeded';
    job.finishedAt = new Date().toISOString();
    job.updatedAt = job.finishedAt;
    job.supabasePersistence = await persistJobInSupabase(job);

    job.stage = 'succeeded';
    jobStore.set(jobId, { ...job });
    return job;
  } catch (err) {
    const safeMsg = redactSecrets(
      err instanceof Error ? err.message : 'Error inesperado al procesar el video.'
    );
    job.status = 'failed';
    job.stage = 'failed';
    job.errorMessage = safeMsg;
    job.finishedAt = new Date().toISOString();
    job.updatedAt = job.finishedAt;
    job.supabasePersistence = await persistJobInSupabase(job);
    jobStore.set(jobId, { ...job });
    throw new Error(safeMsg);
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => {});
  }
}
