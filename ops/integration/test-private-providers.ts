import assert from 'node:assert/strict';
import { privateProviderReadiness, r2Object, openRouterChat, groqTranscribe, openAiChat } from '../../server/privateProviders.js';

const oldFetch = globalThis.fetch;
const oldEnv = { ...process.env };
let requests: Array<{ url: string; init: RequestInit }> = [];
try {
  Object.assign(process.env, {
    D10_R2_ACCOUNT_ID: 'testaccount', D10_R2_ACCESS_KEY_ID: 'testaccess',
    D10_R2_SECRET_ACCESS_KEY: 'testsecret',
    GROQ_API_KEY: 'testgroq', OPENROUTER_API_KEY: 'testrouter',
    D10_OPENROUTER_MODEL: 'test/model', OPENAI_API_KEY: 'testopenai',
    D10_OPENAI_MODEL: 'test-model', D10_OPENAI_FALLBACK_ENABLED: 'false',
  });
  globalThis.fetch = async (input, init) => {
    requests.push({ url: String(input), init: init || {} });
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  assert.deepEqual(privateProviderReadiness(), { r2: true, groq: true, openrouter: true, openaiFallback: false });
  await r2Object('PUT', 'originals', 'test/sample.mp4', new Uint8Array([1, 2, 3]), 'video/mp4');
  assert.match(requests[0].url, /d10-media-originals\/test\/sample.mp4$/);
  assert.match(String((requests[0].init.headers as Record<string,string>).authorization), /^AWS4-HMAC-SHA256 /);
  await openRouterChat([{ role: 'user', content: 'test' }]);
  assert.match(requests[1].url, /openrouter.ai/);
  await groqTranscribe(new Blob(['audio']), 'test.wav');
  assert.match(requests[2].url, /groq.com/);
  await assert.rejects(openAiChat([{ role: 'user', content: 'test' }]), /disabled/);
  assert.equal(requests.length, 3);
  await assert.rejects(r2Object('GET', 'originals', '../bad'), /Invalid R2 object key/);
  console.log('Private provider mocked smoke tests passed');
} finally {
  globalThis.fetch = oldFetch;
  for (const key of Object.keys(process.env)) if (!(key in oldEnv)) delete process.env[key];
  Object.assign(process.env, oldEnv);
}
