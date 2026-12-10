-- ============================================================================
-- Diezd10 v1.2 — Migración incremental 05
-- Puente Send SMS Hook (OTP sin salida) + Verificación de @usuario + Perfil correo
-- ============================================================================
-- IMPORTANTE:
-- 1. NO ejecutar desde el frontend ni automáticamente.
-- 2. Revisar y ejecutar manualmente en Supabase SQL Editor sobre el proyecto
--    donde ya están instalados 01_instalacion y 03_04_actualizacion_v1_2.
-- 3. No modifica tablas existentes ni degrada las políticas RLS actuales.
-- ============================================================================

BEGIN;

SELECT pg_advisory_xact_lock(40100501);

-- ----------------------------------------------------------------------------
-- 1. Tablas privadas para boletos cortos de emisión y puente Send SMS Hook
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.whatsapp_otp_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES private.whatsapp_auth_challenges(id) ON DELETE CASCADE,
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 minutes'),
  used_at timestamptz,
  UNIQUE (challenge_id)
);

CREATE INDEX IF NOT EXISTS whatsapp_otp_tickets_phone_idx
  ON private.whatsapp_otp_tickets (phone_e164, expires_at DESC);

ALTER TABLE private.whatsapp_otp_tickets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.whatsapp_otp_tickets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.whatsapp_otp_tickets TO service_role;

CREATE TABLE IF NOT EXISTS private.whatsapp_internal_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  encrypted_otp text NOT NULL CHECK (length(btrim(encrypted_otp)) BETWEEN 8 AND 512),
  otp_hash text NOT NULL CHECK (otp_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '2 minutes'),
  consumed_at timestamptz
);

CREATE INDEX IF NOT EXISTS whatsapp_internal_otps_phone_idx
  ON private.whatsapp_internal_otps (phone_e164, created_at DESC);

