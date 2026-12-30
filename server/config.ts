import crypto from 'node:crypto';
import { privateProviderReadiness } from './privateProviders.js';

// Ephemeral fallback strictly when D10_SESSION_SECRET env var is omitted in local/unconfigured dev
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

export interface ServerConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  whatsappReceiver: string;
  sessionSecret: string;
  sendSmsHookSecret: string;
  reviewAccessKey: string;
  appUrl: string;
  isProduction: boolean;
  videoMaxUploadMb: number;
  videoMaxDurationSec: number;
}

export function getServerConfig(): ServerConfig {
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).trim().replace(/\/+$/, '');

  const supabaseAnonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const supabaseServiceRoleKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  ).trim();

  const rawReceiver = (process.env.D10_WHATSAPP_RECEIVER || '524731000399')
    .replace(/\D/g, '');
  const whatsappReceiver = rawReceiver || '524731000399';

  const sessionSecret = (
    process.env.D10_SESSION_SECRET || EPHEMERAL_FALLBACK_SECRET
  ).trim();

  const sendSmsHookSecret = (
    process.env.SUPABASE_SEND_SMS_HOOK_SECRET || ''
  ).trim();

  const reviewAccessKey = (process.env.D10_REVIEW_ACCESS_KEY || '').trim();
  const appUrl = (process.env.APP_URL || '').trim();
  const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

  const rawMaxMb = Number(process.env.D10_VIDEO_MAX_UPLOAD_MB);
  const videoMaxUploadMb =
    Number.isFinite(rawMaxMb) && rawMaxMb >= 5 ? Math.min(250, Math.floor(rawMaxMb)) : 100;

  const rawMaxDur = Number(process.env.D10_VIDEO_MAX_DURATION_SEC);
  const videoMaxDurationSec =
    Number.isFinite(rawMaxDur) && rawMaxDur >= 15 ? Math.min(600, Math.floor(rawMaxDur)) : 180;

  return {
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    whatsappReceiver,
    sessionSecret,
    sendSmsHookSecret,
    reviewAccessKey,
    appUrl,
    isProduction,
    videoMaxUploadMb,
    videoMaxDurationSec,
  };
}

export function isValidHttpUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getServiceReadiness(cfg = getServerConfig()) {
  const validUrl = isValidHttpUrl(cfg.supabaseUrl);
  const supabasePublicReady = Boolean(validUrl && cfg.supabaseAnonKey);
  const supabaseAdminReady = Boolean(validUrl && cfg.supabaseServiceRoleKey);
  const sendSmsHookConfigured = Boolean(cfg.sendSmsHookSecret);
  const sessionSecretConfigured = Boolean(process.env.D10_SESSION_SECRET?.trim());
  const providers = privateProviderReadiness();

  return {
    supabasePublicReady,
    supabaseAdminReady,
    authEmailReady: supabasePublicReady,
    authWhatsAppChallengeReady: supabaseAdminReady,
    sendSmsHookConfigured,
    sessionSecretConfigured,
    whatsappReceiver: cfg.whatsappReceiver,
    privateProviders: {
      r2: providers.r2,
      groq: providers.groq,
      openrouter: providers.openrouter,
      openaiFallback: providers.openaiFallback,
      openaiEmbeddings: providers.openaiEmbeddings,
      ffmpegService: providers.ffmpegService,
      stripeTest: providers.stripeTest,
      n8nAdminImport: providers.n8nAdminImport,
    },
  };
}

export function getSafeRuntimeDiagnostics(cfg = getServerConfig()) {
  return {
    nodeVersion: process.version,
    nodeEnv: process.env.NODE_ENV || 'development',
    vercel: Boolean(process.env.VERCEL),
    vercelEnv: process.env.VERCEL_ENV || null,
    readiness: getServiceReadiness(cfg),
  };
}
