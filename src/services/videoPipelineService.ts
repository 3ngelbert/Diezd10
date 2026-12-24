import { getActiveAccessToken } from '../lib/supabaseClient';
import { buildGatewayUrl, gatewayRequest } from './gatewayClient';

export interface VideoPipelineCapabilities {
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  providers: {
    r2: boolean;
    r2Buckets: {
      originals: string;
      processed: string;
    };
    groq: boolean;
    openrouter: boolean;
    openaiFallback: boolean;
  };
  limits: {
    maxUploadMb: number;
    maxDurationSec: number;
  };
}

export interface VideoPipelineSegment {
  id: number;
  startSec: number;
  endSec: number;
  text: string;
}

export interface VideoPipelineStructuredInsights {
  placeName: string;
  category: string;
  summary: string;
  description: string;
  municipality: string;
  address: string;
  tags: string[];
  accessibilityAttributes: Array<{
    code: string;
    label: string;
    status: 'declared' | 'needs_review';
    evidenceQuote: string;
  }>;
  publicationDraft: {
    title: string;
    caption: string;
    callToAction: string;
  };
  confidence: 'high' | 'medium' | 'low';
  provider: 'openrouter' | 'openai';
  model: string;
}

export interface VideoPipelineJob {
  jobId: string;
  contentId: string;
  originalAssetId: string;
  processedAssetId: string | null;
  title: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed';
  stage: string;
  probe: {
    durationSeconds: number;
    widthPx: number | null;
    heightPx: number | null;
    hasVideo: boolean;
    hasAudio: boolean;
  } | null;
  transcription: {
    text: string;
    language: string;
    durationSeconds: number | null;
    model: string;
    segments: VideoPipelineSegment[];
  } | null;
  insights: VideoPipelineStructuredInsights | null;
  originalR2Key: string | null;
  processedR2Key: string | null;
  processedSignedUrl: string | null;
  processedSignedUrlExpiresAt: string | null;
  supabasePersistence: 'saved' | 'migration_pending' | 'unconfigured' | 'error';
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

interface PresignedUploadResponse {
  jobId: string;
  r2Key: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresInSeconds: number;
  expiresAt: string;
}

export async function fetchVideoCapabilities(): Promise<{
  ok: boolean;
  data?: VideoPipelineCapabilities;
  error?: string;
}> {
  const res = await gatewayRequest<VideoPipelineCapabilities>('/api/videos/capabilities');
  if (!res.ok || !res.data) {
    return {
      ok: false,
      error: res.error?.message || 'No se pudieron consultar las capacidades de video.',
    };
  }
  return { ok: true, data: res.data };
}

export async function processVideoBlobThroughGateway(params: {
  blob: Blob;
  filename: string;
  title: string;
  cityHint?: string;
  organizationId?: string | null;
  placeId?: string | null;
  additionalInstructions?: string;
}): Promise<{ ok: boolean; job?: VideoPipelineJob; error?: string }> {
  const contentType = (params.blob.type || 'video/mp4').split(';')[0].trim().toLowerCase();

  // Intentar subida directa a R2 mediante URL firmada para evitar pasar binarios grandes doblemente por memoria
  const uploadUrlRes = await gatewayRequest<PresignedUploadResponse>('/api/videos/upload-url', {
    method: 'POST',
    body: {
      filename: params.filename,
      contentType,
      sizeBytes: params.blob.size,
      organizationId: params.organizationId || undefined,
    },
  });

  if (uploadUrlRes.ok && uploadUrlRes.data?.uploadUrl && uploadUrlRes.data?.r2Key) {
    try {
      const r2Put = await fetch(uploadUrlRes.data.uploadUrl, {
        method: 'PUT',
        headers: uploadUrlRes.data.headers,
        body: params.blob,
      });

      if (r2Put.ok) {
        const jobRes = await gatewayRequest<{ job: VideoPipelineJob }>('/api/videos/jobs', {
          method: 'POST',
          timeoutMs: 120_000,
          body: {
            sourceType: 'r2',
            r2Key: uploadUrlRes.data.r2Key,
            title: params.title,
            cityHint: params.cityHint,
            organizationId: params.organizationId || undefined,
            placeId: params.placeId || undefined,
            additionalInstructions: params.additionalInstructions,
          },
        });

        if (!jobRes.ok || !jobRes.data?.job) {
          return {
            ok: false,
            error: jobRes.error?.message || 'Error al procesar el video desde R2.',
          };
        }

        return { ok: true, job: jobRes.data.job };
      }
    } catch {
      // Si CORS del bucket R2 bloquea PUT directo desde navegador, usar proxy binario del Gateway
    }
  }

  // Fallback binario directo hacia el Gateway privado (EasyPanel)
  const token = await getActiveAccessToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': contentType,
    'X-Video-Filename': params.filename,
    'X-Video-Title': params.title.slice(0, 120),
    'X-Run-Pipeline': 'true',
  };
  if (params.cityHint) {
    headers['X-Video-City'] = params.cityHint.slice(0, 100);
  }
  if (params.organizationId) {
    headers['X-Organization-Id'] = params.organizationId;
  }
  if (params.placeId) {
    headers['X-Place-Id'] = params.placeId;
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const resp = await fetch(buildGatewayUrl('/api/videos/upload-direct'), {
      method: 'POST',
      headers,
      credentials: 'include',
      body: params.blob,
    });
    const parsed = (await resp.json().catch(() => null)) as {
      ok?: boolean;
      data?: { job?: VideoPipelineJob };
      error?: { message?: string };
    } | null;

    if (!resp.ok || !parsed?.ok || !parsed.data?.job) {
      return {
        ok: false,
        error:
          parsed?.error?.message ||
          uploadUrlRes.error?.message ||
          'El Gateway privado no pudo procesar el video en este entorno.',
      };
    }

    return { ok: true, job: parsed.data.job };
  } catch {
    return {
      ok: false,
      error: 'Sin conexión con el Gateway privado de procesamiento audiovisual.',
    };
  }
}

export async function processVideoUrlThroughGateway(params: {
  videoUrl: string;
  title: string;
  cityHint?: string;
  organizationId?: string | null;
  placeId?: string | null;
  additionalInstructions?: string;
}): Promise<{ ok: boolean; job?: VideoPipelineJob; error?: string }> {
  const res = await gatewayRequest<{ job: VideoPipelineJob }>('/api/videos/jobs', {
    method: 'POST',
    timeoutMs: 120_000,
    body: {
      sourceType: 'url',
      videoUrl: params.videoUrl,
      title: params.title,
      cityHint: params.cityHint,
      organizationId: params.organizationId || undefined,
      placeId: params.placeId || undefined,
      additionalInstructions: params.additionalInstructions,
    },
  });
  if (!res.ok || !res.data?.job) {
    return {
      ok: false,
      error: res.error?.message || 'No se pudo procesar el video por enlace.',
    };
  }
  return { ok: true, job: res.data.job };
}
