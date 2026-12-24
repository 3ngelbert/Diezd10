import test from 'node:test';
import assert from 'node:assert/strict';
import {retrieveD10} from '../server/ragContracts.ts';
import {know04Port} from '../server/know04.mjs';
const uid='11111111-1111-1111-1111-111111111111';
const req={criterion_id:uid,importance:'required',comparison:'eq',desired_value:true};
const source={source_id:uid,document_id:uid,chunk_id:uid,body:'PRIVATE',source_url:'PRIVATE'};
const place={placeId:uid,name:'Demo',compatibility:{result:'compatible_evidence'},facts:[],sources:[source,{...source,valid_until:'2000-01-01'}]};
function run(channel,requirements=[req],row=place,actor=uid){
 const client={schema(s){assert.equal(s,'api');return {rpc:(name,args)=>{
 assert.equal(name,'know04_hybrid');assert.deepEqual(args.p_requirements,[req]);assert.equal(args.p_strict_accessibility,true);
 return {data:{places:[row],count:1,strictAccessibility:true}}}}}};
 return retrieveD10({...know04Port(client),resolveIdentity:()=>({actorId:actor,channel}),authorizeQuery:()=>({filters:{requirements},limit:2,allowSemantic:false})},null,{query:'café'});
}
test('dos canales, misma tarjeta y sólo fuentes vigentes',async()=>{
 const cards=await run('web');assert.deepEqual(cards,await run('whatsapp'));assert.equal(cards[0].sources.length,1);assert.ok(!JSON.stringify(cards).includes('PRIVATE'));
});
test('excluye compatibilidad sin evidencia en modo estricto',()=>assert.rejects(run('web',[req],{...place,compatibility:null}),/UNAVAILABLE/));
test('criterio duplicado',()=>assert.rejects(run('web',[req,req]),/INVALID_INPUT/));
test('comparación numérica sobre booleano',()=>assert.rejects(run('web',[{...req,comparison:'gte'}]),/INVALID_INPUT/));
test('identidad ausente',()=>assert.rejects(run('web',[req],place,null),/DENIED/));
