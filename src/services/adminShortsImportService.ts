import { fetchFeedPage } from './discoveryApiService';

export type ShortsPipelineStage =
  | 'transcripcion_gemini'
  | 'investigacion_exa'
  | 'estructuracion_json'
  | 'revision_editorial'
  | 'publicado';

export type AdminImportStatus =
  | 'pendiente_backend'
  | 'pendiente_revision'
  | 'aprobado'
  | 'rechazado'
  | 'en_feed_real';

export interface AdminImportAccessibilityTrait {
  label: string;
  status: 'confirmado' | 'declarado' | 'por_confirmar';
  summary: string;
}

export interface AdminShortsImportItem {
  id: string;
  youtubeId: string;
  youtubeUrl: string;
  city: string;
  additionalInstructions: string;
  placeName: string;
  category: string;
  description: string;
  address: string;
  postalCode: string;
  phone: string;
  website: string;
  accessibilityTraits: AdminImportAccessibilityTrait[];
  researchFindings: string[];
  pipelineStage: ShortsPipelineStage;
  status: AdminImportStatus;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export const PIPELINE_STAGES: Array<{ id: ShortsPipelineStage; label: string }> = [
  { id: 'transcripcion_gemini', label: '1. Transcripción Gemini' },
  { id: 'investigacion_exa', label: '2. Investigación Exa' },
  { id: 'estructuracion_json', label: '3. Ficha JSON' },
  { id: 'revision_editorial', label: '4. Revisión editorial' },
  { id: 'publicado', label: '5. Publicado en Diezd10' },
];

const STORAGE_KEY = 'd10_admin_shorts_import_queue_v1';

export function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (url.pathname.startsWith('/shorts/')) {
        const id = url.pathname.replace('/shorts/', '').split('/')[0] || '';
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
      if (url.pathname.startsWith('/embed/')) {
        const id = url.pathname.replace('/embed/', '').split('/')[0] || '';
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
      const v = url.searchParams.get('v') || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadAdminImportQueue(): AdminShortsImportItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminShortsImportItem[]) : [];
  } catch {
    return [];
  }
}

export function saveAdminImportQueue(items: AdminShortsImportItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function createAdminImportDraft(params: {
  youtubeUrl: string;
  city: string;
  additionalInstructions: string;
}): { ok: boolean; item?: AdminShortsImportItem; message?: string } {
  const youtubeId = extractYouTubeVideoId(params.youtubeUrl);
  if (!youtubeId) {
    return {
      ok: false,
      message:
        'Ingresa un enlace válido de YouTube Shorts (por ejemplo https://www.youtube.com/shorts/...).',
    };
  }
  const city = params.city.trim();
  if (city.length < 2) {
    return { ok: false, message: 'Indica la ciudad correspondiente al contenido.' };
  }

  const now = new Date().toISOString();
  const canonicalUrl = `https://www.youtube.com/shorts/${youtubeId}`;

  const item: AdminShortsImportItem = {
    id: `imp-${youtubeId}-${Date.now()}`,
    youtubeId,
    youtubeUrl: canonicalUrl,
    city,
    additionalInstructions: params.additionalInstructions.trim(),
    placeName: '',
    category: 'Por definir',
    description: params.additionalInstructions.trim(),
    address: '',
    postalCode: '',
    phone: '',
    website: '',
    accessibilityTraits: [],
    researchFindings: [],
    pipelineStage: 'revision_editorial',
    status: 'pendiente_backend',
    createdAt: now,
    updatedAt: now,
  };

  return { ok: true, item };
}

export async function fetchPublishedYouTubeIdsFromFeed(): Promise<{
  ok: boolean;
  publishedByYoutubeId: Record<string, { placeId: string; title: string }>;
}> {
  const res = await fetchFeedPage(0);
  if (!res.ok || !res.data) {
    return { ok: false, publishedByYoutubeId: {} };
  }
  const map: Record<string, { placeId: string; title: string }> = {};
  for (const place of res.data.items) {
    if (place.video?.youtubeId) {
      map[place.video.youtubeId] = {
        placeId: place.id,
        title: place.title,
      };
    }
  }
  return { ok: true, publishedByYoutubeId: map };
}
