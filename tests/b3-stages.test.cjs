const test=require('node:test');const a=require('node:assert/strict');
const {createStages,preparePublish,durableKey,digest}=require('../server/publish/b3-stages.cjs');
const {createPrivateMedia}=require('../server/publish/b3-media.cjs');
const org='11111111-1111-4111-8111-111111111111',asset='22222222-2222-4222-8222-222222222222',content='33333333-3333-4333-8333-333333333333';
const hash=digest('video'); const scope={organizationId:org,subjectId:asset,materialSha:hash};
const v={language:'es',subtitles:false,voiceover:false,logo:false,cover:false,endScreen:false,burnIn:false,audioMode:'original'};
function opts(extra={}){return {organizationId:org,contentId:content,originalAssetId:asset,requestId:asset,variants:[v],commercial:{description:false,hashtags:false,cta:false},voiceSource:null,...extra};}
function verified(extra={}){return {...opts(),membership:true,rights:true,plan:'essential',planAvailable:true,sha256:hash,probe:{sha256:hash,has_audio:true,duration_seconds:60},...extra,entitlements:{videoProcessing:true,...extra.entitlements}};}
const wav=Buffer.alloc(64);wav.write('RIFF');wav.write('WAVE',8);
const claim=()=>({claim:async()=>({status:'claimed',lease:'fixture-lease'}),complete:async()=>{},uncertain:async()=>{}});
const json=(payload)=>new Response(JSON.stringify(payload),{headers:{'Content-Type':'application/json'}});
const speechInput={language:'es',durationLimit:30,approvedFacts:['Abre a las 10'],objective:'Informar',audience:'Visitantes',tone:'Claro'};
const speechOutput={hook:'Ven',introduction:'Abre a las 10',first_body:'A',first_open_loop:'B',second_body:'C',second_open_loop:'D',final_body:'E',call_to_action:'Consulta la ficha',estimated_seconds:15};
const choice=out=>json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(out)}}]});
test('el plan usa actor, original y probe del servidor; no cobra original otra vez',()=>{
 a.equal(preparePublish(opts(),verified()).originalUnits,0);
 a.throws(()=>preparePublish(opts(),verified({organizationId:asset})),/PUBLISH_SCOPE/);
 a.throws(()=>preparePublish(opts({durationSeconds:1}),verified()),/PUBLISH_FIELDS/);
 a.throws(()=>preparePublish(opts(),verified({probe:{sha256:digest('otro')}})),/ORIGINAL_INTEGRITY/);
 a.throws(()=>preparePublish(opts(),verified({planAvailable:false})),/PROCESSING_DISABLED/);
});
test('no habilita voz, branding, ni texto por plan solamente',()=>{
 a.throws(()=>preparePublish(opts({voiceSource:'custom',variants:[{...v,voiceover:true,audioMode:'replace'}]}),verified()),/VOICEOVER_DISABLED/);
 a.throws(()=>preparePublish(opts({commercial:{description:true,hashtags:false,cta:false}}),verified()),/COMMERCIAL_TEXT_DISABLED/);
 a.throws(()=>preparePublish(opts({variants:[{...v,logo:true}]}),verified()),/BRANDING_DISABLED/);
});
test('voz EN+ES una reserva por original; clave de síntesis separada por idioma',()=>{
 const p=preparePublish(opts({voiceSource:'speech',narration:{id:asset,version:2},variants:['es','en'].map(language=>({...v,language,voiceover:true,audioMode:'replace'}))}),verified({entitlements:{voiceover:true}}));
 a.equal(p.voiceOriginalUnits,1);a.equal(p.voiceReservationGroup,`b3:voice-original:${asset}`);
 a.notEqual(durableKey({...scope,action:'voice',language:'es'}),durableKey({...scope,action:'voice',language:'en'}));
});
test('sin audio no invoca proveedor y sin journal duradero no ejecuta Speech',async()=>{
 const s=createStages({routerKey:'fixture',fetchImpl:()=>a.fail()});
 a.equal((await s.transcribe(scope,{hasAudio:false,durationMs:1000})).status,'no_audio');
 await a.rejects(s.speech(scope,speechInput),/DURABLE_JOURNAL_REQUIRED/);
});
test('STT multipart conserva marca medida y normaliza el idioma',async()=>{
 const s=createStages({groqKey:'fixture',journal:claim(),fetchImpl:async(url,opts)=>{
  a.equal(url,'https://api.groq.com/openai/v1/audio/transcriptions');a.equal(opts.body.get('timestamp_granularities[]'),'segment');
  a.equal(opts.body.get('file').type,'audio/wav');a.equal(opts.redirect,'error');
  return json({language:'spanish',text:'Hola',segments:[{start:0,end:.3,text:'Hola'}]});
 }});
 const result=await s.transcribe(scope,{wav,hasAudio:true,durationMs:1000});a.equal(result.language,'es');a.equal(result.segments[0].end_ms,300);
});
test('sin texto se distingue de sin pista; no se declara silencio',async()=>{
 const s=createStages({groqKey:'fixture',journal:claim(),fetchImpl:async()=>json({language:'en',text:' ',segments:[]})});
 a.equal((await s.transcribe(scope,{wav,hasAudio:true,durationMs:1000})).status,'no_transcript');
});
test('Speech usa hechos como datos, guarda borrador y no regenera un resultado reservado',async()=>{
 let last,calls=0;const journal={claim:async()=>last?{status:'cached',result:last}:{status:'claimed',lease:'fixture'},complete:async({result})=>{last=result;},uncertain:async()=>a.fail()};
 const s=createStages({routerKey:'fixture',journal,fetchImpl:async(_,opts)=>{calls++;const data=JSON.parse(opts.body);a.equal(data.messages[0].role,'system');a.match(data.messages[0].content,/No inventes/);a.equal(JSON.parse(data.messages[1].content).approvedFacts[0],'Abre a las 10');return choice(speechOutput);}});
 a.equal((await s.speech(scope,speechInput)).status,'draft');await s.speech(scope,speechInput);a.equal(calls,1);
});
test('timeout ambiguo marca conciliación y no repite una reserva incierta',async()=>{
 let state='new',hits=0;const journal={claim:async()=>state==='new'?{status:'claimed',lease:'fixture'}:{status:'running'},complete:async()=>a.fail(),uncertain:async()=>{state='unknown';}};
 const s=createStages({routerKey:'fixture',journal,fetchImpl:async()=>{hits++;throw new Error('timeout');}});
 await a.rejects(s.speech(scope,speechInput),/RECONCILE_REQUIRED/);await a.rejects(s.speech(scope,speechInput),/RECONCILE_REQUIRED/);a.equal(hits,1);
});
test('traducción conserva IDs y tiempos y rechaza IDs inventados',async()=>{
 const segments=[{sequence:0,start_ms:0,end_ms:700,body:'Hola'}];
 const good=createStages({routerKey:'fixture',journal:claim(),fetchImpl:async()=>choice({segments:[{sequence:0,body:'Hello'}]})});
 a.match((await good.translate(scope,{sourceLanguage:'es',target:'en',segments})).srt,/00:00:00,700/);
 const bad=createStages({routerKey:'fixture',journal:claim(),fetchImpl:async()=>choice({segments:[{sequence:1,body:'Hello'}]})});
 await a.rejects(bad.translate(scope,{sourceLanguage:'es',target:'en',segments}),/RECONCILE_REQUIRED/);
});
test('texto comercial devuelve sólo lo pedido y queda en borrador',async()=>{
 const s=createStages({routerKey:'fixture',journal:claim(),fetchImpl:async()=>choice({hashtags:['#Guanajuato']})});
 a.deepEqual(await s.copy(scope,{language:'es',approvedFacts:['En Guanajuato'],requested:{hashtags:true}}),{hashtags:['#Guanajuato'],status:'draft'});
});
const approved={id:asset,version:1,organizationId:org,status:'approved',language:'es',text:'Hola',sha256:digest('Hola')};
const voiceOptions={language:'es',voiceId:'fixture-voice',maxMs:1000};
test('no llama TTS sin voz prevalidada o sin versión aprobada',async()=>{
 const config={routerKey:'fixture',journal:claim(),inspectAudio:async()=>({duration_seconds:.6,sha256:digest(wav)}),fetchImpl:()=>a.fail()};
 await a.rejects(createStages(config).voice(scope,approved,voiceOptions),/VOICE_DISABLED/);
 await a.rejects(createStages({...config,voices:{es:['fixture-voice']}}).voice(scope,{...approved,status:'draft'},voiceOptions),/VOICE_APPROVED_VERSION/);
});
test('TTS verifica WAV, mide duración y etiqueta voz IA; no acepta JSON ni corta audio largo',async()=>{
 const cfg={routerKey:'fixture',journal:claim(),voices:{es:['fixture-voice']}};
 const raw=async()=>new Response(wav,{headers:{'Content-Type':'audio/wav'}});
 const inspectAudio=async()=>({duration_seconds:.6,sha256:digest(wav)});
 const v=await createStages({...cfg,fetchImpl:raw,inspectAudio}).voice(scope,approved,voiceOptions);
 a.equal(v.aiGenerated,true);a.equal(v.requiresSeparateAlignment,true);
 await a.rejects(createStages({...cfg,fetchImpl:async()=>json({error:'no'}),inspectAudio}).voice(scope,approved,voiceOptions),/RECONCILE_REQUIRED/);
 await a.rejects(createStages({...cfg,fetchImpl:raw,inspectAudio:async()=>({duration_seconds:2,sha256:digest(wav)})}).voice(scope,approved,voiceOptions),/RECONCILE_REQUIRED/);
});
test('render con voz y subtítulos exige alineación de esos bytes antes de red',async()=>{
 const media=createPrivateMedia({token:'x'.repeat(32),fetchImpl:()=>a.fail()});const video=Buffer.from('video');
 await a.rejects(media.render({video,videoSha:hash,maxMs:2000,mode:'replace',voice:{wav,sha256:digest(wav),aiGenerated:true},segments:[{sequence:0,start_ms:0,end_ms:500,body:'Hola'}]}),/NARRATION_ALIGNMENT_REQUIRED/);
});

