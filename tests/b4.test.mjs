import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,createHash} from 'node:crypto';
import {metaMessages,stripePreview} from '../server/b4.mjs';
import {retrieveD10} from '../server/ragContracts.ts';
const cfg={phoneId:'12',wabaId:'13',appSecret:'synthetic'};
const token='D10'+'a'.repeat(64);
const msg=(id,body)=>({id,from:'12025550123',type:'text',text:{body}});
const raw=Buffer.from(JSON.stringify({object:'whatsapp_business_account',entry:[{id:'13',changes:[{field:'messages',value:{messaging_product:'whatsapp',metadata:{phone_number_id:'12'},messages:[msg('1',token),msg('1',token),msg('2','café'),msg('3',token+'b')]}}]}]}));
const sig='sha256='+createHmac('sha256',cfg.appSecret).update(raw).digest('hex');
test('firma sobre bytes originales',()=>assert.throws(()=>metaMessages(Buffer.concat([raw,Buffer.from(' ')]),sig,cfg),/SIGNATURE/));
test('otro receptor',()=>assert.deepEqual(metaMessages(raw,sig,{...cfg,phoneId:'45'}),[]));
test('separa login y búsqueda, deduplica lote y descarta token malformado',()=>{const x=metaMessages(raw,sig,cfg);assert.equal(x.length,2);assert.equal(x[0].args.p_token_hash,createHash('sha256').update(token).digest('hex'));assert.equal(x[1].query,'café')});
const billing=(live)=>({stripe:{webhooks:{constructEvent:()=>({id:'evt_1',livemode:live,type:'invoice.paid',data:{object:{id:'in_1'}}})}},webhookSecret:'whsec_test',inbox:{putOnce:v=>v}});
test('Stripe simulado descarta producción',()=>assert.rejects(stripePreview(raw,'sig',billing(true)),/TEST_ONLY/));
test('Stripe simulado usa ID de evento',async()=>assert.equal((await stripePreview(raw,'sig',billing(false))).external_event_id,'evt_1'));
const lookup=radiusM=>retrieveD10({resolveIdentity:()=>({actorId:'11111111-1111-1111-1111-111111111111',channel:'web'}),authorizeQuery:()=>({limit:2,filters:{coordinates:{lat:21,lon:-101,radiusM}}}),invokeKnow04:x=>x,mapAuthorizedResults:x=>x},null,{query:'café'});
test('radio límite',async()=>assert.equal((await lookup(20000)).p_radius_m,20000));
test('rechaza exceso y fracciones',async()=>{for(const radius of [20001,1.2])await assert.rejects(lookup(radius),/INVALID_INPUT/)});

function signedText(text) {
  const payload = JSON.parse(raw.toString());
  payload.entry[0].changes[0].value.messages = [msg('template',text)];
  const bytes = Buffer.from(JSON.stringify(payload));
  const signature = 'sha256=' + createHmac('sha256',cfg.appSecret).update(bytes).digest('hex');
  return metaMessages(bytes,signature,cfg);
}

test('plantillas de inicio y registro del Gateway entregan solo el hash del código', () => {
  for (const intro of [
    'Hola Diezd10, quiero iniciar sesión en mi cuenta.',
    'Hola Diezd10, quiero registrarme en la plataforma.\n\nNombre: Demo\nUsuario: @demo'
  ]) {
    const events = signedText(intro + '\n\nCódigo de verificación: ' + token);
    assert.deepEqual(events,[{kind:'auth',args:{
      p_sender:'+12025550123',p_event_id:'template',
      p_token_hash:createHash('sha256').update(token).digest('hex')
    }}]);
  }
});
test('códigos ambiguos o incompletos quedan fuera de la búsqueda', () => {
  for (const value of ['Código de verificación: D10', 'D10abcde', token+'.', token+' '+token]) {
    assert.deepEqual(signedText(value),[]);
  }
  assert.equal(signedText('D10 busca café')[0].kind,'query');
});
