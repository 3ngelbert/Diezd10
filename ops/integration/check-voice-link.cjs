'use strict';
// Explicit operator-only diagnostic. Synthetic sentence and black video, no database, R2,
// user content, subscription or public publishing. One paid TTS request per invocation.
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {randomUUID}=require('node:crypto');
const {createStages,digest}=require('../../server/publish/b3-stages.cjs');
const {createPrivateMedia}=require('../../server/publish/b3-media.cjs');
async function runVoiceLink(env=process.env,{providerFetch,mediaFetch}={}){
 if(env.D10_VOICE_LINK_TEST!=='1')throw new Error('VOICE_LINK_OPT_IN_REQUIRED');
 const key=env.D10_OPENROUTER_KEY,token=env.D10_FFMPEG_SERVER_TOKEN;
 if(!key||token?.length<32||!token)throw new Error('VOICE_LINK_CONFIG');
 const video=Buffer.from((await fs.readFile(path.join(__dirname,'voice-link-fixture.b64'),'utf8')).trim(),'base64');
 const media=createPrivateMedia({token,fetchImpl:mediaFetch});
 // Verify the real private FFmpeg endpoint before any provider call.
 await media.thumbnail({video,videoSha:digest(video),maxMs:8000});
 const probeMp3=Buffer.from((await fs.readFile(path.join(__dirname,'voice-link-probe.b64'),'utf8')).trim(),'base64');
 await media.inspectAudio(await media.normalizeAudio(probeMp3,1000));
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'d10-voice-link-'));
 try{
  const journal={
   async claim({key}){const lease=randomUUID();await fs.writeFile(path.join(tmp,key.replaceAll(':','_')),JSON.stringify({lease,status:'claimed'}),{flag:'wx',mode:0o600});return {status:'claimed',lease};},
   async complete({key,lease,result}){await fs.writeFile(path.join(tmp,key.replaceAll(':','_')),JSON.stringify({lease,status:'completed',result}),{mode:0o600});},
   async uncertain({key,lease}){await fs.writeFile(path.join(tmp,key.replaceAll(':','_')),JSON.stringify({lease,status:'uncertain'}),{mode:0o600});},
  };
  // Publicly documented preset, for this Spanish synthetic check only, not a production default.
  const voiceId=env.D10_TTS_TEST_VOICE||'voice_3150';
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(voiceId))throw new Error('VOICE_LINK_CONFIG');
  const organizationId=randomUUID(),subjectId=randomUUID(),text='Hola, esta es una prueba de voz de Diezd10.';
  const scope={organizationId,subjectId,materialSha:digest(video)};
  const stages=createStages({routerKey:key,journal,fetchImpl:providerFetch,voices:{es:[voiceId]},inspectAudio:media.inspectAudio,normalizeAudio:media.normalizeAudio});
  const voice=await stages.voice(scope,{id:randomUUID(),version:1,organizationId,status:'approved',language:'es',text,sha256:digest(text)},{language:'es',voiceId,maxMs:8000});
  const render=await media.render({video,videoSha:digest(video),maxMs:8000,mode:'replace',voice,alignment:undefined,segments:undefined});
  return {status:'ok',provider:'openrouter',normalization:'mp3/pcm16-mono',voiceSeconds:voice.durationSeconds,videoBytes:render.data.length,aiGeneratedVoice:render.aiGeneratedVoice};
 }finally{await fs.rm(tmp,{recursive:true,force:true})}
}
if(require.main===module)runVoiceLink().then(result=>console.log(JSON.stringify(result))).catch(err=>{
 // No provider bodies, keys, stack traces or internal URLs in console output.
 const safe=typeof err?.message==='string'&&/^[A-Z_]{3,80}$/.test(err.message)?err.message:'VOICE_LINK_FAILED';
 console.error(safe);process.exitCode=1;
});
module.exports={runVoiceLink};
