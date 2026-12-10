-- ============================================================================
-- Diezd10 v1.2 — Migración incremental 09 (MVP-004.1)
-- Soporte real de inicio de sesión WhatsApp para usuarios existentes
-- ============================================================================
-- IMPORTANTE:
-- 1. NO ejecutar automáticamente desde el frontend ni scripts de build.
-- 2. Revisar y ejecutar manualmente en Supabase SQL Editor sobre el proyecto
--    donde ya están instalados 01, 03_04, 05, 07 y la corrección 08.
-- 3. NO sobrescribe api.issue_whatsapp_otp_ticket (preserva corrección 08).
-- 4. Mantiene intacto el contrato de WF22:
--    api.confirm_whatsapp_challenge(p_token_hash, p_sender, p_event_id)
-- 5. No debilita RLS ni elimina cuentas ni datos existentes.
-- ============================================================================

BEGIN;

SELECT pg_advisory_xact_lock(40100901);

-- ----------------------------------------------------------------------------
-- 1. Extender private.whatsapp_auth_challenges para distinguir login vs signup
--    y permitir desafíos de inicio de sesión sin nombre ni @usuario.
-- ----------------------------------------------------------------------------
ALTER TABLE private.whatsapp_auth_challenges
  ADD COLUMN IF NOT EXISTS auth_intent text NOT NULL DEFAULT 'signup';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'd10_challenge_auth_intent_check'
      AND conrelid = 'private.whatsapp_auth_challenges'::regclass
  ) THEN
    ALTER TABLE private.whatsapp_auth_challenges
      ADD CONSTRAINT d10_challenge_auth_intent_check
      CHECK (auth_intent IN ('login', 'signup'));
  END IF;
END $$;

