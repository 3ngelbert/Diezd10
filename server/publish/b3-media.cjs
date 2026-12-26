'use strict';
const {digest}=require('./b3-stages.cjs');
const {captionFiles}=require('./publish-core.cjs');
const base='http://diezd10_d10-ffmpeg:8000';
const mib=1024*1024;
const requireThat=(x,code)=>{if(!x)throw new Error(code);};
function createPrivateMedia({token,fetchImpl=fetch}){
 requireThat(typeof token==='string'&&token.length>=32,'MEDIA_DISABLED');
 async function post(path,payload,headers,expected,max,timeout){
  const response=await fetchImpl(base+path,{method:'POST',headers:{Authorization:`Bearer ${token}`,...headers},body:payload,redirect:'error',signal:AbortSignal.timeout(timeout)});
  requireThat(response.status===200&&response.headers.get('content-type')?.split(';')[0]===expected&&response.body,'PRIVATE_MEDIA_RESPONSE');
  const declared=response.headers.get('content-length');
  requireThat(declared===null||(/^[0-9]+$/.test(declared)&&Number(declared)<=max),'PRIVATE_MEDIA_SIZE');
  const reader=response.body.getReader();const chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;requireThat(size<=max,'PRIVATE_MEDIA_SIZE');chunks.push(Buffer.from(value));}}
  catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
  requireThat(size>0&&(declared===null||size===Number(declared)),'PRIVATE_MEDIA_SIZE');return Buffer.concat(chunks,size);
 }
 async function inspectAudio(wav){
  requireThat(Buffer.isBuffer(wav)&&wav.length>44&&wav.length<=12*mib,'AUDIO_INPUT');
  const out=JSON.parse((await post('/probe-audio',wav,{'Content-Type':'audio/wav'},'application/json',4096,25000)).toString());
  requireThat(out.sha256===digest(wav)&&Number.isFinite(out.duration_seconds)&&out.duration_seconds>0&&out.duration_seconds<=120,'AUDIO_PROBE');return out;
 }
 function videoArgs(video,videoSha,maxMs){
  requireThat(Buffer.isBuffer(video)&&video.length>0&&video.length<=100*mib&&digest(video)===videoSha&&Number.isSafeInteger(maxMs)&&maxMs>0&&maxMs<=120000,'VIDEO_INPUT');
  return {'Content-Type':'application/octet-stream','X-D10-Video-Sha256':videoSha,'X-D10-Max-Ms':String(maxMs)};
 }
 async function normalizeAudio(mp3,maxMs){
  requireThat(Buffer.isBuffer(mp3)&&mp3.length>0&&mp3.length<=12*mib&&Number.isSafeInteger(maxMs)&&maxMs>0&&maxMs<=120000,'AUDIO_INPUT');
  const wav=await post('/normalize-audio',mp3,{'Content-Type':'audio/mpeg','X-D10-Audio-Sha256':digest(mp3),'X-D10-Max-Ms':String(maxMs)},'audio/wav',4*mib,45000);
  requireThat(wav.length>44&&wav.toString('ascii',0,4)==='RIFF'&&wav.toString('ascii',8,12)==='WAVE','VOICE_FORMAT');return wav;
 }
 return {inspectAudio,normalizeAudio,
  async render({video,videoSha,maxMs,mode='original',voice,alignment,segments}){
   const headers=videoArgs(video,videoSha,maxMs);
   requireThat(['original','replace','duck'].includes(mode)&&(mode==='original')===(!voice),'AUDIO_MODE');
   const inputs=[video];headers['X-D10-Audio-Mode']=mode;
   if(voice){
    requireThat(voice.aiGenerated===true&&Buffer.isBuffer(voice.wav)&&voice.wav.length>44&&voice.wav.length<=12*mib&&digest(voice.wav)===voice.sha256,'VOICE_INTEGRITY');
    inputs.push(voice.wav);headers['X-D10-Audio-Bytes']=String(voice.wav.length);headers['X-D10-Audio-Sha256']=voice.sha256;
   }
   if(segments!==undefined){
    requireThat(Array.isArray(segments)&&segments.length>0&&segments.length<=2000,'CAPTION_SEGMENTS');
    if(voice){
     // Alignment must be a reviewed private record for these bytes, not text apportioned by character count.
     requireThat(alignment?.status==='approved'&&alignment.audioSha256===voice.sha256&&alignment.segmentsSha256===digest(JSON.stringify(segments)),'NARRATION_ALIGNMENT_REQUIRED');
     headers['X-D10-Aligned-Audio-Sha256']=voice.sha256;
    }
    const captions=Buffer.from(captionFiles(segments).srt);requireThat(captions.length<=512*1024,'CAPTION_SIZE');
    inputs.push(captions);headers['X-D10-Caption-Bytes']=String(captions.length);
   }
   const mp4=await post('/render',Buffer.concat(inputs),headers,'video/mp4',100*mib,300000);
   requireThat(mp4.length>12&&mp4.toString('ascii',4,8)==='ftyp','RENDER_FORMAT');
   return {data:mp4,sha256:digest(mp4),mimeType:'video/mp4',private:true,aiGeneratedVoice:!!voice};
  },
  async thumbnail({video,videoSha,maxMs}){
   const jpg=await post('/thumbnail',video,videoArgs(video,videoSha,maxMs),'image/jpeg',4*mib,35000);
   requireThat(jpg[0]===255&&jpg[1]===216&&jpg[jpg.length-2]===255&&jpg[jpg.length-1]===217,'THUMBNAIL_FORMAT');
   return {data:jpg,sha256:digest(jpg),mimeType:'image/jpeg',private:true};
  },
 };
}
module.exports={createPrivateMedia};
