import crypto from 'node:crypto';
import type { Request } from 'express';
import { getSupabaseAdmin } from './supabaseAdmin.js';

export type WhatsAppAuthStage =
  | 'whatsapp_start_success'
  | 'whatsapp_status_pending'
  | 'whatsapp_status_confirmed'
  | 'whatsapp_complete_received'
  | 'whatsapp_otp_ticket_requested'
  | 'whatsapp_otp_ticket_created'
  | 'whatsapp_signin_otp_requested'
  | 'whatsapp_sms_hook_received'
  | 'whatsapp_sms_hook_verified'
  | 'whatsapp_internal_otp_stored'
  | 'whatsapp_internal_otp_consumed'
  | 'whatsapp_verify_otp_success'
  | 'whatsapp_identity_completed'
  | 'whatsapp_session_established'
  | 'whatsapp_auth_error';

export type AuthEventOutcome = 'ok' | 'pending' | 'rejected' | 'error';

export function getCorrelationId(req: Request): string {
  const fromHeader =
    (req.headers['x-correlation-id'] as string | undefined) ||
    (req.headers['x-vercel-id'] as string | undefined) ||
    (req.headers['x-request-id'] as string | undefined) ||
    (req.headers['webhook-id'] as string | undefined);
  if (fromHeader && typeof fromHeader === 'string' && fromHeader.trim()) {
    return fromHeader.trim().slice(0, 120);
  }
  return crypto.randomUUID();
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Emits structured, sanitized auth lifecycle logs without ever exposing:
 * phone numbers, OTPs, challenge tokens, browser hashes, JWTs, service keys, or raw webhook bodies.
 */
export async function recordAuthStageEvent(params: {
  correlationId: string;
  stage: WhatsAppAuthStage;
  outcome: AuthEventOutcome;
  challengeId?: string | null;
  errorCode?: string | null;
  detail?: Record<string, string | number | boolean | null>;
  persistToDb?: boolean;
}): Promise<void> {
  const challengeUuid =
    params.challengeId && UUID_REGEX.test(params.challengeId) ? params.challengeId : null;

  const record = {
    timestamp: new Date().toISOString(),
    correlationId: params.correlationId,
    challengeId: challengeUuid,
    stage: params.stage,
    outcome: params.outcome,
    ...(params.errorCode ? { errorCode: params.errorCode } : {}),
    ...(params.detail ? { detail: params.detail } : {}),
  };

  if (params.outcome === 'error' || params.outcome === 'rejected') {
    console.error('[d10-auth-event]', JSON.stringify(record));
  } else {
    console.info('[d10-auth-event]', JSON.stringify(record));
  }

  if (params.persistToDb === false) {
    return;
  }

  // Optional non-blocking persistence in private.whatsapp_auth_events when migration 07 is installed
  const admin = getSupabaseAdmin();
  if (!admin) return;
  try {
    await admin.rpc('log_whatsapp_auth_event', {
      p_correlation_id: params.correlationId,
      p_challenge_id: challengeUuid,
      p_stage: params.stage,
      p_outcome: params.outcome,
      p_error_code: params.errorCode || null,
      p_detail: params.detail || {},
    });
  } catch {
    // Migration 07 optional: never interrupt auth flow if log table/RPC is not installed yet
  }
}
