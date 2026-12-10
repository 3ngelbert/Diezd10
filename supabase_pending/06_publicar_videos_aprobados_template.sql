-- ============================================================================
-- Diezd10 — Plantilla SQL 06 para publicar ÚNICAMENTE videos aprobados
-- ============================================================================
-- REGLA EDITORIAL:
-- 1. NO ejecutar automáticamente ni publicar los 15 videos en lote sin revisión.
-- 2. Abrir /?test_videos=1 para comprobar reproducción real en iframe YouTube
--    y verificar manualmente la autorización editorial de cada video.
-- 3. Sustituir los parámetros <PLACE_ID>, <CONTENT_ID>, <YOUTUBE_ID>, etc.
--    únicamente para los videos aprobados y ejecutar en Supabase SQL Editor.
-- ============================================================================

-- Paso 0 (Solo lectura): localizar los registros actuales en borrador por external_video_id
SELECT
  p.id AS place_id,
  p.name AS place_name,
  p.status AS place_status,
  ci.id AS content_id,
  ci.title AS content_title,
  ci.status AS content_status,
  ci.visibility AS content_visibility,
  ci.rights_status,
  ma.id AS asset_id,
  ma.external_video_id,
  ma.playback_type,
  ma.playback_status,
  ma.processing_status,
  ma.visibility AS asset_visibility
FROM content.media_assets ma
JOIN content.content_items ci ON ci.id = ma.content_id
LEFT JOIN geo.places p ON p.id = coalesce(ci.place_id, ci.related_place_id)
WHERE ma.hosting_provider = 'youtube'
ORDER BY p.name NULLS LAST, ci.created_at DESC;

-- ============================================================================
-- Paso 1 (Transacción por cada video manualmente aprobado):
-- Reemplazar los valores entre <...> con los IDs verificados del Paso 0.
-- ============================================================================
/*
BEGIN;

-- 1) Publicar lugar asociado (si sigue en 'draft')
UPDATE geo.places
SET status = 'published',
    updated_at = now()
WHERE id = '<PLACE_ID>'::uuid
  AND status <> 'retired';

-- 2) Marcar content_item público antes de hacer público media_asset
--    (la trigger content.guard_asset_visibility exige visibility='public' primero)
UPDATE content.content_items
SET visibility = 'public',
    rights_status = 'authorized',
    status = 'published',
    published_at = coalesce(published_at, now()),
    updated_at = now()
WHERE id = '<CONTENT_ID>'::uuid;

-- 3) Registrar permiso explícito de reproducción ('playback')
INSERT INTO content.content_permissions (
  content_id,
  purpose,
  granted,
  evidence_ref,
  terms_version
)
VALUES (
  '<CONTENT_ID>'::uuid,
  'playback',
  true,
  '<EVIDENCIA_EDITORIAL_EJ_APROBACION_MANUAL>',
  'v1.2'
);

-- 4) Habilitar el asset de YouTube como reproducible y público
UPDATE content.media_assets
SET visibility = 'public',
    processing_status = 'ready',
    playback_status = 'available',
    last_availability_check = now(),
    updated_at = now()
WHERE id = '<ASSET_ID>'::uuid
  AND content_id = '<CONTENT_ID>'::uuid
  AND hosting_provider = 'youtube'
  AND playback_type = 'youtube';

COMMIT;
*/

-- ============================================================================
-- Paso 2 (Verificación final): confirmar exactamente qué aparece en api.public_feed
-- ============================================================================
SELECT
  content_id,
  place_id,
  title,
  hosting_provider,
  playback_type,
  external_video_id,
  published_at
FROM api.public_feed
ORDER BY published_at DESC;
