-- HOLD: migration preserved for review; do not apply in this preview.
-- The experimental pipeline must use the existing metered jobs and private draft contract.
DO $$ BEGIN RAISE EXCEPTION 'D10 experimental video migration is not approved for deployment'; END $$;

-- ============================================================================
-- Diezd10 — Migración 10: RPC de persistencia del pipeline privado de video
-- Ejecutar manualmente en Supabase SQL Editor antes de habilitar en producción
-- el guardado automático en PostgreSQL desde el Gateway privado (EasyPanel).
-- ============================================================================

CREATE OR REPLACE FUNCTION api.save_video_pipeline_results(
  p_job_id uuid,
  p_request_key text,
  p_user_id uuid,
  p_organization_id uuid DEFAULT NULL,
  p_place_id uuid DEFAULT NULL,
  p_content_id uuid DEFAULT NULL,
  p_original_asset_id uuid DEFAULT NULL,
  p_processed_asset_id uuid DEFAULT NULL,
  p_title text DEFAULT 'Video Diezd10',
  p_description text DEFAULT '',
  p_original_storage_path text DEFAULT NULL,
  p_processed_storage_path text DEFAULT NULL,
  p_duration_seconds numeric DEFAULT NULL,
  p_width_px integer DEFAULT NULL,
  p_height_px integer DEFAULT NULL,
  p_language text DEFAULT 'es-MX',
  p_transcript text DEFAULT '',
  p_transcript_model text DEFAULT NULL,
  p_caption_segments jsonb DEFAULT '[]'::jsonb,
  p_status text DEFAULT 'succeeded',
  p_error text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_org_id uuid := p_organization_id;
  v_tenant_kind text;
  v_content_id uuid := COALESCE(p_content_id, gen_random_uuid());
  v_orig_asset_id uuid := p_original_asset_id;
  v_proc_asset_id uuid := p_processed_asset_id;
  v_primary_asset_id uuid;
  v_place_id uuid := NULL;
  v_related_place_id uuid := NULL;
  v_track_id uuid;
  v_lang text := COALESCE(NULLIF(btrim(p_language), ''), 'es-MX');
  v_title text := LEFT(COALESCE(NULLIF(btrim(p_title), ''), 'Video Diezd10'), 160);
  v_job_status text := CASE WHEN p_status IN ('queued', 'running', 'succeeded', 'failed', 'canceled') THEN p_status ELSE 'failed' END;
  v_seg jsonb;
  v_seq integer := 0;
  v_start_ms bigint;
  v_end_ms bigint;
  v_body text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Se requiere p_user_id válido';
  END IF;

  -- Resolver espacio de trabajo personal si no se indicó organización comercial
  IF v_org_id IS NULL THEN
    v_org_id := core.ensure_personal_workspace(p_user_id);
  ELSE
    IF NOT EXISTS (
      SELECT 1
      FROM core.organizations o
      JOIN core.organization_members m ON m.organization_id = o.id
      WHERE o.id = v_org_id
        AND o.status = 'active'
        AND m.user_id = p_user_id
        AND m.status = 'active'
    ) THEN
      RAISE EXCEPTION 'El usuario no pertenece a la organización indicada';
    END IF;
  END IF;

  SELECT o.tenant_kind INTO v_tenant_kind
  FROM core.organizations o
  WHERE o.id = v_org_id;

  -- Respetar las reglas de content.guard_content_owner()
  IF p_place_id IS NOT NULL AND EXISTS (SELECT 1 FROM geo.places gp WHERE gp.id = p_place_id) THEN
    IF v_tenant_kind = 'personal' THEN
      v_related_place_id := p_place_id;
    ELSIF EXISTS (
      SELECT 1
      FROM core.business_locations bl
      WHERE bl.organization_id = v_org_id
        AND bl.place_id = p_place_id
    ) THEN
      v_place_id := p_place_id;
    ELSE
      v_related_place_id := p_place_id;
    END IF;
  END IF;

  INSERT INTO content.content_items (
    id,
    organization_id,
    place_id,
    related_place_id,
    kind,
    title,
    description,
    language,
    status,
    visibility,
    rights_status,
    created_by
  )
  VALUES (
    v_content_id,
    v_org_id,
    v_place_id,
    v_related_place_id,
    'video',
    v_title,
    NULLIF(btrim(COALESCE(p_description, '')), ''),
    v_lang,
    CASE WHEN v_job_status = 'succeeded' THEN 'in_review' ELSE 'draft' END,
    'private',
    'pending',
    p_user_id
  )
  ON CONFLICT (id) DO UPDATE SET
    title = EXCLUDED.title,
    description = COALESCE(EXCLUDED.description, content.content_items.description),
    status = CASE
      WHEN content.content_items.status = 'published' THEN 'published'
      ELSE EXCLUDED.status
    END,
    updated_at = now();

  -- Registrar activo original privado en R2
  IF NULLIF(btrim(COALESCE(p_original_storage_path, '')), '') IS NOT NULL THEN
    IF v_orig_asset_id IS NULL THEN
      v_orig_asset_id := gen_random_uuid();
    END IF;
    INSERT INTO content.media_assets (
      id,
      content_id,
      asset_role,
      hosting_provider,
      storage_path,
      playback_type,
      playback_status,
      processing_status,
      visibility,
      duration_seconds,
      width_px,
      height_px,
      language
    )
    VALUES (
      v_orig_asset_id,
      v_content_id,
      'original',
      'r2',
      btrim(p_original_storage_path),
      'none',
      'pending',
      CASE WHEN v_job_status = 'succeeded' THEN 'ready' ELSE 'failed' END,
      'private',
      CASE WHEN p_duration_seconds IS NOT NULL AND p_duration_seconds > 0 THEN p_duration_seconds ELSE NULL END,
      CASE WHEN p_width_px IS NOT NULL AND p_width_px > 0 THEN p_width_px ELSE NULL END,
      CASE WHEN p_height_px IS NOT NULL AND p_height_px > 0 THEN p_height_px ELSE NULL END,
      v_lang
    )
    ON CONFLICT (id) DO UPDATE SET
      processing_status = EXCLUDED.processing_status,
      duration_seconds = COALESCE(EXCLUDED.duration_seconds, content.media_assets.duration_seconds),
      width_px = COALESCE(EXCLUDED.width_px, content.media_assets.width_px),
      height_px = COALESCE(EXCLUDED.height_px, content.media_assets.height_px),
      updated_at = now();
  ELSE
    v_orig_asset_id := NULL;
  END IF;

  -- Registrar activo procesado privado en R2
  IF NULLIF(btrim(COALESCE(p_processed_storage_path, '')), '') IS NOT NULL THEN
    IF v_proc_asset_id IS NULL THEN
      v_proc_asset_id := gen_random_uuid();
    END IF;
    INSERT INTO content.media_assets (
      id,
      content_id,
      parent_asset_id,
      asset_role,
      hosting_provider,
      storage_path,
      playback_type,
      playback_status,
      processing_status,
      visibility,
      mime_type,
      duration_seconds,
      width_px,
      height_px,
      language
    )
    VALUES (
      v_proc_asset_id,
      v_content_id,
      v_orig_asset_id,
      'processed',
      'r2',
      btrim(p_processed_storage_path),
      'html5',
      CASE WHEN v_job_status = 'succeeded' THEN 'available' ELSE 'pending' END,
      CASE WHEN v_job_status = 'succeeded' THEN 'ready' ELSE 'failed' END,
      'private',
      'video/mp4',
      CASE WHEN p_duration_seconds IS NOT NULL AND p_duration_seconds > 0 THEN p_duration_seconds ELSE NULL END,
      CASE WHEN p_width_px IS NOT NULL AND p_width_px > 0 THEN p_width_px ELSE NULL END,
      CASE WHEN p_height_px IS NOT NULL AND p_height_px > 0 THEN p_height_px ELSE NULL END,
      v_lang
    )
    ON CONFLICT (id) DO UPDATE SET
      processing_status = EXCLUDED.processing_status,
      playback_status = EXCLUDED.playback_status,
      updated_at = now();
  ELSE
    v_proc_asset_id := NULL;
  END IF;

  v_primary_asset_id := COALESCE(v_proc_asset_id, v_orig_asset_id);

  -- Registrar trabajo de procesamiento
  INSERT INTO content.processing_jobs (
    id,
    organization_id,
    content_id,
    asset_id,
    request_key,
    action,
    status,
    last_error,
    finished_at
  )
  VALUES (
    COALESCE(p_job_id, gen_random_uuid()),
    v_org_id,
    v_content_id,
    v_primary_asset_id,
    LEFT(COALESCE(NULLIF(btrim(p_request_key), ''), 'vid-' || COALESCE(p_job_id::text, gen_random_uuid()::text)), 180),
    'transcode_transcribe_analyze',
    v_job_status,
    p_error,
    CASE WHEN v_job_status IN ('succeeded', 'failed', 'canceled') THEN now() ELSE NULL END
  )
  ON CONFLICT (organization_id, request_key) DO UPDATE SET
    asset_id = COALESCE(EXCLUDED.asset_id, content.processing_jobs.asset_id),
    status = EXCLUDED.status,
    last_error = EXCLUDED.last_error,
    finished_at = EXCLUDED.finished_at;

  -- Guardar transcripción y subtítulos si existe activo multimedia registrado
  IF v_primary_asset_id IS NOT NULL AND NULLIF(btrim(COALESCE(p_transcript, '')), '') IS NOT NULL THEN
    INSERT INTO content.transcriptions (
      content_id,
      asset_id,
      language,
      transcript,
      model
    )
    VALUES (
      v_content_id,
      v_primary_asset_id,
      v_lang,
      btrim(p_transcript),
      p_transcript_model
    );

    IF jsonb_typeof(p_caption_segments) = 'array' AND jsonb_array_length(p_caption_segments) > 0 THEN
      INSERT INTO content.caption_tracks (
        content_id,
        asset_id,
        language,
        kind,
        status
      )
      VALUES (
        v_content_id,
        v_primary_asset_id,
        v_lang,
        'subtitles',
        'draft'
      )
      RETURNING id INTO v_track_id;

      FOR v_seg IN SELECT * FROM jsonb_array_elements(p_caption_segments)
      LOOP
        v_start_ms := COALESCE((v_seg ->> 'start_ms')::bigint, 0);
        v_end_ms := COALESCE((v_seg ->> 'end_ms')::bigint, 0);
        v_body := btrim(COALESCE(v_seg ->> 'body', ''));
        IF v_start_ms >= 0 AND v_end_ms > v_start_ms AND v_body <> '' THEN
          INSERT INTO content.caption_segments (
            track_id,
            sequence,
            start_ms,
            end_ms,
            body
          )
          VALUES (
            v_track_id,
            v_seq,
            v_start_ms,
            v_end_ms,
            LEFT(v_body, 500)
          );
          v_seq := v_seq + 1;
        END IF;
      END LOOP;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'content_id', v_content_id,
    'organization_id', v_org_id,
    'original_asset_id', v_orig_asset_id,
    'processed_asset_id', v_proc_asset_id,
    'caption_track_id', v_track_id,
    'status', v_job_status
  );
END;
$$;

REVOKE ALL ON FUNCTION api.save_video_pipeline_results(
  uuid, text, uuid, uuid, uuid, uuid, uuid, uuid, text, text,
  text, text, numeric, integer, integer, text, text, text, jsonb, text, text
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION api.save_video_pipeline_results(
  uuid, text, uuid, uuid, uuid, uuid, uuid, uuid, text, text,
  text, text, numeric, integer, integer, text, text, text, jsonb, text, text
) TO service_role;
