import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createGatewayApp } from '../../server/gatewayApp.js';
import {
  checkFfmpegCapabilities,
  extractAudioMp3,
  probeVideoFile,
  runVideoPipelineJob,
  transcodeProcessedVideo,
  validateExternalVideoUrl,
} from '../../server/videoPipeline.js';

const execFileAsync = promisify(execFile);

interface GroupResult {
  group: string;
  mode: 'REAL' | 'MOCKED' | 'HYBRID' | 'LIVE_READONLY';
  passed: boolean;
  detail: string;
}

const report: GroupResult[] = [];

async function record(
  group: string,
  mode: GroupResult['mode'],
  fn: () => Promise<string>
): Promise<void> {
  try {
    const detail = await fn();
    report.push({ group, mode, passed: true, detail });
    console.log(`[PASS][${mode}] ${group} -> ${detail}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    report.push({ group, mode, passed: false, detail });
    console.error(`[FAIL][${mode}] ${group} -> ${detail}`);
  }
}

async function generateSyntheticMp4(targetPath: string): Promise<void> {
  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=0xBE1F23:s=360x640:d=2:r=24',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=2',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-shortest',
      targetPath,
    ],
    { timeout: 30_000 }
  );
}

async function main() {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'd10-grouped-'));
  const originalFetch = globalThis.fetch;
  const savedEnv = { ...process.env };

  try {
    // 1. REAL local FFmpeg & FFprobe pipeline
    await record('FFmpeg + FFprobe local video transcoding & audio extraction', 'REAL', async () => {
      const caps = await checkFfmpegCapabilities();
      assert.equal(caps.ffmpegAvailable, true, 'ffmpeg binary missing');
      assert.equal(caps.ffprobeAvailable, true, 'ffprobe binary missing');

      const sampleMp4 = path.join(tmpDir, 'sample.mp4');
      const outMp4 = path.join(tmpDir, 'processed.mp4');
      const outMp3 = path.join(tmpDir, 'audio.mp3');

      await generateSyntheticMp4(sampleMp4);
      const probe = await probeVideoFile(sampleMp4);
      assert.equal(probe.hasVideo, true);
      assert.equal(probe.hasAudio, true);
      assert.ok(probe.durationSeconds >= 1.5 && probe.durationSeconds <= 2.5);

      const processedBytes = await transcodeProcessedVideo(sampleMp4, outMp4, probe.hasAudio);
      const audioBytes = await extractAudioMp3(sampleMp4, outMp3);
      assert.ok(processedBytes.byteLength > 1000, 'processed MP4 too small');
      assert.ok(audioBytes.byteLength > 500, 'extracted MP3 too small');

      return `duration=${probe.durationSeconds}s, ${probe.widthPx}x${probe.heightPx}, mp4=${processedBytes.byteLength}B, mp3=${audioBytes.byteLength}B`;
    });

    // 2. End-to-end 11-step Video Pipeline (REAL FFmpeg + Mocked R2/Groq/OpenRouter unless credentials provided)
    await record('11-step Video Pipeline orchestration (FFmpeg real + R2/Groq/OpenRouter)', 'HYBRID', async () => {
      const sampleMp4 = path.join(tmpDir, 'sample.mp4');
      const mp4Buffer = new Uint8Array(await fs.readFile(sampleMp4));

      const hasLiveProviders =
        process.env.D10_LIVE_INTEGRATION_TESTS === '1' &&
        Boolean(process.env.D10_R2_ACCOUNT_ID) &&
        Boolean(process.env.GROQ_API_KEY) &&
        Boolean(process.env.OPENROUTER_API_KEY);

      if (!hasLiveProviders) {
        process.env.D10_R2_ACCOUNT_ID = 'acct_grouped_mock';
        process.env.D10_R2_ACCESS_KEY_ID = 'ak_grouped_mock';
        process.env.D10_R2_SECRET_ACCESS_KEY = 'sk_grouped_mock_secret';
        process.env.D10_R2_BUCKET_ORIGINALS = 'd10-media-originals';
        process.env.D10_R2_BUCKET_PROCESSED = 'd10-media-processed';
        process.env.GROQ_API_KEY = 'gsk_grouped_mock_secret';
        process.env.OPENROUTER_API_KEY = 'or-grouped_mock_secret';
        process.env.D10_OPENROUTER_MODEL = 'openai/gpt-4o-mini';

        globalThis.fetch = (async (input: string | URL | Request) => {
          const url = String(input);
          if (url.includes('r2.cloudflarestorage.com')) {
            return new Response(null, { status: 200 });
          }
          if (url.includes('api.groq.com')) {
            return new Response(
              JSON.stringify({
                text: 'Entrada sin escalones y baño amplio en León.',
                language: 'es',
                duration: 2.0,
                segments: [{ id: 0, start: 0, end: 2.0, text: 'Entrada sin escalones y baño amplio en León.' }],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            );
          }
          if (url.includes('openrouter.ai')) {
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      content: JSON.stringify({
                        placeName: 'Museo Local León',
                        category: 'Lugares',
                        summary: 'Acceso sin escalones y sanitario amplio.',
                        description: 'Recorrido verificado.',
                        municipality: 'León',
                        address: '',
                        tags: ['accesible', 'león'],
                        accessibilityAttributes: [
                          {
                            code: 'step_free_entrance',
                            label: 'Entrada sin escalones',
                            status: 'declared',
                            evidenceQuote: 'Entrada sin escalones',
                          },
                        ],
                        publicationDraft: {
                          title: 'Museo Local León accesible',
                          caption: 'Visita verificada en Diezd10.',
                          callToAction: 'Ver ficha completa.',
                        },
                        confidence: 'medium',
                      }),
                    },
                  },
                ],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            );
          }
          throw new Error(`Unexpected external fetch in mocked mode: ${url}`);
        }) as typeof fetch;
      }

      const job = await runVideoPipelineJob({
        userId: '11111111-1111-4111-8111-111111111111',
        organizationId: null,
        ownerScope: 'user-11111111-1111-4111-8111-111111111111',
        title: 'Prueba agrupada MVP',
        cityHint: 'León',
        sourceType: 'upload',
        uploadedBuffer: mp4Buffer,
        uploadedContentType: 'video/mp4',
        uploadedFilename: 'prueba.mp4',
      });

      assert.equal(job.status, 'succeeded');
      assert.equal(job.stage, 'succeeded');
      assert.ok(job.originalR2Key?.startsWith('originals/user-'));
      assert.ok(job.processedR2Key?.startsWith('processed/user-'));
      assert.ok(job.processedSignedUrl?.includes('X-Amz-Signature='));
      assert.equal(job.insights?.municipality, 'León');
      assert.equal(job.transcription?.segments.length, 1);

      return `${hasLiveProviders ? 'LIVE providers' : 'FFmpeg REAL + R2/Groq/OpenRouter MOCKED'}; supabase=${job.supabasePersistence}`;
    });

    // 3. REAL Gateway HTTP server + SSRF & Auth & CORS checks
    await record('Gateway HTTP server (CORS, SSRF block, Auth 401, Health, WhatsApp input check)', 'REAL', async () => {
      await assert.rejects(() => validateExternalVideoUrl('http://127.0.0.1/video.mp4'), /HTTPS/);
      await assert.rejects(() => validateExternalVideoUrl('https://169.254.169.254/latest'), /no está permitida/);
      await assert.rejects(() => validateExternalVideoUrl('https://youtube.com/watch?v=abc'), /YouTube/);

      const app = createGatewayApp();
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

      try {
        const addr = server.address() as { port: number };
        const base = `http://127.0.0.1:${addr.port}`;

        globalThis.fetch = originalFetch;

        const healthRes = await fetch(`${base}/api/health`, {
          headers: { Origin: 'https://diezd10.com' },
        });
        assert.equal(healthRes.status, 200);
        assert.equal(healthRes.headers.get('access-control-allow-origin'), 'https://diezd10.com');
        const healthJson = (await healthRes.json()) as { ok: boolean; data: { status: string } };
        assert.equal(healthJson.ok, true);

        const evilCors = await fetch(`${base}/api/health`, {
          headers: { Origin: 'https://evil-domain.example' },
        });
        assert.equal(evilCors.headers.get('access-control-allow-origin'), null);

        const unauthVideos = await fetch(`${base}/api/videos/jobs`);
        assert.equal(unauthVideos.status, 401);

        const feedNoDb = await fetch(`${base}/api/feed`);
        assert.ok(feedNoDb.status === 200 || feedNoDb.status === 503);

        const badWa = await fetch(`${base}/api/auth/whatsapp/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: 'https://diezd10.com' },
          body: JSON.stringify({ phone: '123', fullName: 'Test', username: 'test_user' }),
        });
        assert.ok([400, 503].includes(badWa.status));

        return `Gateway port=${addr.port} health=${healthJson.data.status}, CORS+SSRF+Auth401 verified`;
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });

    // 4. Live read-only check on https://diezd10.vercel.app
    await record('Live production Vercel read-only /api/health & /api/feed', 'LIVE_READONLY', async () => {
      globalThis.fetch = originalFetch;
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 10_000);
      try {
        const h = await fetch('https://diezd10.vercel.app/api/health', { signal: controller.signal });
        const f = await fetch('https://diezd10.vercel.app/api/feed?limit=3', { signal: controller.signal });
        assert.equal(h.status, 200);
        assert.equal(f.status, 200);
        const hJson = (await h.json()) as {
          ok: boolean;
          data?: { status?: string; readiness?: { supabasePublicReady?: boolean; authWhatsAppChallengeReady?: boolean } };
        };
        const fJson = (await f.json()) as { ok: boolean; data?: { items?: unknown[] } };
        assert.equal(hJson.ok, true);
        assert.equal(fJson.ok, true);
        return `Vercel health=${hJson.data?.status}, supabaseReady=${hJson.data?.readiness?.supabasePublicReady}, waReady=${hJson.data?.readiness?.authWhatsAppChallengeReady}, feedItems=${fJson.data?.items?.length || 0}`;
      } finally {
        clearTimeout(t);
      }
    });

    const failed = report.filter((r) => !r.passed);
    console.log('\n=== GROUPED MVP SUMMARY ===');
    console.log(`Total: ${report.length} | Passed: ${report.length - failed.length} | Failed: ${failed.length}`);
    if (failed.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    globalThis.fetch = originalFetch;
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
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
