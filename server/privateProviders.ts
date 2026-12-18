import crypto from 'node:crypto';

/** Server-only integrations. Never import this module into browser code. */
const required = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
};
const timeoutFetch = async (url: string, init: RequestInit, timeoutMs = 30000) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { ...init, signal: controller.signal }); }
  finally { clearTimeout(timeout); }
};
const providerResponse = async (response: Response) => {
  if (!response.ok) throw new Error(`Provider request failed: HTTP ${response.status}`);
  return response.json();
};

export async function openRouterChat(messages: Array<{role: 'system'|'user'|'assistant'; content: string}>, model = required('D10_OPENROUTER_MODEL')) {
  const response = await timeoutFetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${required('OPENROUTER_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, temperature: 0.2 }),
  });
  return providerResponse(response);
}

export async function groqTranscribe(audio: Blob, filename: string, model = process.env.D10_GROQ_TRANSCRIPTION_MODEL || 'whisper-large-v3-turbo') {
  const form = new FormData();
  form.append('file', audio, filename);
  form.append('model', model);
  const response = await timeoutFetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${required('GROQ_API_KEY')}` }, body: form,
  }, 120000);
  return providerResponse(response);
}

export async function openAiChat(messages: Array<{role: 'system'|'user'|'assistant'; content: string}>, model = required('D10_OPENAI_MODEL')) {
  if (process.env.D10_OPENAI_FALLBACK_ENABLED !== 'true') throw new Error('OpenAI fallback disabled');
  const response = await timeoutFetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${required('OPENAI_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages }),
  });
  return providerResponse(response);
}

const sha256 = (data: string | Buffer) => crypto.createHash('sha256').update(data).digest('hex');
const hmac = (key: Buffer | string, value: string) => crypto.createHmac('sha256', key).update(value).digest();
const encode = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase());
const objectPath = (key: string) => {
  if (!key || key.startsWith('/') || key.split('/').some(segment => segment === '..' || segment === '.')) throw new Error('Invalid R2 object key');
  return key.split('/').map(encode).join('/');
};
export type R2Bucket = 'originals' | 'processed';
const bucketName = (bucket: R2Bucket) => bucket === 'originals'
  ? (process.env.D10_R2_BUCKET_ORIGINALS || 'd10-media-originals')
  : (process.env.D10_R2_BUCKET_PROCESSED || 'd10-media-processed');

/** AWS Signature V4 for Cloudflare R2 S3-compatible object operations. */
export async function r2Object(method: 'GET'|'PUT'|'DELETE', bucket: R2Bucket, key: string, data?: Uint8Array, contentType = 'application/octet-stream') {
  const account = required('D10_R2_ACCOUNT_ID');
  const accessKey = required('D10_R2_ACCESS_KEY_ID');
  const secret = required('D10_R2_SECRET_ACCESS_KEY');
  if (!/^[a-zA-Z0-9_-]+$/.test(account)) throw new Error('Invalid R2 account ID');
  const host = `${account}.r2.cloudflarestorage.com`;
  const path = `/${encode(bucketName(bucket))}/${objectPath(key)}`;
  const payload = data ? Buffer.from(data) : Buffer.alloc(0);
  const payloadHash = sha256(payload);
  const now = new Date();
  const date = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = date.slice(0, 8);
  const headers: Record<string, string> = {
    host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': date,
  };
  if (method === 'PUT') headers['content-type'] = contentType;
  const signedHeaders = Object.keys(headers).sort().join(';');
  const canonicalHeaders = Object.keys(headers).sort().map(name => `${name}:${headers[name].trim()}\n`).join('');
  const canonical = [method, path, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${day}/auto/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', date, scope, sha256(canonical)].join('\n');
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secret}`, day), 'auto'), 's3'), 'aws4_request');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const response = await timeoutFetch(`https://${host}${path}`, {
    method, headers, ...(method === 'PUT' ? { body: payload } : {}),
  }, 60000);
  if (!response.ok) throw new Error(`R2 ${method} failed: HTTP ${response.status}`);
  return method === 'GET' ? new Uint8Array(await response.arrayBuffer()) : undefined;
}

/** Configuration-only checks: do not reveal credentials or make billable requests. */
export function privateProviderReadiness() {
  const configured = (keys: string[]) => keys.every(key => Boolean(process.env[key]?.trim()));
  return {
    r2: configured(['D10_R2_ACCOUNT_ID','D10_R2_ACCESS_KEY_ID','D10_R2_SECRET_ACCESS_KEY']),
    groq: configured(['GROQ_API_KEY']),
    openrouter: configured(['OPENROUTER_API_KEY','D10_OPENROUTER_MODEL']),
    openaiFallback: process.env.D10_OPENAI_FALLBACK_ENABLED === 'true' && configured(['OPENAI_API_KEY','D10_OPENAI_MODEL']),
  };
}
