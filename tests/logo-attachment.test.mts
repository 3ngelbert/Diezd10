import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectLogoPngBytes,hasVisibleTransparency,LOGO_MAX_BYTES} from '../src/services/logoAttachment.ts';
const fixture=Buffer.from(readFileSync(new URL('../ops/integration/brand-logo-fixture.b64',import.meta.url),'utf8').trim(),'base64');
test('logo estático PNG: dimensiones y límites',()=>{
 assert.deepEqual(inspectLogoPngBytes(fixture),{width:64,height:32});
 assert.throws(()=>inspectLogoPngBytes(Buffer.from('not a png')),/PNG/);
 assert.throws(()=>inspectLogoPngBytes(Buffer.alloc(LOGO_MAX_BYTES+1)),/PNG/);
 const tooLarge=Buffer.from(fixture);tooLarge.writeUInt32BE(2049,16);
 assert.throws(()=>inspectLogoPngBytes(tooLarge),/2048/);
 assert.throws(()=>inspectLogoPngBytes(Buffer.concat([fixture,Buffer.from('trailing')])),/dañado/);
 const apng=Buffer.from(fixture),idx=apng.indexOf('IDAT');apng.write('acTL',idx);
 assert.throws(()=>inspectLogoPngBytes(apng),/no animado/);
});
test('alfa real: exige áreas transparentes y logo visible',()=>{
 assert.equal(hasVisibleTransparency(Uint8Array.from([255,0,0,0,255,0,0,255])),true);
 assert.equal(hasVisibleTransparency(Uint8Array.from([255,0,0,255,255,0,0,255])),false);
 assert.equal(hasVisibleTransparency(Uint8Array.from([0,0,0,0,0,0,0,0])),false);
});
