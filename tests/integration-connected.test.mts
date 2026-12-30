import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createHmac } from 'node:crypto';
import { createGatewayApp } from '../server/gatewayApp.ts';
import { createIntegrationRouter, readRagFilters, insertStripeEvent, discover, requireVideoStorageCapacity, parseSpeechBrief } from '../server/integrationRouter.ts';
import express from 'express';
import { runOne, parseAdminDraft, usedPreviewStorage, optionalSpeechFacts } from '../server/previewWorker.ts';

const id='11111111-1111-4111-8111-111111111111';
const withEnv=async (values:Record<string,string|undefined>,fn:()=>Promise<void>)=>{
  const prior=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));
  for(const [k,v] of Object.entries(values))v===undefined?delete process.env[k]:process.env[k]=v;
  try{await fn()}finally{for(const [k,v] of Object.entries(prior))v===undefined?delete process.env[k]:process.env[k]=v}
};
const listen=async(app:express.Express,fn:(base:string)=>Promise<void>)=>{
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');const address=server.address();assert(address&&typeof address!=='string');
  try{await fn('http://127.0.0.1:'+address.port)}finally{await new Promise<void>(resolve=>server.close(()=>resolve()))}
};
test('Gateway monta las rutas de integración y exige autenticación y credenciales reales',async()=>{
 await withEnv({D10_INTEGRATION_PREVIEW:undefined,D10_META_PREVIEW:undefined,D10_STRIPE_PREVIEW:undefined,D10_META_APP_SECRET:undefined,D10_STRIPE_TEST_WEBHOOK_SECRET:undefined},async()=>listen(createGatewayApp(),async base=>{
  const p=await fetch(base+'/api/integration/capabilities');assert.equal(p.status,200);assert.equal((await p.json()).data.privatePreview,false);
  for(const path of ['/integration/discover','/integration/admin/imports','/integration/knowledge/prepare','/integration/knowledge/activate','/integration/billing/checkout','/integration/speech/jobs','/integration/publish/jobs']){
   const r=await fetch(base+'/api'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,403,path);
  }
  for(const path of ['/providers/meta','/providers/stripe']){
   const r=await fetch(base+'/api'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,404,path);
  }
  const adm=await fetch(base+'/api/admin/overview');assert.equal(adm.status,401);
 }));
});
test('la ruta de Meta conserva bytes crudos, responde al challenge y rechaza firma alterada',async()=>{
 const secret='secret-synthetic';const token='test-only-verification-token-12345678';
 await withEnv({D10_META_PREVIEW:'1',D10_META_VERIFY_TOKEN:token,D10_META_APP_SECRET:secret,D10_META_PHONE_ID:'12',D10_META_WABA_ID:'13'},async()=>listen(createGatewayApp(),async base=>{
  const u=new URL(base+'/api/providers/meta');u.search=new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':token,'hub.challenge':'123'}).toString();
  const verified=await fetch(u);assert.equal(verified.status,200);assert.equal(await verified.text(),'123');
  u.searchParams.set('hub.verify_token','wrong');assert.equal((await fetch(u)).status,403);
  const raw=Buffer.from('{  "object":"whatsapp_business_account","entry":[] }');
  const signature='sha256='+createHmac('sha256',secret).update(raw).digest('hex');
  const request=(body:Buffer)=>fetch(base+'/api/providers/meta',{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':signature},body:new Uint8Array(body)});
  assert.equal((await request(raw)).status,200);
  assert.equal((await request(Buffer.concat([raw,Buffer.from(' ')]))).status,403);
 }));
});
test('operador autenticado requerido antes de acceso a base o proveedor',async()=>{
 await withEnv({D10_INTEGRATION_PREVIEW:'1',D10_INTEGRATION_OPERATOR_IDS:id},async()=>{
 const app=express();app.use(express.json());app.use('/api/integration',createIntegrationRouter(async()=>null));
 await listen(app,async base=>{const r=await fetch(base+'/api/integration/discover',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"query":"café"}'});assert.equal(r.status,403)});
 });
});
const requirement={actor_id:id,profile_id:id,criterion_id:id,importance:'required',comparison:'eq',desired_value:true,value_type:'boolean',active:true,consent:true};
test('filtros de Rag 10 no ignoran necesidades exigidas ni consentimiento',async()=>{
 const db=(rows:any[])=>({query:async()=>({rows})}) as any;
 assert.deepEqual(await readRagFilters(db([requirement]),id),{strictAccessibility:true,requirements:[{criterion_id:id,importance:'required',comparison:'eq',desired_value:true}]});
 await assert.rejects(readRagFilters(db([{...requirement,consent:false}]),id));
 await assert.rejects(readRagFilters(db([]),id),/DENIED/);
 await assert.rejects(readRagFilters(db([{...requirement,actor_id:'other'}]),id),/DENIED/);
 assert.deepEqual(await readRagFilters(db([{actor_id:id,profile_id:null,criterion_id:null}]),id),{strictAccessibility:true,requirements:[]});
 await assert.rejects(readRagFilters(db([requirement,{...requirement,profile_id:'different'}]),id));
 await assert.rejects(readRagFilters(db([{...requirement,active:false}]),id));
});
test('web y WhatsApp reutilizan exactamente KNOW-04 con límites acotados (8 web, 3 whatsapp)',async()=>{
 await withEnv({D10_INTEGRATION_OPERATOR_IDS:id},async()=>{
 const calls:any[]=[];const fakeDb={query:async()=>({rows:[{actor_id:id,profile_id:null,criterion_id:null}]})} as any;
 const client={schema:(schema:string)=>({rpc:async(name:string,args:any)=>{calls.push({schema,name,args});return {data:{places:[],count:0,strictAccessibility:true},error:null}}})} as any;
 assert.deepEqual(await discover(fakeDb,id,'web',{query:'café'},client),[]);
 assert.deepEqual(await discover(fakeDb,id,'whatsapp',{query:'café'},client),[]);
 assert.deepEqual(calls,[{schema:'api',name:'know04_hybrid',args:{p_query:'café',p_limit:8,p_requirements:[],p_strict_accessibility:true}},{schema:'api',name:'know04_hybrid',args:{p_query:'café',p_limit:3,p_requirements:[],p_strict_accessibility:true}}]);
 });
});
test('Stripe inserta inbox idempotente y no cambia suscripción',async()=>{
 let calls=0;const receive=async(name:string,params:Record<string,unknown>)=>{assert.equal(name,'d10_preview_stripe_receive');assert.deepEqual(params,{p_event_id:'evt_test',p_event_type:'invoice.paid',p_object_id:'in_test'});return ++calls===1?'stored':'duplicate'};
 const e={external_event_id:'evt_test',event_type:'invoice.paid',payload:{objectId:'in_test'}};
 assert.equal(await insertStripeEvent(receive,e),'stored');assert.equal(await insertStripeEvent(receive,e),'duplicate');
});
test('worker apagado no consulta base, ni IA ni n8n',async()=>{
 await withEnv({D10_INTEGRATION_PREVIEW:undefined,D10_ADMIN_QUEUE_PREVIEW:'1'},async()=>assert.equal(await runOne({query:()=>{throw Error('unexpected')}} as any),false));
});

test('WF26 real contract accepts only matching video and city and never exposes resume URL',()=>{
 const expected={youtubeId:'abcdefghijk',city:'Guanajuato'};
 const draft={estado:'pendiente_aprobacion',import_id:'123',ciudad_referencia:'Guanajuato',
   video:{external_video_id:'abcdefghijk',hosting_provider:'youtube',transcripcion:'Texto'},
   establecimiento:{nombre_comercial:'Café',descripcion:'Lugar',evidencias:[{campo:'nombre',extracto:'Café',fuente_id:'video'}]},
   aprobacion_url:'https://example.com/private-resume'};
 assert.deepEqual(parseAdminDraft(draft,expected),{candidate:{placeName:'Café',description:'Lugar',transcript:'Texto'},status:'review_required',importId:'123',evidence:[{field:'nombre',excerpt:'Café',sourceId:'video'}]});
 assert.throws(()=>parseAdminDraft({...draft,estado:'publicado'},expected));
 assert.throws(()=>parseAdminDraft({...draft,video:{...draft.video,external_video_id:'12345678901'}},expected));
 assert.throws(()=>parseAdminDraft({...draft,ciudad_referencia:'León'},expected));
});


test('publish requires scoped preview capacity and respects stricter plan limits',async()=>{
  const org='22222222-2222-4222-8222-222222222222';
  const db=(rows:any[])=>({query:async(sql:string,params:string[])=>{
    assert.match(sql,/video_storage_bytes/);assert.match(sql,/s.actor_id=\$1 AND s.organization_id=\$2 AND s.enabled/);
    assert.deepEqual(params,[id,org,'free']);
    return {rowCount:rows.length,rows};
  }}) as any;
  const check=(rows:any[])=>requireVideoStorageCapacity(db(rows),id,org,'free');
  const row={preview_quantity:'300000000',plan_limit_present:false,plan_quantity:null};
  assert.equal(await check([row]),300000000n);
  assert.equal(await check([{...row,plan_limit_present:true,plan_quantity:'100000000'}]),100000000n);
  assert.equal(await check([{...row,plan_limit_present:true,plan_quantity:'900000000'}]),300000000n);
  for(const rows of [[],[row,row],...[0,-1,'1.5',null].map(preview_quantity=>[{...row,preview_quantity}]),[{...row,plan_limit_present:true,plan_quantity:'0'}],[{...row,plan_limit_present:true,plan_quantity:null}]]){
    await assert.rejects(check(rows),/UNAVAILABLE/);
  }
});


test('shared preview capacity counts pending compressions and unreconciled renders',async()=>{
 const org='22222222-2222-4222-8222-222222222222';
 const fake=(bytes:unknown)=>({query:async(sql:string,args:unknown[])=>{
   assert.match(sql,/count\(\*\)\*104857600/);
   assert.match(sql,/pendingObjects/);
   assert.match(sql,/j.id<>\$2/);
   assert.deepEqual(args,[org,id]);return {rows:[{bytes}],rowCount:1};
 }}) as any;
 assert.equal(await usedPreviewStorage(fake('219000000'),org,id),219000000n);
 for(const invalid of [null,-1,'4.1'])await assert.rejects(usedPreviewStorage(fake(invalid),org,id),/STORAGE_CAPACITY/);
});

test('Speech accepts an idea without mandatory form fields or source IDs',()=>{
 const base={organizationId:id,contentId:id,requestId:id};
 const brief=parseSpeechBrief({...base,idea:'Un video sobre\n cómo envolver un paquete'});
 assert.equal(brief.payload.idea,'Un video sobre  cómo envolver un paquete');
 assert.equal(brief.payload.audience,'');assert.equal(brief.payload.tone,'');
 assert.equal(brief.payload.durationLimit,60);assert.equal(brief.payload.language,'es');
 assert.equal(parseSpeechBrief({...base,objective:'Idea anterior'}).payload.idea,'Idea anterior');
 assert.throws(()=>parseSpeechBrief({...base}),/INVALID_INPUT/);
 assert.throws(()=>parseSpeechBrief({...base,idea:'test',approvedFacts:['precio falso']}),/INVALID_INPUT/);
});
test('Speech works without place, optional knowledge permission or approved sources',async()=>{
 let queries=0;const forbidden={query:async()=>{queries++;throw Error('permission denied')}} as any;
 assert.deepEqual(await optionalSpeechFacts(forbidden,null,true),[]);
 assert.deepEqual(await optionalSpeechFacts(forbidden,id,false),[]);
 assert.equal(queries,0);
 assert.deepEqual(await optionalSpeechFacts(forbidden,id,true),[]);
 assert.equal(queries,1);
 const approved={query:async()=>({rows:[{fact_value:{claim:'Un hecho revisado'}}]})} as any;
 assert.deepEqual(await optionalSpeechFacts(approved,id,true),['"Un hecho revisado"']);
});
