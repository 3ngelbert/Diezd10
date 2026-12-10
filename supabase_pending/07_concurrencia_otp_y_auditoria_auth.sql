-- ============================================================================
-- Diezd10 v1.2 — Migración incremental 07 (MVP-004)
-- Vinculación OTP <-> ticket/challenge, control de concurrencia y auditoría auth
-- ============================================================================
-- IMPORTANTE:
-- 1. NO ejecutar automáticamente desde el frontend ni scripts de build.
-- 2. Revisar y ejecutar manualmente en Supabase SQL Editor sobre el proyecto
--    donde ya están instalados 01, 03_04 y 05_otp_bridge_y_registro_correo.sql.
-- 3. Mantiene intacto el contrato de WF22:
--    api.confirm_whatsapp_challenge(p_token_hash, p_sender, p_event_id)
-- 4. No debilita RLS ni modifica tablas públicas ni datos comerciales.
-- ============================================================================

BEGIN;

SELECT pg_advisory_xact_lock(40100701);

-- ----------------------------------------------------------------------------
-- 1. Vincular private.whatsapp_internal_otps al ticket y al challenge exacto
-- ----------------------------------------------------------------------------
ALTER TABLE private.whatsapp_internal_otps
  ADD COLUMN IF NOT EXISTS ticket_id uuid REFERENCES private.whatsapp_otp_tickets(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS challenge_id uuid REFERENCES private.whatsapp_auth_challenges(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_internal_otps_ticket_unique
  ON private.whatsapp_internal_otps (ticket_id)
  WHERE ticket_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS whatsapp_internal_otps_challenge_idx
  ON private.whatsapp_internal_otps (challenge_id, created_at DESC)
  WHERE challenge_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. Tabla privada de auditoría técnica sanitizada (sin PII ni secretos)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.whatsapp_auth_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  correlation_id text NOT NULL CHECK (length(btrim(correlation_id)) BETWEEN 1 AND 120),
  challenge_id uuid,
  stage text NOT NULL CHECK (length(btrim(stage)) BETWEEN 1 AND 80),
  outcome text NOT NULL CHECK (outcome IN ('ok', 'pending', 'rejected', 'error')),
  error_code text CHECK (error_code IS NULL OR length(error_code) <= 80),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS whatsapp_auth_events_created_idx
  ON private.whatsapp_auth_events (created_at DESC);

CREATE INDEX IF NOT EXISTS whatsapp_auth_events_challenge_idx
  ON private.whatsapp_auth_events (challenge_id, created_at DESC)
  WHERE challenge_id IS NOT NULL;

ALTER TABLE private.whatsapp_auth_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.whatsapp_auth_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE private.whatsapp_auth_events TO service_role;

CREATE OR REPLACE FUNCTION api.log_whatsapp_auth_event(
  p_correlation_id text,
  p_challenge_id uuid,
  p_stage text,
  p_outcome text,
  p_error_code text DEFAULT NULL,
  p_detail jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_correlation_id IS NULL OR length(btrim(p_correlation_id)) = 0 OR p_stage IS NULL THEN
    RETURN;
  END IF;

  -- Retención acotada a 30 días
  DELETE FROM private.whatsapp_auth_events
  WHERE created_at < now() - interval '30 days';

  INSERT INTO private.whatsapp_auth_events (
    correlation_id,
    challenge_id,
    stage,
    outcome,
    error_code,
    detail
  )
  VALUES (
    left(btrim(p_correlation_id), 120),
    p_challenge_id,
    left(btrim(p_stage), 80),
    CASE WHEN p_outcome IN ('ok', 'pending', 'rejected', 'error') THEN p_outcome ELSE 'error' END,
    CASE WHEN p_error_code IS NULL THEN NULL ELSE left(btrim(p_error_code), 80) END,
    coalesce(p_detail, '{}'::jsonb)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Endurecimiento de emisión de boleto OTP (exclusión mutua por teléfono)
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

  -- Serializa emisiones simultáneas para el mismo teléfono
  PERFORM pg_advisory_xact_lock(hashtextextended(c.phone_e164, 40100702));

  -- Caduca boletos previos no usados del mismo teléfono para evitar cruces entre desafíos concurrentes
  UPDATE private.whatsapp_otp_tickets
  SET used_at = now()
  WHERE phone_e164 = c.phone_e164
    AND challenge_id <> c.id
    AND used_at IS NULL;

  -- Invalida OTPs internos previos no consumidos del mismo teléfono
  UPDATE private.whatsapp_internal_otps
  SET consumed_at = now()
  WHERE phone_e164 = c.phone_e164
    AND consumed_at IS NULL;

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
-- 4. Almacenamiento de OTP interno ligado al boleto y desafío exactos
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
  v_challenge_id uuid;
  v_ttl integer := greatest(30, least(coalesce(p_expires_seconds, 120), 300));
BEGIN
  IF ph IS NULL OR p_encrypted_otp IS NULL OR p_otp_hash IS NULL THEN
    RAISE EXCEPTION 'Datos OTP inválidos';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(ph, 40100702));

  SELECT t.id, t.challenge_id
  INTO v_ticket_id, v_challenge_id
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
  FOR UPDATE OF t;

  IF v_ticket_id IS NULL THEN
    RAISE EXCEPTION 'No existe boleto activo para recibir OTP';
  END IF;

  UPDATE private.whatsapp_otp_tickets
  SET used_at = now()
  WHERE id = v_ticket_id;

  DELETE FROM private.whatsapp_internal_otps
  WHERE expires_at < now() - interval '1 hour';

  INSERT INTO private.whatsapp_internal_otps (
    ticket_id,
    challenge_id,
    phone_e164,
    encrypted_otp,
    otp_hash,
    expires_at
  )
  VALUES (
    v_ticket_id,
    v_challenge_id,
    ph,
    p_encrypted_otp,
    p_otp_hash,
    now() + make_interval(secs => v_ttl)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Consumo único ligado al challenge_id exacto (además de firma previa)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION api.consume_whatsapp_internal_otp_for_challenge(
  p_challenge uuid,
  p_phone text
)
RETURNS TABLE (
  encrypted_otp text,
  otp_hash text,
  challenge_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  ph text := core.normalize_phone(p_phone);
  v_row private.whatsapp_internal_otps%ROWTYPE;
BEGIN
  IF p_challenge IS NULL OR ph IS NULL THEN
    RETURN;
  END IF;

  SELECT *
  INTO v_row
  FROM private.whatsapp_internal_otps o
  WHERE o.challenge_id = p_challenge
    AND o.phone_e164 = ph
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

  RETURN QUERY SELECT v_row.encrypted_otp, v_row.otp_hash, v_row.challenge_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Privilegios estrictos (únicamente service_role)
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  api.log_whatsapp_auth_event(text, uuid, text, text, text, jsonb),
  api.issue_whatsapp_otp_ticket(uuid, text),
  api.store_whatsapp_internal_otp(text, text, text, integer),
  api.consume_whatsapp_internal_otp_for_challenge(uuid, text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  api.log_whatsapp_auth_event(text, uuid, text, text, text, jsonb),
  api.issue_whatsapp_otp_ticket(uuid, text),
  api.store_whatsapp_internal_otp(text, text, text, integer),
  api.consume_whatsapp_internal_otp_for_challenge(uuid, text)
TO service_role;

COMMIT;

-- ============================================================================
-- ESTRATEGIA DE VERIFICACIÓN POST-EJECUCIÓN (ejecutar manualmente en SQL Editor)
-- ============================================================================
-- SELECT proname, proargnames
-- FROM pg_proc p
-- JOIN pg_namespace n ON n.oid = p.pronamespace
-- WHERE n.nspname = 'api'
--   AND proname IN (
--     'issue_whatsapp_otp_ticket',
--     'store_whatsapp_internal_otp',
--     'consume_whatsapp_internal_otp_for_challenge',
--     'log_whatsapp_auth_event'
--   );
--
-- ESTRATEGIA DE REVERSIÓN (solo en caso necesario):
-- DROP FUNCTION IF EXISTS api.consume_whatsapp_internal_otp_for_challenge(uuid, text);
-- DROP FUNCTION IF EXISTS api.log_whatsapp_auth_event(text, uuid, text, text, text, jsonb);
-- DROP TABLE IF EXISTS private.whatsapp_auth_events;
-- ALTER TABLE private.whatsapp_internal_otps DROP COLUMN IF EXISTS ticket_id, DROP COLUMN IF EXISTS challenge_id;
-- (y reaplicar funciones 2 y 3 de supabase_pending/05_otp_bridge_y_registro_correo.sql)
-- ============================================================================
