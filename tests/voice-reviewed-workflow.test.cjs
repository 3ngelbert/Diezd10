'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const {configuredVoices,characterBudget,parseNarrations,validateNarrations,voiceKey,reviewEntry,verifyReview,reviewHash,approvedAudio}=require('../server/publish/voice-review.cjs');
const {createPrivateMedia}=require('../server/publish/b3-media.cjs');
const {createStages,digest}=require('../server/publish/b3-stages.cjs');
const {planPublish,voiceOriginalLimit}=require('../server/publish/publish-core.cjs');
const org='11111111-1111-4111-8111-111111111111',jobId='22222222-2222-4222-8222-222222222222',asset='33333333-3333-4333-8333-333333333333';
const variants=[{language:'es',voiceover:true,audioMode:'replace',subtitles:true,burnIn:true,logo:false,cover:false,endScreen:false}];
const voices={es:['fixture_voice'],en:['fixture_en']};
const input={variants,raw:{es:{voiceId:'fixture_voice',text:'Hola Diezd10'}},confirmed:true,voiceSource:'custom',voices,ms:4000,requestId:jobId,organizationId:org};
const approved=parseNarrations(input);
test('reviewed version, allowlist and character quota per language',()=>{
 a.equal(characterBudget(4000),80);a.equal(characterBudget(120000),2400);
 a.equal(approved.es.sha256,digest('Hola Diezd10'));a.equal(approved.es.characters,12);
 a.deepEqual(validateNarrations({...input,narrations:approved}),approved);
 a.throws(()=>parseNarrations({...input,confirmed:false}),/VOICE_REVIEW_REQUIRED/);
 a.throws(()=>parseNarrations({...input,raw:{es:{voiceId:'outside',text:'Hola'}}}),/VOICE_SELECTION/);
 a.throws(()=>parseNarrations({...input,raw:{es:{voiceId:'fixture_voice',text:'a'.repeat(81)}}}),/VOICE_TEXT_BUDGET/);
 a.throws(()=>validateNarrations({...input,narrations:{es:{...approved.es,text:'otro'}}}),/VOICE_REVIEW_INTEGRITY/);
 a.deepEqual(configuredVoices({D10_TTS_VOICES_ES:'voice_3150,voice_3150, bad voice ',D10_TTS_VOICES_EN:'voice_en'}),{es:['voice_3150'],en:['voice_en']});
 const bilingual=[...variants,{...variants[0],language:'en'}];
 const pair=parseNarrations({...input,variants:bilingual,raw:{...input.raw,en:{voiceId:'fixture_en',text:'Hello Diezd10'}}});
 a.notEqual(pair.es.sha256,pair.en.sha256);
 const p=planPublish({plan:'growth',durationSeconds:4,hasAudio:true,variants:bilingual,commercial:{description:false,hashtags:false,cta:false},voiceSource:'custom'});
 a.equal(p.voiceOriginalUnits,1);a.equal(p.requestedVariants,2);a.equal(voiceOriginalLimit(24),7);
 a.throws(()=>planPublish({plan:'free',durationSeconds:4,hasAudio:true,variants,commercial:{description:false,hashtags:false,cta:false},voiceSource:'custom'}),/FEATURE_NOT_ALLOWED/);
});
test('Personal Premium shares Growth audiovisual limits, not free entitlements',()=>{
 const options={durationSeconds:120,hasAudio:true,variants,commercial:{description:false,hashtags:false,cta:false},voiceSource:'custom'};
 const expected=planPublish({...options,plan:'growth'});
 a.deepEqual(planPublish({...options,plan:'personal_premium'}),expected);
 a.deepEqual(expected.limits,{originals:24,seconds:120,scripts:60,voices:7,pieces:48});
 a.throws(()=>planPublish({...options,plan:'personal_premium',durationSeconds:121}),/DURATION/);
 a.throws(()=>planPublish({...options,plan:'personal_free',durationSeconds:60}),/FEATURE_NOT_ALLOWED/);
});
function wavFixture(){const b=Buffer.alloc(60);b.write('RIFF',0);b.write('WAVE',8);return b;}
test('alignment review is bound to exact WAV, approved text and measured timings, JSONB key-order stable',()=>{
 const wav=wavFixture(),voice={wav,sha256:digest(wav),durationSeconds:1,language:'es',aiGenerated:true};
 const alignment={status:'draft',language:'es',segments:[{sequence:0,start_ms:0,end_ms:500,body:'Hola Diezd10'}]};
 const e=reviewEntry({assetId:asset,approved:approved.es,voice,alignment,maxMs:4000});
 const r={phase:'voice_render_approved',reviewHash:reviewHash(jobId,[e]),voices:[e]};
 const shuffled={...r,voices:[{...e,segments:[{body:'Hola Diezd10',end_ms:500,start_ms:0,sequence:0}]}]};
 a.deepEqual(verifyReview(jobId,shuffled,approved,4000,'voice_render_approved'),[e]);
 a.throws(()=>verifyReview(jobId,{...r,phase:'voice_alignment_review'},approved,4000,'voice_render_approved'),/VOICE_REVIEW_STATE/);
 a.throws(()=>verifyReview(jobId,{...r,voices:[{...e,segments:[{...e.segments[0],body:'otro'}]}]},approved,4000,'voice_render_approved'),/VOICE_ALIGNMENT_INTEGRITY/);
 const copy=Buffer.from(wav);copy[59]=1;a.throws(()=>approvedAudio(e,copy),/VOICE_AUDIO_INTEGRITY/);
 const data=approvedAudio(e,wav);a.equal(data.alignment.audioSha256,e.audioSha256);a.equal(data.alignment.status,'approved');
 a.throws(()=>reviewEntry({assetId:asset,approved:approved.es,voice,alignment:{...alignment,language:'en'},maxMs:4000}),/VOICE_ALIGNMENT_LANGUAGE/);
 a.throws(()=>reviewEntry({assetId:asset,approved:approved.es,voice,alignment:{...alignment,segments:[{...alignment.segments[0],end_ms:1001}]},maxMs:4000}),/VOICE_ALIGNMENT_TIMING/);
 const mismatch=reviewEntry({assetId:asset,approved:approved.es,voice,alignment:{...alignment,segments:[{...alignment.segments[0],body:'Hola diferente'}]},maxMs:4000});
 a.equal(mismatch.textMatches,false);
 a.throws(()=>voiceKey('../escape',org,asset),/VOICE_KEY/);
});
const available=spawnSync('ffmpeg',['-version']).status===0&&spawnSync('python',['--version']).status===0;
test('mock TTS + measured STT alignment, real FFmpeg normalized WAV and reviewed final render (no second synthesis)',{skip:!available,timeout:90000},async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'d10-voice-review-')),token='fixture-not-a-real-credential-00000000';
 const child=spawn('python',['-u','-c','import server; s=server.HTTPServer(("127.0.0.1",0),server.Handler); print(s.server_port,flush=True); s.serve_forever()'],{
  cwd:path.resolve(__dirname,'../ops/b3/ffmpeg'),env:{...process.env,D10_MEDIA_TOKEN:token,D10_WORK_DIR:tmp,D10_B3_PRIVATE_MEDIA:'1'},stdio:['ignore','pipe','ignore']});
 try{
  const port=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('FFmpeg startup timeout')),5000);child.stdout.once('data',d=>{clearTimeout(timer);resolve(Number(String(d).trim()))});child.once('error',reject);child.once('exit',code=>reject(Error('FFmpeg exit '+code)))});
  const media=createPrivateMedia({token,fetchImpl:(url,opts)=>fetch('http://127.0.0.1:'+port+new URL(url).pathname,opts)});
  const source=path.join(tmp,'video.mp4'),mp3Path=path.join(tmp,'test.mp3');
  a.equal(spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=30','-f','lavfi','-i','sine=frequency=350:sample_rate=16000','-t','4','-threads','2','-c:v','libx264','-c:a','aac',source]).status,0);
  a.equal(spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency=440:sample_rate=16000','-t','1','-c:a','libmp3lame',mp3Path]).status,0);
  const video=await fs.readFile(source),mp3=await fs.readFile(mp3Path),calls=[];
  const claimed=new Set(),journal={async claim({key}){if(claimed.has(key))return {status:'uncertain'};claimed.add(key);return {status:'claimed',lease:'fixture'}},async complete(){},async uncertain(){}};
  const stages=createStages({routerKey:'fixture',groqKey:'fixture',journal,voices,inspectAudio:media.inspectAudio,normalizeAudio:media.normalizeAudio,fetchImpl:async(url,init)=>{
   calls.push(url);
   if(url.includes('openrouter')){a.equal(JSON.parse(init.body).input,approved.es.text);return new Response(mp3,{headers:{'Content-Type':'audio/mpeg'}});}
   a.ok(init.body instanceof FormData);return Response.json({language:'spanish',text:'Hola Diezd10',segments:[{start:0,end:.5,text:'Hola Diezd10'}]});
  }});
  const scope={organizationId:org,subjectId:jobId,materialSha:digest(video)};
  const voice=await stages.voice(scope,approved.es,{language:'es',voiceId:approved.es.voiceId,maxMs:4000});
  const alignment=await stages.transcribe(scope,{wav:voice.wav,hasAudio:true,durationMs:Math.round(voice.durationSeconds*1000),narration:true});
  const entry=reviewEntry({assetId:asset,approved:approved.es,voice,alignment,maxMs:4000});
  const review={phase:'voice_alignment_review',reviewHash:reviewHash(jobId,[entry]),voices:[entry]};
  a.throws(()=>verifyReview(jobId,review,approved,4000,'voice_render_approved'),/VOICE_REVIEW_STATE/);
  const [verified]=verifyReview(jobId,{...review,phase:'voice_render_approved'},approved,4000,'voice_render_approved');
  const args=approvedAudio(verified,voice.wav);
  for(const mode of ['replace','duck']){
   const rendered=await media.render({video,videoSha:digest(video),maxMs:4000,mode,...args});
   a.equal(rendered.aiGeneratedVoice,true);a.ok(rendered.data.length>1000);
   const output=path.join(tmp,mode+'.mp4');await fs.writeFile(output,rendered.data);
   const probe=JSON.parse(spawnSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type,codec_name','-of','json',output],{encoding:'utf8'}).stdout);
   a.ok(probe.streams.some(s=>s.codec_type==='audio'&&s.codec_name==='aac'));a.ok(Math.abs(Number(probe.format.duration)-4)<.12);
  }
  a.equal(calls.length,2);
  await a.rejects(stages.voice(scope,approved.es,{language:'es',voiceId:approved.es.voiceId,maxMs:4000}),/RECONCILE_REQUIRED/);
  a.equal(calls.length,2);
 }finally{if(child.exitCode===null){child.kill();await once(child,'exit').catch(()=>{})}await fs.rm(tmp,{recursive:true,force:true})}
});
