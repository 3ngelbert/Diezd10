import assert from 'node:assert/strict';
import {
  createR2PresignedUrl,
  extractStructuredContentFromTranscript,
  groqTranscribe,
  openAiChat,
  openRouterChat,
  privateProviderReadiness,
  r2HeadObject,
  r2Object,
  redactSecrets,
  sanitizeR2ObjectPath,
} from '../../server/privateProviders.js';

interface TestResult {
  name: string;
  mode: 'REAL' | 'MOCKED';
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

async function runCase(name: string, mode: 'REAL' | 'MOCKED', fn: () => Promise<string> | string) {
  try {
    const detail = await fn();
    results.push({ name, mode, passed: true, detail });
    console.log(`[PASS][${mode}] ${name}: ${detail}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ name, mode, passed: false, detail });
    console.error(`[FAIL][${mode}] ${name}: ${detail}`);
  }
}

async function main() {
  const originalFetch = globalThis.fetch;
  const savedEnv = { ...process.env };

  try {
    await runCase('Secret redaction never leaks provider keys or signatures', 'REAL', () => {
      process.env.GROQ_API_KEY = 'gsk_test_fake_secret_value_123456';
      process.env.OPENROUTER_API_KEY = 'or-test_fake_secret_value_123456';
      const redacted = redactSecrets(
        'Authorization: Bearer abc.def.ghi key=gsk_test_fake_secret_value_123456 X-Amz-Signature=deadbeef1234567890abcdef'
      );
      assert.equal(redacted.includes('gsk_test_fake_secret_value_123456'), false);
      assert.equal(redacted.includes('abc.def.ghi'), false);
      assert.equal(redacted.includes('deadbeef1234567890abcdef'), false);
      return 'Sensitive tokens and AWS signatures scrubbed';
    });

    await runCase('R2 object key sanitization blocks traversal and control chars', 'REAL', () => {
      assert.equal(
        sanitizeR2ObjectPath('originals/user-1/job-2/mi video.mp4'),
        'originals/user-1/job-2/mi%20video.mp4'
      );
      for (const bad of ['../secret.mp4', 'a//b.mp4', '/leading.mp4', 'a\\b.mp4', 'a/./b.mp4']) {
        assert.throws(() => sanitizeR2ObjectPath(bad), /Invalid R2 object key/);
      }
      return 'Path traversal & malformed segments blocked';
    });

    await runCase('R2 AWS SigV4 Presigned URL clamps TTL (30..900s) and uses UNSIGNED-PAYLOAD', 'REAL', () => {
      process.env.D10_R2_ACCOUNT_ID = 'acct_test_d10';
      process.env.D10_R2_ACCESS_KEY_ID = 'ak_test_d10';
      process.env.D10_R2_SECRET_ACCESS_KEY = 'sk_test_d10_secret_0001';
      process.env.D10_R2_BUCKET_ORIGINALS = 'd10-media-originals';
      process.env.D10_R2_BUCKET_PROCESSED = 'd10-media-processed';

      const clampedHigh = createR2PresignedUrl({
        method: 'GET',
        bucket: 'processed',
        key: 'processed/user-1/job-1/processed.mp4',
        expiresInSeconds: 7200,
      });
      assert.equal(clampedHigh.expiresInSeconds, 900);
      assert.match(clampedHigh.url, /^https:\/\/acct_test_d10\.r2\.cloudflarestorage\.com\/d10-media-processed\//);
      assert.match(clampedHigh.url, /X-Amz-Algorithm=AWS4-HMAC-SHA256/);
      assert.match(clampedHigh.url, /X-Amz-Expires=900/);
      assert.match(clampedHigh.url, /X-Amz-Signature=[a-f0-9]{64}$/);

      const clampedLow = createR2PresignedUrl({
        method: 'PUT',
        bucket: 'originals',
        key: 'originals/user-1/job-1/video.mp4',
        contentType: 'video/mp4',
        expiresInSeconds: 5,
      });
      assert.equal(clampedLow.expiresInSeconds, 30);
      assert.match(clampedLow.url, /X-Amz-SignedHeaders=content-type%3Bhost/);
      return 'Presigned GET (900s) and PUT (30s) signatures validated';
    });

    await runCase('R2 PUT / HEAD / GET / DELETE AWS SigV4 HTTP flow', 'MOCKED', async () => {
      const seenAuthHeaders: string[] = [];
      globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        const auth = headers.get('authorization') || '';
        seenAuthHeaders.push(auth);
        assert.match(auth, /^AWS4-HMAC-SHA256 Credential=ak_test_d10\/\d{8}\/auto\/s3\/aws4_request/);
        assert.ok(headers.get('x-amz-content-sha256'));
        assert.ok(headers.get('x-amz-date'));

        if (init?.method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: { 'content-type': 'video/mp4', 'content-length': '4' },
          });
        }
        if (init?.method === 'GET') {
          return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
        }
        return new Response(null, { status: 200 });
      }) as typeof fetch;

      await r2Object('PUT', 'originals', 'originals/u1/j1/test.mp4', new Uint8Array([1, 2, 3, 4]), 'video/mp4');
      const head = await r2HeadObject('originals', 'originals/u1/j1/test.mp4');
      assert.equal(head.exists, true);
      assert.equal(head.contentLength, 4);
      const got = await r2Object('GET', 'originals', 'originals/u1/j1/test.mp4');
      assert.deepEqual(Array.from(got || []), [1, 2, 3, 4]);
      await r2Object('DELETE', 'originals', 'originals/u1/j1/test.mp4');
      assert.equal(seenAuthHeaders.length, 4);
      return 'PUT, HEAD, GET, DELETE verified with SigV4 headers';
    });

    await runCase('Groq transcription validation and verbose_json parsing', 'MOCKED', async () => {
      process.env.GROQ_API_KEY = 'gsk_test_fake_secret_value_123456';
      await assert.rejects(
        () => groqTranscribe(new Blob([new Uint8Array([1])], { type: 'text/plain' }), 'bad.exe'),
        /Formato de audio no compatible/
      );
      await assert.rejects(
        () => groqTranscribe(new Blob([], { type: 'audio/mpeg' }), 'empty.mp3'),
        /vacío/
      );

      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        assert.equal(String(input), 'https://api.groq.com/openai/v1/audio/transcriptions');
        assert.ok(init?.body instanceof FormData);
        return new Response(
          JSON.stringify({
            text: 'Café accesible con rampa en Guanajuato centro.',
            language: 'es',
            duration: 4.5,
            segments: [
              { id: 0, start: 0, end: 2.1, text: 'Café accesible con rampa' },
              { id: 1, start: 2.1, end: 4.5, text: 'en Guanajuato centro.' },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }) as typeof fetch;

      const res = await groqTranscribe(new Blob([new Uint8Array([0xff, 0xfb])], { type: 'audio/mpeg' }), 'clip.mp3');
      assert.equal(res.segments.length, 2);
      assert.equal(res.durationSeconds, 4.5);
      return `Parsed ${res.segments.length} segments (${res.language})`;
    });

    await runCase('OpenRouter structured extraction and OpenAI default-off guard', 'MOCKED', async () => {
      delete process.env.D10_OPENAI_FALLBACK_ENABLED;
      await assert.rejects(
        () => openAiChat([{ role: 'user', content: 'hola' }], 'gpt-4o-mini'),
        /OpenAI fallback disabled/
      );

      process.env.APP_URL = 'https://diezd10.com';
      process.env.OPENROUTER_API_KEY = 'or-test_fake_secret_value_123456';
      process.env.D10_OPENROUTER_MODEL = 'openai/gpt-4o-mini';

      globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        assert.equal(String(input), 'https://openrouter.ai/api/v1/chat/completions');
        const headers = new Headers(init?.headers);
        assert.equal(headers.get('HTTP-Referer'), 'https://diezd10.com');
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    placeName: 'Café Jardín Unión',
                    category: 'Negocios',
                    summary: 'Cafetería con acceso sin escalones en el centro.',
                    description: 'Acceso en planta baja y mesa amplia.',
                    municipality: 'Guanajuato',
                    address: 'Jardín de la Unión 12',
                    tags: ['café', 'rampa', 'centro'],
                    accessibilityAttributes: [
                      {
                        code: 'step_free_entrance',
                        label: 'Entrada sin escalones',
                        status: 'declared',
                        evidenceQuote: 'rampa en la entrada principal',
                      },
                    ],
                    publicationDraft: {
                      title: 'Café accesible en Jardín Unión',
                      caption: 'Recorrido verificado en Guanajuato.',
                      callToAction: 'Consulta detalles en Diezd10.',
                    },
                    confidence: 'high',
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }) as typeof fetch;

      const insights = await extractStructuredContentFromTranscript({
        transcript: 'Aquí en Café Jardín Unión hay rampa en la entrada principal.',
        cityHint: 'Guanajuato',
      });
      assert.equal(insights.provider, 'openrouter');
      assert.equal(insights.category, 'Negocios');
      assert.equal(insights.accessibilityAttributes.length, 1);

      const readiness = privateProviderReadiness();
      assert.equal(readiness.r2, true);
      assert.equal(readiness.groq, true);
      assert.equal(readiness.openrouter, true);
      assert.equal(readiness.openaiFallback, false);
      return `OpenRouter extracted ${insights.placeName} (${insights.accessibilityAttributes[0].code}); OpenAI fallback off`;
    });

    const failed = results.filter((r) => !r.passed);
    if (failed.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    globalThis.fetch = originalFetch;
    for (const k of Object.keys(process.env)) {
      if (!(k in savedEnv)) {
        delete process.env[k];
      } else {
        process.env[k] = savedEnv[k];
      }
    }
  }
}

void main();