test('Speech creativo con solo una idea, sin hechos ni ocho secciones obligatorias',async()=>{
 let calls=0;
 const s=createStages({routerKey:'fixture',journal:claim(),fetchImpl:async(_,opts)=>{
   calls++;const data=JSON.parse(opts.body),input=JSON.parse(data.messages[1].content);
   a.equal(input.idea,'Quiero explicar cómo preparar un paquete');a.deepEqual(input.approvedFacts,[]);
   a.equal(input.audience,'');a.equal(input.tone,'');a.match(data.messages[0].content,/Puedes combinar u omitir piezas/);
   return choice({full_script:'Antes de enviar tu paquete, revisa cómo protegerlo. Elige un embalaje adecuado y comprueba que esté cerrado.',estimated_seconds:12});
 }});
 const result=await s.speech(scope,{idea:'Quiero explicar cómo preparar un paquete',language:'es',durationLimit:20});
 a.equal(result.status,'draft');a.equal(result.first_open_loop,'');a.match(result.prompt_version,/flex/);a.equal(calls,1);
 await a.rejects(s.speech(scope,{idea:'',language:'es',durationLimit:20}),/SPEECH_INPUT/);a.equal(calls,1);
});

test('texto de Publish desde transcripción no verificada, acotado y sólo en borrador',async()=>{
 let calls=0;
 const s=createStages({routerKey:'fixture',journal:claim(),fetchImpl:async(_,opts)=>{calls++;const body=JSON.parse(opts.body);a.equal(body.max_tokens,900);a.match(body.messages[0].content,/no verificado/);a.deepEqual(JSON.parse(body.messages[1].content),{language:'es',approvedFacts:[],transcript:'Te cuento mi paseo',fields:['description','cta']});return choice({description:'Un paseo para descubrir',cta:'Explora más'});}});
 const requested={description:true,hashtags:false,cta:true};
 const copy=await s.copy(scope,{language:'es',transcript:'Te cuento mi paseo',requested});a.equal(copy.status,'draft');a.equal(copy.cta,'Explora más');a.equal(calls,1);
 await a.rejects(s.copy(scope,{language:'es',transcript:' ',requested}),/COPY_INPUT/);
 await a.rejects(s.copy(scope,{language:'es',transcript:'a'.repeat(12001),requested}),/COPY_INPUT/);a.equal(calls,1);
 const bad=createStages({routerKey:'fixture',journal:claim(),fetchImpl:async()=>choice({description:'Paseo',cta:'Explora',hashtags:['#NoPedido']})});
 await a.rejects(bad.copy(scope,{language:'es',transcript:'Paseo',requested}),/RECONCILE_REQUIRED/);
});
test('opciones de copia de Publish estrictas y compatibles con trabajos antiguos',()=>{
 const {publishCopyOptions}=require('../server/publish/publish-core.cjs');
 a.deepEqual(publishCopyOptions(undefined),{description:false,hashtags:false,cta:false});
 a.deepEqual(publishCopyOptions({description:true,hashtags:false,cta:true}),{description:true,hashtags:false,cta:true});
 for(const x of [null,[],{description:true,hashtags:false},{description:true,hashtags:false,cta:1},{description:true,hashtags:false,cta:true,extra:true}])a.throws(()=>publishCopyOptions(x),/COMMERCIAL/);
});

