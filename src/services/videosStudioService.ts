import { WorkspaceContextType } from './permissionsQuotaService';

export type VideoProjectStatus =
  | 'Borrador'
  | 'Original seleccionado'
  | 'Preparado'
  | 'Pendiente de procesamiento'
  | 'Procesamiento demo'
  | 'Resultado disponible'
  | 'Pendiente de aprobación'
  | 'Publicación pendiente'
  | 'Error';

export type PublishDestinationId = 'youtube' | 'facebook' | 'instagram' | 'tiktok';

export interface SubtitleSegment {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface VideoProject {
  id: string;
  contextType: WorkspaceContextType;
  spaceId: string;
  associatedProfileId: string;
  title: string;
  description: string;
  tags: string[];
  status: VideoProjectStatus;
  archived: boolean;
  mediaBlobKey?: string;
  mediaFileName?: string;
  mediaMimeType?: string;
  mediaSizeBytes?: number;
  durationSeconds: number;
  trimStartSec: number;
  trimEndSec: number;
  outputAspect: '9:16' | '16:9' | '1:1';
  subtitlesEnabled: boolean;
  subtitleSegments: SubtitleSegment[];
  voiceoverSourceType: 'none' | 'uploaded_audio' | 'speech_audio';
  voiceoverBlobKey?: string;
  voiceoverFileName?: string;
  originalVolume: number;
  voiceoverVolume: number;
  rightsAuthorized: boolean;
  publishDestinations: PublishDestinationId[];
  downloadsCount: number;
  lastActionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export const MAX_LOCAL_VIDEO_MB = 200;
const PROJECTS_STORAGE_KEY = 'd10_videos_studio_projects_v1';
const IDB_NAME = 'd10_local_media_blobs_v1';
const IDB_STORE = 'media_files';

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible en este navegador.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error al abrir IndexedDB.'));
  });
}

export async function storeLocalMediaBlob(key: string, blob: Blob): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('No se pudo guardar el archivo local.'));
  });
}

export async function loadLocalMediaBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openMediaDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteLocalMediaBlob(key: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export function loadVideoProjects(spaceId: string): VideoProject[] {
  try {
    const raw = localStorage.getItem(`${PROJECTS_STORAGE_KEY}:${spaceId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveVideoProjects(spaceId: string, projects: VideoProject[]): void {
  try {
    localStorage.setItem(`${PROJECTS_STORAGE_KEY}:${spaceId}`, JSON.stringify(projects));
  } catch {
    // ignore
  }
}

export function createEmptyVideoProject(params: {
  contextType: WorkspaceContextType;
  spaceId: string;
  associatedProfileId: string;
}): VideoProject {
  const now = new Date().toISOString();
  return {
    id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    contextType: params.contextType,
    spaceId: params.spaceId,
    associatedProfileId: params.associatedProfileId,
    title: 'Nuevo proyecto audiovisual',
    description: '',
    tags: [],
    status: 'Borrador',
    archived: false,
    durationSeconds: 0,
    trimStartSec: 0,
    trimEndSec: 0,
    outputAspect: '9:16',
    subtitlesEnabled: true,
    subtitleSegments: [],
    voiceoverSourceType: 'none',
    originalVolume: 100,
    voiceoverVolume: 80,
    rightsAuthorized: false,
    publishDestinations: ['youtube'],
    downloadsCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function readVideoFileMetadata(file: File): Promise<{ durationSeconds: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    const cleanup = () => {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
    };
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      cleanup();
      resolve({ durationSeconds: Math.max(0, dur) });
    };
    video.onerror = () => {
      cleanup();
      reject(new Error('No fue posible leer los metadatos de este archivo de video.'));
    };
    video.src = url;
  });
}

export function validateVideoUploadFile(
  file: File,
  maxSizeMb = MAX_LOCAL_VIDEO_MB
): { valid: boolean; error?: string } {
  if (!file.type || !file.type.startsWith('video/')) {
    return {
      valid: false,
      error: 'El archivo seleccionado no corresponde a un formato de video compatible (MP4, WebM, MOV).',
    };
  }
  const maxBytes = maxSizeMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `El archivo supera el tamaño máximo configurado de ${maxSizeMb} MB.`,
    };
  }
  return { valid: true };
}

function toSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
    secs
  ).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

function fromSrtTimestamp(stamp: string): number {
  const match = stamp.trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!match) return 0;
  const [, h, m, s, ms] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
}

export function formatSegmentsToSrt(segments: SubtitleSegment[]): string {
  return [...segments]
    .sort((a, b) => a.startSec - b.startSec)
    .map(
      (seg, index) =>
        `${index + 1}\n${toSrtTimestamp(seg.startSec)} --> ${toSrtTimestamp(
          Math.max(seg.startSec + 0.2, seg.endSec)
        )}\n${seg.text.trim()}`
    )
    .join('\n\n');
}

export function parseSrtToSegments(srtContent: string): SubtitleSegment[] {
  const blocks = srtContent.replace(/\r\n/g, '\n').trim().split(/\n\n+/);
  const parsed: SubtitleSegment[] = [];
  blocks.forEach((block, idx) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) return;
    const timingLineIdx = lines[0].includes('-->') ? 0 : 1;
    const timingLine = lines[timingLineIdx];
    if (!timingLine || !timingLine.includes('-->')) return;
    const [startRaw, endRaw] = timingLine.split('-->');
    const text = lines.slice(timingLineIdx + 1).join(' ');
    if (!text) return;
    parsed.push({
      id: `seg-${Date.now()}-${idx}`,
      startSec: fromSrtTimestamp(startRaw),
      endSec: fromSrtTimestamp(endRaw),
      text,
    });
  });
  return parsed;
}
