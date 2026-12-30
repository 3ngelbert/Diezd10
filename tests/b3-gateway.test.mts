import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createGatewayApp } from '../server/gatewayApp.ts';
import { B3_DISABLED, getB3Capabilities } from '../src/services/b3IntegrationService.ts';

test('Gateway sólo expone capacidades B3 cerradas, sin cache ni ruta de escritura', async () => {
  const server = createGatewayApp().listen(0, '127.0.0.1');
  try {
    await once(server,'listening');
    const address = server.address();
    assert(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}`;
    const caps = await fetch(`${base}/api/publish/capabilities`);
    assert.equal(caps.status,200);
    assert.equal(caps.headers.get('cache-control'),'no-store');
    assert.deepEqual(await caps.json(),{ok:true,data:B3_DISABLED});
    for (const path of ['/api/publish/jobs','/api/speech/scripts']) {
      const r = await fetch(`${base}${path}`,{method:'POST'});
      assert([403,404].includes(r.status));
    }
  } finally { await new Promise<void>((resolve) => server.close(() => resolve())); }
});

test('Frontend falla cerrado ante respuesta no JSON, versión desconocida o fetch fallido', async () => {
  const original = globalThis.fetch;
  try {
    for (const impl of [async () => new Response('<html>'),
      async () => Response.json({ok:true,data:{contractVersion:2,publish:true,voiceover:true}}),
      async () => { throw new Error('sin conexión'); }]) {
      globalThis.fetch=impl;
      assert.deepEqual(await getB3Capabilities(),B3_DISABLED);
    }
    globalThis.fetch=async () => Response.json({ok:true,data:{contractVersion:1,publish:false,voiceover:true,render:true}});
    assert.deepEqual(await getB3Capabilities(),B3_DISABLED);
  } finally { globalThis.fetch=original; }
});
