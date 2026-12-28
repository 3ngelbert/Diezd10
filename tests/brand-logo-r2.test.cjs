'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {logoKey,inspectPng,putVerifiedLogo,readVerifiedLogo,boundedResponse,LOGO_MAX}=require('../server/publish/brand-logo.cjs');
const {createPrivateMedia}=require('../server/publish/b3-media.cjs');
const png=Buffer.from(fs.readFileSync(require('node:path').join(__dirname,'../ops/integration/brand-logo-fixture.b64'),'utf8').trim(),'base64');
const meta=inspectPng(png);
const org='11111111-1111-4111-8111-111111111111',content='22222222-2222-4222-8222-222222222222',asset='33333333-3333-4333-8333-333333333333';
const ref={org,content,asset,sha256:meta.sha256,bytes:meta.bytes,key:logoKey(org,content,asset,meta.sha256)};
test('exact bytes survive immutable upload, retry and retrieval',async()=>{
 const map=new Map();
 const storage={put:async(k,b)=>{if(!map.has(k))map.set(k,Buffer.from(b))},get:async k=>map.get(k)};
 await putVerifiedLogo(storage,ref,png);await putVerifiedLogo(storage,ref,png);
 assert.equal(map.size,1);assert.deepEqual(await readVerifiedLogo(storage,ref),png);
 const corrupted=Buffer.from(png);corrupted[corrupted.length-1]^=1;map.set(ref.key,corrupted);
 await assert.rejects(putVerifiedLogo(storage,ref,png),/LOGO_INTEGRITY/);
});
test('rejects cross-scope, invalid id, mismatched size and malformed or animated input',async()=>{
 assert.throws(()=>logoKey('../other',content,asset,meta.sha256),/LOGO_KEY/);
 const storage={get:async()=>png};await assert.rejects(readVerifiedLogo(storage,{...ref,org:content}),/LOGO_REFERENCE/);
 await assert.rejects(readVerifiedLogo(storage,{...ref,bytes:meta.bytes+1}),/LOGO_INTEGRITY/);
 assert.throws(()=>inspectPng(Buffer.from('<svg/>')),/LOGO_PNG/);
 const animation=Buffer.from(png);animation.write('acTL',37,'ascii');
 assert.throws(()=>inspectPng(animation));
 assert.throws(()=>inspectPng(Buffer.alloc(LOGO_MAX+1)),/LOGO_PNG/);
});
test('rejects oversized storage response',async()=>{
 await assert.rejects(boundedResponse(new Response(Buffer.alloc(12)),8),/LOGO_SIZE/);
});
test('probe adapter transmits exact PNG and checks response digest and dimensions',async()=>{
 const token='fixture-not-real-token-000000000000000000';
 const adapter=createPrivateMedia({token,fetchImpl:async(url,init)=>{
   assert.equal(url,'http://diezd10_d10-ffmpeg:8000/probe-logo');
   assert.equal(init.headers['X-D10-Logo-Sha256'],meta.sha256);assert.deepEqual(init.body,png);
   return Response.json(meta);
 }});
 assert.deepEqual(await adapter.inspectLogo(png),meta);
 const tampered=createPrivateMedia({token,fetchImpl:async()=>Response.json({...meta,width:meta.width+1})});
 await assert.rejects(tampered.inspectLogo(png),/LOGO_PROBE/);
});