ALTER TABLE private.whatsapp_auth_challenges
  ALTER COLUMN requested_name DROP NOT NULL,
  ALTER COLUMN requested_username DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'd10_challenge_intent_fields'
      AND conrelid = 'private.whatsapp_auth_challenges'::regclass
  ) THEN
    ALTER TABLE private.whatsapp_auth_challenges
      ADD CONSTRAINT d10_challenge_intent_fields
      CHECK (
        auth_intent = 'login'
        OR (requested_name IS NOT NULL AND requested_username IS NOT NULL)
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Nueva función v2 para iniciar desafíos explícitos de 'login' o 'signup'
--    - En 'login', no solicita nombre ni @usuario y NO revela si el teléfono
--      está registrado antes de verificar el control real vía WhatsApp.
--    - Conserva api.begin_whatsapp_challenge(...) original intacta.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.begin_whatsapp_challenge_v2(
  p_phone text,
  p_intent text,
  p_name text,
  p_username text,
  p_token_hash text,
  p_browser_hash text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ph text := core.normalize_phone(p_phone);
  v_intent text := lower(btrim(coalesce(p_intent, 'signup')));
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_username text := nullif(lower(btrim(coalesce(p_username, ''))), '');
  v_id uuid;
BEGIN
  IF ph IS NULL OR p_token_hash IS NULL OR p_browser_hash IS NULL THEN
    RAISE EXCEPTION 'Solicitud inválida';
  END IF;

  IF v_intent NOT IN ('login', 'signup') THEN
    RAISE EXCEPTION 'Intención de autenticación inválida';
  END IF;

  IF v_intent = 'signup' THEN
    IF v_name IS NULL OR v_username IS NULL THEN
      RAISE EXCEPTION 'Nombre y usuario requeridos para registro';
    END IF;
  ELSE
    -- En inicio de sesión no se almacenan ni sobreescriben nombre ni @usuario
    v_name := NULL;
    v_username := NULL;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(ph, 401004));

  IF (
    SELECT count(*)
    FROM private.whatsapp_auth_challenges
    WHERE phone_e164 = ph
      AND created_at > now() - interval '1 hour'
  ) >= 5 THEN
    RAISE EXCEPTION 'Intenta más tarde';
  END IF;

  INSERT INTO private.whatsapp_auth_challenges (
    phone_e164,
    auth_intent,
    requested_name,
    requested_username,
    token_hash,
    browser_hash
  )
  VALUES (
    ph,
    v_intent,
    v_name,
    v_username,
    p_token_hash,
    p_browser_hash
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Metadatos y cierre seguro del desafío (solo service_role)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.get_whatsapp_challenge_meta(
  p_challenge uuid,
  p_browser_hash text
)
RETURNS TABLE (
  auth_intent text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.auth_intent
  FROM private.whatsapp_auth_challenges c
  WHERE c.id = p_challenge
    AND c.browser_hash = p_browser_hash;
$$;

CREATE OR REPLACE FUNCTION api.close_whatsapp_challenge(
  p_challenge uuid,
  p_browser_hash text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE private.whatsapp_auth_challenges
  SET consumed_at = least(now(), expires_at)
  WHERE id = p_challenge
    AND browser_hash = p_browser_hash
    AND confirmed_at IS NOT NULL
    AND consumed_at IS NULL;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Actualizar api.complete_whatsapp_identity para respetar login vs signup:
--    - En 'login': exige perfil existente verificado, conserva su UUID, nombre
--      y @usuario intactos, y nunca crea cuentas ni perfiles nuevos.
--    - En 'signup': si el número ya tenía cuenta verificada, recupera su
--      identidad sin crear duplicados.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.complete_whatsapp_identity(
  p_challenge uuid,
  p_browser_hash text,
  p_auth_user uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c private.whatsapp_auth_challenges%ROWTYPE;
  existing core.profiles%ROWTYPE;
  o uuid;
  ph text;
BEGIN
  SELECT *
  INTO c
  FROM private.whatsapp_auth_challenges
  WHERE id = p_challenge
    AND browser_hash = p_browser_hash
  FOR UPDATE;

  IF NOT FOUND OR c.expires_at <= now() OR c.confirmed_at IS NULL OR c.consumed_at IS NOT NULL THEN
    RAISE EXCEPTION 'Solicitud no válida';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(c.phone_e164, 401005));

  SELECT core.normalize_phone(phone)
  INTO ph
  FROM auth.users
  WHERE id = p_auth_user
    AND phone_confirmed_at IS NOT NULL;

  IF ph IS DISTINCT FROM c.phone_e164 THEN
    RAISE EXCEPTION 'Auth no coincide con el remitente';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM core.profiles
    WHERE whatsapp_e164 = ph
      AND id <> p_auth_user
      AND whatsapp_verified_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Identidad ya vinculada; recuperación asistida';
  END IF;

  SELECT *
  INTO existing
  FROM core.profiles
  WHERE id = p_auth_user
  FOR UPDATE;

  IF FOUND AND existing.whatsapp_verified_at IS NOT NULL AND existing.whatsapp_e164 IS DISTINCT FROM ph THEN
    RAISE EXCEPTION 'Cambio de número requiere revisión';
  END IF;

  IF c.auth_intent = 'login' THEN
    IF NOT FOUND OR existing.username IS NULL OR existing.whatsapp_verified_at IS NULL THEN
      RAISE EXCEPTION 'Cuenta no encontrada para inicio de sesión';
    END IF;

    UPDATE core.profiles
    SET updated_at = now()
    WHERE id = p_auth_user;
  ELSE
    IF NOT FOUND OR existing.username IS NULL THEN
      IF c.requested_name IS NULL OR c.requested_username IS NULL THEN
        RAISE EXCEPTION 'Solicitud no válida';
      END IF;

      INSERT INTO core.profiles (
        id,
        full_name,
        whatsapp_e164,
        username,
        whatsapp_verified_at
      )
      VALUES (
        p_auth_user,
        c.requested_name,
        ph,
        c.requested_username,
        now()
      )
      ON CONFLICT (id) DO UPDATE SET
        whatsapp_e164 = EXCLUDED.whatsapp_e164,
        username = EXCLUDED.username,
        whatsapp_verified_at = EXCLUDED.whatsapp_verified_at,
        updated_at = now();
    ELSE
      -- Si el teléfono ya contaba con perfil, se recupera sin sobrescribir nombre ni @usuario
      UPDATE core.profiles
      SET whatsapp_e164 = ph,
          whatsapp_verified_at = coalesce(whatsapp_verified_at, now()),
          updated_at = now()
      WHERE id = p_auth_user;
    END IF;
  END IF;

  INSERT INTO private.user_app_settings (user_id)
  VALUES (p_auth_user)
  ON CONFLICT DO NOTHING;

  o := core.ensure_personal_workspace(p_auth_user);

  UPDATE private.whatsapp_auth_challenges
  SET consumed_at = now(),
      auth_user_id = p_auth_user
  WHERE id = c.id;

  RETURN o;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Privilegios estrictos (únicamente service_role)
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  api.begin_whatsapp_challenge_v2(text, text, text, text, text, text),
  api.get_whatsapp_challenge_meta(uuid, text),
  api.close_whatsapp_challenge(uuid, text),
  api.complete_whatsapp_identity(uuid, text, uuid)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  api.begin_whatsapp_challenge_v2(text, text, text, text, text, text),
  api.get_whatsapp_challenge_meta(uuid, text),
  api.close_whatsapp_challenge(uuid, text),
  api.complete_whatsapp_identity(uuid, text, uuid)
TO service_role;

COMMIT;

-- ============================================================================
-- ESTRATEGIA DE VERIFICACIÓN POST-EJECUCIÓN (ejecutar manualmente en SQL Editor)
-- ============================================================================
-- SELECT column_name, is_nullable, column_default
-- FROM information_schema.columns
-- WHERE table_schema = 'private'
--   AND table_name = 'whatsapp_auth_challenges'
--   AND column_name IN ('auth_intent', 'requested_name', 'requested_username');
--
-- SELECT proname, proargnames
-- FROM pg_proc p
-- JOIN pg_namespace n ON n.oid = p.pronamespace
-- WHERE n.nspname = 'api'
--   AND proname IN (
--     'begin_whatsapp_challenge_v2',
--     'get_whatsapp_challenge_meta',
--     'close_whatsapp_challenge',
--     'complete_whatsapp_identity',
--     'issue_whatsapp_otp_ticket'
--   );
--
-- ESTRATEGIA DE REVERSIÓN (solo en caso necesario):
-- DROP FUNCTION IF EXISTS api.begin_whatsapp_challenge_v2(text, text, text, text, text, text);
-- DROP FUNCTION IF EXISTS api.get_whatsapp_challenge_meta(uuid, text);
-- DROP FUNCTION IF EXISTS api.close_whatsapp_challenge(uuid, text);
-- ALTER TABLE private.whatsapp_auth_challenges DROP CONSTRAINT IF EXISTS d10_challenge_intent_fields;
-- ALTER TABLE private.whatsapp_auth_challenges DROP CONSTRAINT IF EXISTS d10_challenge_auth_intent_check;
-- (y reaplicar api.complete_whatsapp_identity original de Diezd10_03_04_actualizacion_v1_2.sql)
-- ============================================================================
