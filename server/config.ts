import crypto from 'node:crypto';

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
  };
}

export function getServiceReadiness(cfg = getServerConfig()) {
  const supabasePublicReady = Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const supabaseAdminReady = Boolean(cfg.supabaseUrl && cfg.supabaseServiceRoleKey);
  const sendSmsHookConfigured = Boolean(cfg.sendSmsHookSecret);
  const sessionSecretConfigured = Boolean(process.env.D10_SESSION_SECRET?.trim());

  return {
    supabasePublicReady,
    supabaseAdminReady,
    authEmailReady: supabasePublicReady,
    authWhatsAppChallengeReady: supabaseAdminReady,
    sendSmsHookConfigured,
    sessionSecretConfigured,
    whatsappReceiver: cfg.whatsappReceiver,
  };
}
