import { getSupabaseClient, isSupabaseBrowserConfigured } from '../lib/supabaseClient';
import { gatewayRequest } from './gatewayClient';

export const AVATAR_BUCKET = 'd10-avatars';
export const MAX_AVATAR_BYTES = 1024 * 1024; // 1 MB
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export function getCanonicalAvatarPath(userId: string): string {
  return `${userId}/avatar.webp`;
}

function loadImageFromFile(file: File): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, revoke: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

function canvasToWebpBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo convertir la fotografía a formato WebP.'));
          return;
        }
        resolve(blob);
      },
      'image/webp',
      quality
    );
  });
}

export async function processAvatarImageToWebp(file: File): Promise<{
  blob: Blob;
  previewDataUrl: string;
  byteLength: number;
}> {
  if (!ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Formato no compatible. Usa una imagen JPG, PNG o WebP.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('La imagen supera el límite previo de 15 MB.');
  }

  const { img, revoke } = await loadImageFromFile(file);
  try {
    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (!srcWidth || !srcHeight) {
      throw new Error('Dimensiones de imagen inválidas.');
    }

    const cropSize = Math.min(srcWidth, srcHeight);
    const sx = Math.floor((srcWidth - cropSize) / 2);
    const sy = Math.floor((srcHeight - cropSize) / 2);

    const dimensions = [512, 384, 256];
    const qualities = [0.88, 0.78, 0.66, 0.52];

    for (const dim of dimensions) {
      const targetDim = Math.min(dim, cropSize);
      const canvas = document.createElement('canvas');
      canvas.width = targetDim;
      canvas.height = targetDim;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Tu navegador no admite procesamiento de imágenes.');
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, targetDim, targetDim);

      for (const q of qualities) {
        const blob = await canvasToWebpBlob(canvas, q);
        if (blob.size <= MAX_AVATAR_BYTES) {
          const previewDataUrl = canvas.toDataURL('image/webp', q);
          return {
            blob,
            previewDataUrl,
            byteLength: blob.size,
          };
        }
      }
    }

    throw new Error('No se pudo comprimir la fotografía por debajo de 1 MB.');
  } finally {
    revoke();
  }
}

export async function getSignedAvatarUrl(
  userId: string,
  avatarPath?: string | null
): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured() || !userId) return null;

  const targetPath = avatarPath?.trim() || getCanonicalAvatarPath(userId);
  try {
    const { data, error } = await client.storage
      .from(AVATAR_BUCKET)
      .createSignedUrl(targetPath, 3600);

    if (error || !data?.signedUrl) {
      return null;
    }
    return data.signedUrl;
  } catch {
    return null;
  }
}

export async function uploadUserAvatar(
  userId: string,
  fileOrBlob: File | Blob,
  previewDataUrlFallback?: string
): Promise<{
  ok: boolean;
  avatarPath?: string;
  signedUrl?: string;
  message: string;
}> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return {
      ok: false,
      message: 'Falta configurar Supabase en el navegador para subir tu foto de perfil.',
    };
  }

  let uploadBlob: Blob;
  let fallbackPreview = previewDataUrlFallback;

  if (!(fileOrBlob instanceof File) && fileOrBlob.type === 'image/webp' && fileOrBlob.size <= MAX_AVATAR_BYTES) {
    uploadBlob = fileOrBlob;
  } else {
    try {
      const processed = await processAvatarImageToWebp(fileOrBlob as File);
      uploadBlob = processed.blob;
      fallbackPreview = processed.previewDataUrl;
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'No se pudo procesar la fotografía.',
      };
    }
  }

  const avatarPath = getCanonicalAvatarPath(userId);
  const { error: uploadErr } = await client.storage
    .from(AVATAR_BUCKET)
    .upload(avatarPath, uploadBlob, {
      upsert: true,
      contentType: 'image/webp',
      cacheControl: '3600',
    });

  if (uploadErr) {
    return {
      ok: false,
      message:
        uploadErr.message ||
        'No se pudo guardar tu foto en el almacenamiento privado de Diezd10.',
    };
  }

  // Sync avatar_path to my_profile via Gateway if supported by RLS/view (non-blocking)
  await gatewayRequest('/api/me/profile', {
    method: 'PATCH',
    body: { avatarPath },
  }).catch(() => {});

  const signedUrl = (await getSignedAvatarUrl(userId, avatarPath)) || fallbackPreview;

  return {
    ok: true,
    avatarPath,
    signedUrl,
    message: 'Foto de perfil actualizada correctamente.',
  };
}

export async function removeUserAvatar(
  userId: string,
  currentPath?: string | null
): Promise<{ ok: boolean; message: string }> {
  const client = getSupabaseClient();
  if (!client || !isSupabaseBrowserConfigured()) {
    return {
      ok: false,
      message: 'Falta configurar Supabase en el navegador.',
    };
  }

  const paths = Array.from(
    new Set(
      [getCanonicalAvatarPath(userId), currentPath?.trim()].filter(
        (p): p is string => Boolean(p)
      )
    )
  );

  const { error } = await client.storage.from(AVATAR_BUCKET).remove(paths);
  if (error) {
    return {
      ok: false,
      message: error.message || 'No se pudo eliminar tu fotografía de perfil.',
    };
  }

  await gatewayRequest('/api/me/profile', {
    method: 'PATCH',
    body: { avatarPath: null },
  }).catch(() => {});

  return {
    ok: true,
    message: 'Fotografía de perfil eliminada.',
  };
}
