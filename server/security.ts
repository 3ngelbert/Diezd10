import crypto from 'node:crypto';
import type { Request, Response } from 'express';

export const VISITOR_SESSION_COOKIE = 'd10_vs';
export const WA_BROWSER_COOKIE = 'd10_wa_browser';

const USERNAME_REGEX = /^[a-z0-9_][a-z0-9_.]{2,29}$/;

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'api',
  'app',
  'auth',
  'business',
  'd10',
  'd10admin',
  'd10business',
  'diezd10',
  'help',
  'info',
  'mod',
  'moderator',
  'oficial',
  'root',
  'security',
  'soporte',
  'staff',
  'support',
  'system',
  'whatsapp',
]);

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function generateRandomHex(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Generates exact 67-character token expected by n8n WF22 regex:
 * /D10[0-9a-fA-F]{64}(?![0-9a-fA-F])/
 */
export function generateWhatsAppChallengeToken(): {
  token: string;
  tokenHash: string;
} {
  const token = `D10${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = sha256Hex(token);
  return { token, tokenHash };
}

/**
 * Mirrors SQL core.normalize_phone(p_phone):
 * - Strips non-digits
 * - Adapts Mexican 521 + 10 digits -> 52 + 10 digits
 * - Validates E.164 digit range (8..15 digits, cannot start with 0)
 */
export function normalizePhoneE164(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let digits = raw.replace(/\D/g, '');
  if (/^521\d{10}$/.test(digits)) {
    digits = `52${digits.slice(3)}`;
  }
  if (!/^[1-9]\d{7,14}$/.test(digits)) {
    return null;
  }
  return `+${digits}`;
}

export function normalizeAndValidateUsername(raw: string): {
  valid: boolean;
  username: string;
  reason?: string;
} {
  if (!raw || typeof raw !== 'string') {
    return { valid: false, username: '', reason: 'Elige un nombre de usuario.' };
  }
  const username = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!USERNAME_REGEX.test(username)) {
    return {
      valid: false,
      username,
      reason:
        'El usuario debe tener entre 3 y 30 caracteres (minúsculas, números, punto o guion bajo, iniciando con letra, número o _).',
    };
  }
  if (username.includes('..') || username.endsWith('.')) {
    return {
      valid: false,
      username,
      reason: 'El usuario no puede terminar en punto ni contener puntos consecutivos.',
    };
  }
  if (RESERVED_USERNAMES.has(username)) {
    return {
      valid: false,
      username,
      reason: 'Ese nombre de usuario está reservado.',
    };
  }
  return { valid: true, username };
}

export function sanitizeDisplayName(raw: string): {
  valid: boolean;
  name: string;
  reason?: string;
} {
  if (!raw || typeof raw !== 'string') {
    return { valid: false, name: '', reason: 'Ingresa tu nombre.' };
  }
  // Strip control characters and newlines so WhatsApp message parsing stays single-line clean
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length < 1 || cleaned.length > 80) {
    return {
      valid: false,
      name: cleaned,
      reason: 'Tu nombre debe tener entre 1 y 80 caracteres.',
    };
  }
  if (/D10[0-9a-fA-F]{8,}/i.test(cleaned)) {
    return {
      valid: false,
      name: cleaned,
      reason: 'El nombre contiene una secuencia reservada.',
    };
  }
  return { valid: true, name: cleaned };
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  const origin = req.headers.origin;
  return typeof origin === 'string' && origin.startsWith('https://');
}

export function isCrossSiteIframeRequest(req: Request): boolean {
  const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  const fetchDest = String(req.headers['sec-fetch-dest'] || '').toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (fetchSite === 'cross-site' || fetchDest === 'iframe') return true;
  return host.endsWith('.run.app') || host.endsWith('.googleusercontent.com');
}

export function appendSetCookie(
  res: Response,
  name: string,
  value: string,
  options: {
    maxAgeSeconds: number;
    secure: boolean;
    crossSiteIframe?: boolean;
  }
): void {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`,
    'HttpOnly',
  ];
  if (options.secure) {
    parts.push('Secure');
    if (options.crossSiteIframe) {
      parts.push('SameSite=None', 'Partitioned');
    } else {
      parts.push('SameSite=Lax');
    }
  } else {
    parts.push('SameSite=Lax');
  }
  const existing = res.getHeader('Set-Cookie');
  const next = Array.isArray(existing)
    ? [...existing.map(String), parts.join('; ')]
    : existing
      ? [String(existing), parts.join('; ')]
      : [parts.join('; ')];
  res.setHeader('Set-Cookie', next);
}

