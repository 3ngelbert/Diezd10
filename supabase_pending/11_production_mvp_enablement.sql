-- ============================================================================
-- Diezd10 — Migración 11: Habilitación MVP Producción, Superadmin RBAC y Cuotas
-- Ejecutar manualmente en Supabase SQL Editor (después de 09 y 10).
-- Idempotente, SET search_path = '', RLS estricto y cero secretos en SQL.
-- ============================================================================

BEGIN;

SELECT pg_advisory_xact_lock(40101101);

-- ----------------------------------------------------------------------------
-- 1. Tabla privada de Superadministradores reales (sin exposición pública)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.d10_superadmins (
  user_id uuid PRIMARY KEY,
  email text,
  note text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.d10_superadmins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.d10_superadmins FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE private.d10_superadmins TO service_role;

CREATE OR REPLACE FUNCTION api.is_superadmin(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.d10_superadmins s
    WHERE s.user_id = p_user_id
      AND s.active = true
  );
$$;

REVOKE ALL ON FUNCTION api.is_superadmin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION api.is_superadmin(uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 2. RPC administrativa para revisión editorial segura (aprobar / publicar / rechazar)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.admin_review_content(
  p_actor_id uuid,
  p_content_id uuid,
  p_decision text,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status text;
  v_visibility text;
  v_updated content.content_items%ROWTYPE;
BEGIN
  IF p_actor_id IS NULL OR NOT api.is_superadmin(p_actor_id) THEN
    RAISE EXCEPTION 'Acceso restringido a superadministradores' USING ERRCODE = '42501';
  END IF;

  CASE lower(btrim(coalesce(p_decision, '')))
    WHEN 'approve' THEN
      v_status := 'approved';
      v_visibility := 'private';
    WHEN 'publish' THEN
      v_status := 'published';
      v_visibility := 'public';
    WHEN 'reject' THEN
      v_status := 'rejected';
      v_visibility := 'private';
    WHEN 'draft' THEN
      v_status := 'draft';
      v_visibility := 'private';
    ELSE
      RAISE EXCEPTION 'Decisión editorial inválida' USING ERRCODE = '22023';
  END CASE;

  UPDATE content.content_items
  SET status = v_status,
      visibility = v_visibility,
      published_at = CASE
        WHEN v_status = 'published' THEN coalesce(published_at, now())
        ELSE published_at
      END,
      updated_at = now()
  WHERE id = p_content_id
  RETURNING * INTO v_updated;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contenido no encontrado' USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'id', v_updated.id,
    'status', v_updated.status,
    'visibility', v_updated.visibility,
    'published_at', v_updated.published_at,
    'notes', nullif(btrim(coalesce(p_notes, '')), '')
  );
END;
$$;

REVOKE ALL ON FUNCTION api.admin_review_content(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION api.admin_review_content(uuid, uuid, text, text) TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Alineación comercial de planes, límites mensuales y retención (7d vs 180d)
--    free / personal_free: 2 originales, 2 procesados, 6 scripts, 0 voiceover, 7d
--    essential:            8 originales, 16 procesados, 20 scripts, 2 voiceover, 180d
--    business:             16 originales, 32 procesados, 40 scripts, 4 voiceover, 180d
--    growth:               24 originales, 48 procesados, 60 scripts, 7 voiceover, 180d
--    personal_premium:     24 originales, 48 procesados, 60 scripts, 7 voiceover, 180d (1:1 growth)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_plan RECORD;
  v_orig integer;
  v_proc integer;
  v_scripts integer;
  v_voice integer;
  v_retention_days integer;
BEGIN
  IF to_regclass('commerce.plans') IS NULL OR to_regclass('commerce.plan_limits') IS NULL THEN
    RETURN;
  END IF;

  FOR v_plan IN
    SELECT id, code
    FROM commerce.plans
    WHERE code IN ('free', 'personal_free', 'essential', 'business', 'growth', 'personal_premium')
  LOOP
    CASE v_plan.code
      WHEN 'free', 'personal_free' THEN
        v_orig := 2; v_proc := 2; v_scripts := 6; v_voice := 0; v_retention_days := 7;
      WHEN 'essential' THEN
        v_orig := 8; v_proc := 16; v_scripts := 20; v_voice := 2; v_retention_days := 180;
      WHEN 'business' THEN
        v_orig := 16; v_proc := 32; v_scripts := 40; v_voice := 4; v_retention_days := 180;
      WHEN 'growth', 'personal_premium' THEN
        v_orig := 24; v_proc := 48; v_scripts := 60; v_voice := 7; v_retention_days := 180;
    END CASE;

    -- Actualizar o insertar límites en commerce.plan_limits (por plan_id + resource_code)
    UPDATE commerce.plan_limits SET quantity = v_orig WHERE plan_id = v_plan.id AND resource_code = 'original_videos';
    IF NOT FOUND THEN
      INSERT INTO commerce.plan_limits (plan_id, resource_code, period_unit, quantity)
      VALUES (v_plan.id, 'original_videos', 'month', v_orig)
      ON CONFLICT DO NOTHING;
    END IF;

    UPDATE commerce.plan_limits SET quantity = v_proc WHERE plan_id = v_plan.id AND resource_code = 'processed_pieces';
    IF NOT FOUND THEN
      INSERT INTO commerce.plan_limits (plan_id, resource_code, period_unit, quantity)
      VALUES (v_plan.id, 'processed_pieces', 'month', v_proc)
      ON CONFLICT DO NOTHING;
    END IF;

    UPDATE commerce.plan_limits SET quantity = v_scripts WHERE plan_id = v_plan.id AND resource_code = 'speech_scripts';
    IF NOT FOUND THEN
      INSERT INTO commerce.plan_limits (plan_id, resource_code, period_unit, quantity)
      VALUES (v_plan.id, 'speech_scripts', 'month', v_scripts)
      ON CONFLICT DO NOTHING;
    END IF;

    UPDATE commerce.plan_limits SET quantity = v_voice WHERE plan_id = v_plan.id AND resource_code = 'voiceover_originals';
    IF NOT FOUND THEN
      INSERT INTO commerce.plan_limits (plan_id, resource_code, period_unit, quantity)
      VALUES (v_plan.id, 'voiceover_originals', 'month', v_voice)
      ON CONFLICT DO NOTHING;
    END IF;

    UPDATE commerce.plan_limits SET quantity = v_retention_days WHERE plan_id = v_plan.id AND resource_code = 'final_video_retention_days';
    IF NOT FOUND THEN
      INSERT INTO commerce.plan_limits (plan_id, resource_code, period_unit, quantity)
      VALUES (v_plan.id, 'final_video_retention_days', 'lifetime', v_retention_days)
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- Habilitar voiceover y branding para planes de pago (including essential y personal_premium)
  IF to_regclass('commerce.entitlements') IS NOT NULL THEN
    UPDATE commerce.entitlements e
    SET enabled = true
    FROM commerce.plans p
    WHERE e.plan_id = p.id
      AND p.code IN ('essential', 'business', 'growth', 'personal_premium')
      AND e.feature_code IN ('en_translation', 'brand_logo_overlay', 'cover_end_cards', 'voiceover_tts', 'manual_download');

    UPDATE commerce.entitlements e
    SET enabled = false
    FROM commerce.plans p
    WHERE e.plan_id = p.id
      AND p.code IN ('free', 'personal_free')
      AND e.feature_code IN ('en_translation', 'brand_logo_overlay', 'cover_end_cards', 'voiceover_tts');
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- NOTA OPERATIVA SOBRE CONTEO DE VISITANTE (3 CONTENIDOS):
-- Verifica manualmente en SQL Editor si tu función api.consume_visitor_content(...)
-- instalada previamente tenía umbral 10 (de MVP-004) y ajústalo a 3 para
-- mantener paridad estricta con Gateway (/api/feed, /api/places/:id) y Frontend.
-- NO se sobreescribe aquí automáticamente para no alterar definiciones previas de
-- tablas privadas de sesiones anónimas instaladas en migraciones 01-04.
-- ----------------------------------------------------------------------------

COMMIT;