test('OpenRouter MP3 normalizado por FFmpeg antes de medir; journal no guarda audio',async()=>{
 const mp3=Buffer.from('fixture-mp3');let normalized=0,measured=0,stored;
 const journal={...claim(),complete:async({result})=>{stored=result}};
 const s=createStages({routerKey:'fixture',journal,voices:{es:['fixture-voice']},normalizeAudio:async(raw,max)=>{normalized++;a.deepEqual(raw,mp3);a.equal(max,1000);return wav},inspectAudio:async(raw)=>{measured++;a.deepEqual(raw,wav);return {duration_seconds:.6,sha256:digest(wav)}},fetchImpl:async(url,req)=>{a.equal(url,'https://openrouter.ai/api/v1/audio/speech');a.equal(JSON.parse(req.body).response_format,'mp3');return new Response(mp3,{headers:{'Content-Type':'audio/mpeg'}})}});
 const result=await s.voice(scope,approved,voiceOptions);
 a.equal(normalized,1);a.equal(measured,1);a.deepEqual(result.wav,wav);a.equal(stored.sha256,digest(wav));a.equal(stored.wav,undefined);
});
test('cuota de voz: 30% de originales, redondeada hacia abajo',()=>{
 const {voiceOriginalLimit}=require('../server/publish/publish-core.cjs');
 for(const [originals,expected] of [[2,0],[8,2],[10,3],[16,4],[24,7]])a.equal(voiceOriginalLimit(originals),expected);
 for(const bad of [-1,3.5,null,'10'])a.throws(()=>voiceOriginalLimit(bad),/VOICE_QUOTA_INPUT/);
});