/**
 * Encrypts short-lived OTP payload with AES-256-GCM so zero plaintext OTPs touch disk/DB
 * and stateless Vercel functions can securely exchange the single-use hook OTP.
 */
function deriveAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`d10-otp-aes:${secret}`, 'utf8').digest();
}

export function encryptOtpForDb(otp: string, secret: string): string {
  const key = deriveAesKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(otp, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${enc.toString('hex')}`;
}

export function decryptOtpFromDb(payload: string, secret: string): string | null {
  try {
    const parts = payload.split('.');
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const enc = Buffer.from(parts[2], 'hex');
    const key = deriveAesKey(secret);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(enc), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return null;
  }
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Standard Webhooks signature emitted by Supabase Auth Send SMS Hook.
 * Supports `v1,whsec_<base64>`, `whsec_<base64>`, and raw `<secret>` formats safely.
 */
export function verifyStandardWebhookSignature(params: {
  rawBody: string;
  webhookId: string | undefined;
  webhookTimestamp: string | undefined;
  webhookSignature: string | undefined;
  secret: string;
}): boolean {
  const { rawBody, webhookId, webhookTimestamp, webhookSignature, secret } = params;
  if (!secret || !webhookId || !webhookTimestamp || !webhookSignature) return false;

  const tsNum = Number(webhookTimestamp);
  if (!Number.isFinite(tsNum)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > 300) return false;

  const rawKey = secret.startsWith('v1,whsec_')
    ? Buffer.from(secret.slice('v1,whsec_'.length), 'base64')
    : secret.startsWith('whsec_')
      ? Buffer.from(secret.slice('whsec_'.length), 'base64')
      : Buffer.from(secret, 'utf8');

  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const expectedSig = crypto
    .createHmac('sha256', rawKey)
    .update(signedContent, 'utf8')
    .digest('base64');

  const candidates = webhookSignature
    .split(/\s+/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    const [version, sigValue] = candidate.includes(',')
      ? candidate.split(',', 2)
      : ['v1', candidate];
    if (version !== 'v1' || !sigValue) continue;
    if (constantTimeStringEqual(sigValue, expectedSig)) {
      return true;
    }
  }
  return false;
}

/**
 * Validates that browser requests originate from our host or allowed Diezd10 / Vercel / preview hosts.
 * Supports comma-separated `D10_ALLOWED_ORIGIN` values. Never returns wildcard `*`.
 */
function isHostExplicitlyAllowed(originHost: string, hostHeader: string): boolean {
  if (!originHost) return false;
  if (hostHeader && originHost === hostHeader) return true;
  if (
    originHost === 'diezd10.com' ||
    originHost === 'www.diezd10.com' ||
    originHost === 'diezd10.vercel.app' ||
    originHost.endsWith('.vercel.app') ||
    originHost.endsWith('.run.app') ||
    originHost.endsWith('.googleusercontent.com') ||
    originHost.startsWith('localhost:') ||
    originHost.startsWith('127.0.0.1:')
  ) {
    return true;
  }

  const extraRaw = (process.env.D10_ALLOWED_ORIGIN || '').trim();
  if (!extraRaw) return false;
  for (const item of extraRaw.split(',')) {
    const cleaned = item.trim();
    if (!cleaned) continue;
    try {
      const parsedHost = cleaned.includes('://')
        ? new URL(cleaned).host.toLowerCase()
        : cleaned.toLowerCase();
      if (parsedHost === originHost) return true;
    } catch {
      // ignore invalid origin config entry
    }
  }
  return false;
}

export function getAllowedCorsOrigin(req: Request): string | null {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') return null;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

  const hostHeader = (
    (req.headers['x-forwarded-host'] as string) ||
    req.headers.host ||
    ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  return isHostExplicitlyAllowed(parsed.host.toLowerCase(), hostHeader) ? parsed.origin : null;
}

export function isAllowedMutatingOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Same-origin non-browser or proxy omit Origin
  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const hostHeader = (
    (req.headers['x-forwarded-host'] as string) ||
    req.headers.host ||
    ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  return isHostExplicitlyAllowed(originHost, hostHeader);
}

// Lightweight per-process rate limiter (layered on top of SQL rate limits in DB)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxRequests) {
    return false;
  }
  current.count += 1;
  return true;
}

export function getClientRateKey(req: Request, bucket: string): string {
  const fwd = req.headers['x-forwarded-for'];
  const ip = typeof fwd === 'string' ? fwd.split(',')[0].trim() : req.socket.remoteAddress || 'unknown';
  return `${bucket}:${sha256Hex(ip).slice(0, 16)}`;
}