ALTER TABLE private.whatsapp_internal_otps ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.whatsapp_internal_otps FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE private.whatsapp_internal_otps TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Emitir boleto de 120 s tras reto WhatsApp confirmado por WF22
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.issue_whatsapp_otp_ticket(
  p_challenge uuid,
  p_browser_hash text
)
RETURNS TABLE (
  phone_e164 text,
  challenge_id uuid,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  c private.whatsapp_auth_challenges%ROWTYPE;
  v_exp timestamptz := now() + interval '2 minutes';
BEGIN
  IF p_challenge IS NULL OR p_browser_hash IS NULL THEN
    RAISE EXCEPTION 'Solicitud inválida';
  END IF;

  SELECT *
  INTO c
  FROM private.whatsapp_auth_challenges
  WHERE id = p_challenge
    AND browser_hash = p_browser_hash
  FOR UPDATE;

  IF NOT FOUND OR c.expires_at <= now() OR c.confirmed_at IS NULL OR c.consumed_at IS NOT NULL THEN
    RAISE EXCEPTION 'La verificación de WhatsApp no está confirmada o expiró';
  END IF;

  DELETE FROM private.whatsapp_otp_tickets
  WHERE expires_at < now() - interval '1 hour';

  INSERT INTO private.whatsapp_otp_tickets (challenge_id, phone_e164, created_at, expires_at, used_at)
  VALUES (c.id, c.phone_e164, now(), v_exp, NULL)
  ON CONFLICT ON CONSTRAINT whatsapp_otp_tickets_challenge_id_key
  DO UPDATE SET
    phone_e164 = EXCLUDED.phone_e164,
    created_at = now(),
    expires_at = EXCLUDED.expires_at,
    used_at = NULL;

  RETURN QUERY SELECT c.phone_e164, c.id, v_exp;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Almacenar OTP cifrado emitido por Supabase Send SMS Hook (solo si hay boleto activo)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.store_whatsapp_internal_otp(
  p_phone text,
  p_encrypted_otp text,
  p_otp_hash text,
  p_expires_seconds integer DEFAULT 120
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ph text := core.normalize_phone(p_phone);
  v_ticket_id uuid;
  v_ttl integer := greatest(30, least(coalesce(p_expires_seconds, 120), 300));
BEGIN
  IF ph IS NULL OR p_encrypted_otp IS NULL OR p_otp_hash IS NULL THEN
    RAISE EXCEPTION 'Datos OTP inválidos';
  END IF;

  SELECT t.id
  INTO v_ticket_id
  FROM private.whatsapp_otp_tickets t
  JOIN private.whatsapp_auth_challenges c ON c.id = t.challenge_id
  WHERE t.phone_e164 = ph
    AND t.used_at IS NULL
    AND t.expires_at > now()
    AND c.confirmed_at IS NOT NULL
    AND c.consumed_at IS NULL
    AND c.expires_at > now()
  ORDER BY t.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_ticket_id IS NULL THEN
    RAISE EXCEPTION 'No existe boleto activo para recibir OTP';
  END IF;

  UPDATE private.whatsapp_otp_tickets
  SET used_at = now()
  WHERE id = v_ticket_id;

  DELETE FROM private.whatsapp_internal_otps
  WHERE expires_at < now() - interval '1 hour';

  INSERT INTO private.whatsapp_internal_otps (
    phone_e164,
    encrypted_otp,
    otp_hash,
    expires_at
  )
  VALUES (
    ph,
    p_encrypted_otp,
    p_otp_hash,
    now() + make_interval(secs => v_ttl)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Consumir OTP cifrado una sola vez desde el backend
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.consume_whatsapp_internal_otp(p_phone text)
RETURNS TABLE (
  encrypted_otp text,
  otp_hash text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ph text := core.normalize_phone(p_phone);
  v_row private.whatsapp_internal_otps%ROWTYPE;
BEGIN
  IF ph IS NULL THEN
    RETURN;
  END IF;

  SELECT *
  INTO v_row
  FROM private.whatsapp_internal_otps o
  WHERE o.phone_e164 = ph
    AND o.consumed_at IS NULL
    AND o.expires_at > now()
  ORDER BY o.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE private.whatsapp_internal_otps
  SET consumed_at = now()
  WHERE id = v_row.id;

  RETURN QUERY SELECT v_row.encrypted_otp, v_row.otp_hash;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Validación real de disponibilidad de @usuario (backend -> service_role)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.check_username_available(p_username text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  clean text := lower(btrim(coalesce(p_username, '')));
  reserved text[] := ARRAY[
    'admin','administrator','api','auth','business','d10','diezd10',
    'help','moderator','null','official','root','soporte','support',
    'system','undefined','guanajuato'
  ];
BEGIN
  IF clean !~ '^[a-z0-9_][a-z0-9_.]{2,29}$' THEN
    RETURN false;
  END IF;
  IF clean LIKE '%..%' OR right(clean, 1) = '.' THEN
    RETURN false;
  END IF;
  IF clean = ANY(reserved) THEN
    RETURN false;
  END IF;

  RETURN NOT EXISTS (
    SELECT 1
    FROM core.profiles p
    WHERE lower(p.username) = clean
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Sincronización de perfil para cuentas por correo (NUNCA marca whatsapp_verified_at)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.register_email_profile(
  p_full_name text,
  p_username text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_clean_name text := btrim(coalesce(p_full_name, ''));
  v_clean_user text := lower(btrim(coalesce(p_username, '')));
  v_existing core.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticación requerida';
  END IF;

  SELECT u.email, u.email_confirmed_at
  INTO v_email, v_confirmed
  FROM auth.users u
  WHERE u.id = v_uid;

  IF v_email IS NULL OR v_confirmed IS NULL THEN
    RAISE EXCEPTION 'Confirma tu correo electrónico antes de registrar tu perfil';
  END IF;

  IF length(v_clean_name) < 1 OR length(v_clean_name) > 160 THEN
    RAISE EXCEPTION 'Nombre inválido';
  END IF;

  IF v_clean_user !~ '^[a-z0-9_][a-z0-9_.]{2,29}$'
     OR v_clean_user LIKE '%..%'
     OR right(v_clean_user, 1) = '.' THEN
    RAISE EXCEPTION 'Nombre de usuario inválido';
  END IF;

  SELECT * INTO v_existing FROM core.profiles WHERE id = v_uid FOR UPDATE;

  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM core.profiles WHERE lower(username) = v_clean_user) THEN
      RAISE EXCEPTION 'El nombre de usuario ya está ocupado';
    END IF;

    INSERT INTO core.profiles (id, full_name, email, username, whatsapp_verified_at)
    VALUES (v_uid, v_clean_name, v_email, v_clean_user, NULL);
  ELSE
    UPDATE core.profiles
    SET full_name = coalesce(nullif(v_clean_name, ''), full_name),
        email = coalesce(email, v_email),
        updated_at = now()
    WHERE id = v_uid;
  END IF;

  INSERT INTO private.user_app_settings (user_id)
  VALUES (v_uid)
  ON CONFLICT DO NOTHING;

  RETURN v_uid;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Endurecimiento de privilegios de funciones
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  api.issue_whatsapp_otp_ticket(uuid, text),
  api.store_whatsapp_internal_otp(text, text, text, integer),
  api.consume_whatsapp_internal_otp(text),
  api.check_username_available(text),
  api.register_email_profile(text, text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  api.issue_whatsapp_otp_ticket(uuid, text),
  api.store_whatsapp_internal_otp(text, text, text, integer),
  api.consume_whatsapp_internal_otp(text),
  api.check_username_available(text)
TO service_role;

GRANT EXECUTE ON FUNCTION api.register_email_profile(text, text) TO authenticated;

COMMIT;
