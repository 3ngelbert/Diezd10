'use strict';
const {createHash}=require('node:crypto');
const {captionFiles}=require('./publish-core.cjs');
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const SHA=/^[a-f0-9]{64}$/;
const VOICE=/^[a-zA-Z0-9_-]{1,80}$/;
const MAX_WAV=4*1024*1024;
const digest=x=>createHash('sha256').update(x).digest('hex');
const need=(x,code)=>{if(!x)throw new Error(code)};
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function configuredVoices(env=process.env){
 return Object.fromEntries(['es','en'].map(lang=>[lang,[...new Set((env['D10_TTS_VOICES_'+lang.toUpperCase()]||'').split(',').map(x=>x.trim()).filter(x=>VOICE.test(x)))].slice(0,30)]));
}
function characterBudget(ms){
 need(Number.isSafeInteger(ms)&&ms>0&&ms<=120000,'VOICE_DURATION');
 // A per-language safety ceiling; actual audio duration is separately measured.
 return Math.min(2400,Math.floor(ms/50));
}
function normalizeNarration(text,ms){
 need(typeof text==='string'&&text.length<=4000&&!/[<>\p{Cf}\p{Cs}\p{Co}\p{Cn}]/u.test(text),'VOICE_TEXT');
 const plain=text.normalize('NFC').replace(/[\r\n\t]+/g,' ').replace(/\s+/gu,' ').trim();
 need(plain.length>0&&!/\p{Cc}/u.test(plain)&&[...plain].length<=characterBudget(ms),'VOICE_TEXT_BUDGET');
 return plain;
}
function voiceVariants(variants){
 need(Array.isArray(variants)&&variants.length>=1&&variants.length<=2,'VOICE_VARIANTS');
 const seen=new Set();
 for(const v of variants){
  need(v&&['es','en'].includes(v.language)&&!seen.has(v.language)&&typeof v.voiceover==='boolean'&&
    (v.voiceover?['replace','duck'].includes(v.audioMode):v.audioMode==='original'),'VOICE_VARIANTS');seen.add(v.language);
 }
 return variants.filter(v=>v.voiceover);
}
function parseNarrations({variants,raw,confirmed,voiceSource,voices,ms,requestId,organizationId}){
 const selected=voiceVariants(variants);
 if(!selected.length){need(raw===undefined&&confirmed===undefined&&voiceSource==null,'VOICE_UNUSED');return undefined;}
 need(confirmed===true&&voiceSource==='custom'&&record(raw)&&Object.keys(raw).length===selected.length&&UUID.test(requestId)&&UUID.test(organizationId),'VOICE_REVIEW_REQUIRED');
 const output={};
 for(const v of selected){
  const d=raw[v.language];
  need(Object.hasOwn(raw,v.language)&&record(d)&&Object.keys(d).length===2&&Object.hasOwn(d,'text')&&Object.hasOwn(d,'voiceId')&&VOICE.test(d.voiceId)&&voices[v.language]?.includes(d.voiceId),'VOICE_SELECTION');
  const text=normalizeNarration(d.text,ms);
  output[v.language]={id:requestId,version:1,status:'approved',organizationId,language:v.language,text,sha256:digest(text),voiceId:d.voiceId,characters:[...text].length};
 }
 return output;
}
function validateNarrations({variants,narrations,voiceSource,confirmed,voices,ms,requestId,organizationId}){
 if(!record(narrations))return parseNarrations({variants,raw:narrations,confirmed,voiceSource,voices,ms,requestId,organizationId});
 const selected=voiceVariants(variants);
 const raw=Object.fromEntries(Object.entries(narrations).map(([lang,d])=>[lang,{text:d?.text,voiceId:d?.voiceId}]));
 const expected=parseNarrations({variants,raw,confirmed,voiceSource,voices,ms,requestId,organizationId});
 need(expected&&Object.keys(narrations).length===selected.length,'VOICE_REVIEW_REQUIRED');
 for(const [lang,s] of Object.entries(expected)){
  const actual=narrations[lang];
  need(record(actual)&&Object.keys(actual).length===Object.keys(s).length&&Object.keys(s).every(k=>actual[k]===s[k]),'VOICE_REVIEW_INTEGRITY');
 }
 return expected;
}
function voiceKey(org,content,asset){
 need([org,content,asset].every(x=>typeof x==='string'&&UUID.test(x)),'VOICE_KEY');
 return 'd10-media-processed/voice/'+org+'/'+content+'/'+asset+'.wav';
}
function canonicalSegments(segments,maxMs){
 const clean=captionFiles(segments).segments.map(s=>({sequence:s.sequence,start_ms:s.start_ms,end_ms:s.end_ms,body:s.body}));
 need(clean.length>0&&clean.length<=500&&clean.every(s=>s.end_ms<=maxMs)&&Buffer.byteLength(JSON.stringify(clean))<=100000,'VOICE_ALIGNMENT_TIMING');
 return clean;
}
const words=x=>x.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function reviewEntry({assetId,approved,voice,alignment,maxMs}){
 need(UUID.test(assetId)&&voice.aiGenerated===true&&voice.language===approved.language&&Buffer.isBuffer(voice.wav)&&voice.wav.length>44&&voice.wav.length<=MAX_WAV&&digest(voice.wav)===voice.sha256&&Number.isFinite(voice.durationSeconds)&&voice.durationSeconds>0&&voice.durationSeconds*1000<=maxMs,'VOICE_ARTIFACT');
 need(alignment.status==='draft'&&alignment.language===approved.language,'VOICE_ALIGNMENT_LANGUAGE');
 const segments=canonicalSegments(alignment.segments,Math.round(voice.durationSeconds*1000));
 return {assetId,language:approved.language,voiceId:approved.voiceId,narrationSha256:approved.sha256,approvedText:approved.text,audioSha256:voice.sha256,bytes:voice.wav.length,durationSeconds:voice.durationSeconds,segments,segmentsSha256:digest(JSON.stringify(segments)),textMatches:words(segments.map(s=>s.body).join(' '))===words(approved.text)};
}
function reviewHash(jobId,entries){
 need(UUID.test(jobId)&&Array.isArray(entries)&&entries.length>=1&&entries.length<=2,'VOICE_REVIEW');
 // Hash fixed-order arrays, never unordered JSONB object keys.
 return digest(JSON.stringify([jobId,entries.map(x=>[x.assetId,x.language,x.voiceId,x.narrationSha256,x.audioSha256,x.bytes,x.durationSeconds,x.segmentsSha256,x.textMatches])]));
}
function verifyReview(jobId,result,narrations,maxMs,phase){
 need(result?.phase===phase&&SHA.test(result.reviewHash)&&Array.isArray(result.voices)&&result.voices.length===Object.keys(narrations).length,'VOICE_REVIEW_STATE');
 const seen=new Set();
 const entries=result.voices.map(e=>{
  const approved=narrations[e?.language];
  need(approved&&!seen.has(e.language)&&UUID.test(e.assetId)&&e.voiceId===approved.voiceId&&e.narrationSha256===approved.sha256&&e.approvedText===approved.text&&SHA.test(e.audioSha256)&&Number.isSafeInteger(e.bytes)&&e.bytes>44&&e.bytes<=MAX_WAV&&Number.isFinite(e.durationSeconds)&&e.durationSeconds>0&&e.durationSeconds*1000<=maxMs,'VOICE_REVIEW_INTEGRITY');
  seen.add(e.language);
  const segments=canonicalSegments(e.segments,Math.round(e.durationSeconds*1000));
  need(e.segmentsSha256===digest(JSON.stringify(segments))&&e.textMatches===(words(segments.map(s=>s.body).join(' '))===words(approved.text)),'VOICE_ALIGNMENT_INTEGRITY');
  return {...e,segments};
 });
 need(reviewHash(jobId,entries)===result.reviewHash,'VOICE_REVIEW_HASH');
 return entries;
}
function approvedAudio(entry,wav){
 need(Buffer.isBuffer(wav)&&wav.length===entry.bytes&&digest(wav)===entry.audioSha256&&wav.toString('ascii',0,4)==='RIFF'&&wav.toString('ascii',8,12)==='WAVE','VOICE_AUDIO_INTEGRITY');
 return {voice:{wav,sha256:entry.audioSha256,aiGenerated:true,language:entry.language,durationSeconds:entry.durationSeconds},alignment:{status:'approved',audioSha256:entry.audioSha256,segmentsSha256:entry.segmentsSha256},segments:entry.segments};
}
module.exports={configuredVoices,characterBudget,parseNarrations,validateNarrations,voiceKey,MAX_WAV,reviewEntry,verifyReview,reviewHash,approvedAudio};
