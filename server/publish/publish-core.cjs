'use strict';
const PLANS = Object.freeze({
  free:{originals:2,seconds:60,scripts:2,voices:0,pieces:2},
  essential:{originals:8,seconds:120,scripts:16,voices:2,pieces:16},
  business:{originals:16,seconds:120,scripts:32,voices:4,pieces:32},
  growth:{originals:24,seconds:120,scripts:60,voices:7,pieces:48},
});
const SPEECH_FIELDS=['hook','introduction','first_body','first_open_loop','second_body','second_open_loop','final_body','call_to_action'];
function need(ok,code){if(!ok)throw new Error(code);}
function str(x,max){return typeof x==='string'&&x.trim()&&x.length<=max;}
function bool(x){return typeof x==='boolean';}
// Paid-plan allowance is counted in originals, not output languages or seconds.
function voiceOriginalLimit(originals){need(Number.isSafeInteger(originals)&&originals>=0,'VOICE_QUOTA_INPUT');return Math.floor(originals/10)*3+Math.floor((originals%10)*3/10);}
// Optional draft copy is bundled per reserved processed piece, not the commercial assistant.
function publishCopyOptions(value){
  if(value===undefined)return {description:false,hashtags:false,cta:false};
  const keys=['description','hashtags','cta'];
  need(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===3&&keys.every(k=>Object.hasOwn(value,k)&&bool(value[k])),'COMMERCIAL');
  return {description:value.description,hashtags:value.hashtags,cta:value.cta};
}
// For server-side planning only. No authorization, reservation or provider calls.
function planPublish({plan,durationSeconds,hasAudio,variants,commercial,voiceSource}){
  if(plan==='personal_free')plan='free';
  if(plan==='personal_premium')plan='growth';
  need(Object.hasOwn(PLANS,plan),'PLAN_NOT_SUPPORTED');
  const limits=PLANS[plan];
  need(Number.isFinite(durationSeconds)&&durationSeconds>0&&durationSeconds<=limits.seconds,'DURATION');
  need(bool(hasAudio),'AUDIO_METADATA');
  need(Array.isArray(variants)&&variants.length>=1&&variants.length<=2,'VARIANTS');
  need(commercial&&['description','hashtags','cta'].every(k=>bool(commercial[k])),'COMMERCIAL');
  const seen=new Set(); let requiresText=false, requiresSTT=false;
  const steps=[];
  for(const v of variants){
    need(v&&['es','en'].includes(v.language)&&!seen.has(v.language),'VARIANT_LANGUAGE');seen.add(v.language);
    need(['subtitles','voiceover','logo','cover','endScreen','burnIn'].every(k=>bool(v[k])),'VARIANT_FLAGS');
    need(['original','replace','duck'].includes(v.audioMode),'AUDIO_MODE');
    need(v.voiceover?v.audioMode!=='original':v.audioMode==='original','AUDIO_MODE_CONFLICT');
    need(!v.burnIn||v.subtitles,'BURN_IN_REQUIRES_SUBTITLES');
    need(plan!=='free'||(v.language==='es'&&!v.voiceover&&!v.logo&&!v.cover&&!v.endScreen),'FEATURE_NOT_ALLOWED');
    if(v.voiceover)requiresText=true;
    if(v.subtitles&&!v.voiceover&&hasAudio)requiresSTT=true;
    steps.push({language:v.language,
      subtitleSource:v.subtitles?(v.voiceover?'alignedNarration':hasAudio?'originalTranscript':'noAudio'):null,
      needsTTS:v.voiceover,needsRender:v.voiceover||v.burnIn||v.logo||v.cover||v.endScreen,
      audioMode:v.audioMode,branding:{logo:v.logo,cover:v.cover,endScreen:v.endScreen}});
  }
  const hasCommercial=['description','hashtags','cta'].some(k=>commercial[k]);
  if(hasCommercial&&hasAudio) requiresSTT=true;
  if(requiresText){
    need(['transcript','speech','custom'].includes(voiceSource),'VOICE_SOURCE_REQUIRED');
    if(voiceSource==='transcript'){need(hasAudio,'NO_AUDIO_STREAM');requiresSTT=true;}
  } else need(voiceSource==null,'UNUSED_VOICE_SOURCE');
  return {limits:{...limits},requiresSTT,requiresCommercialText:hasCommercial,
    requiresApprovedNarration:requiresText,voiceOriginalUnits:requiresText?1:0,
    // New output versions are candidates; actual incremental reservation depends on ledger.
    requestedVariants:variants.length,steps};
}
function normalizeSTT(raw,{durationMs,hasAudio}){
  need(Number.isSafeInteger(durationMs)&&durationMs>0&&durationMs<=120000,'DURATION_MS');
  need(bool(hasAudio),'AUDIO_METADATA');
  if(!hasAudio)return {status:'no_audio',language:null,segments:[],transcript:''};
  need(raw&&typeof raw.text==='string'&&Array.isArray(raw.segments)&&raw.segments.length<=2000,'STT_RESPONSE');
  const language=raw.language;
  // Keep provider language value; map it server-side against supported language codes.
  need(str(language,80),'STT_LANGUAGE');
  const segments=[];
  let prev=0;
  for(const s of raw.segments){
    need(s&&Number.isFinite(s.start)&&Number.isFinite(s.end)&&s.start>=0&&s.end>s.start&&typeof s.text==='string','STT_SEGMENT');
    const start_ms=Math.round(s.start*1000),end_ms=Math.round(s.end*1000);
    need(start_ms>=prev&&end_ms>start_ms&&end_ms<=durationMs,'STT_TIMING_REVIEW_REQUIRED');
    if(s.text.trim()){need(str(s.text,4000),'STT_TEXT');segments.push({sequence:segments.length,start_ms,end_ms,body:s.text.trim()});}
    prev=end_ms;
  }
  if(!segments.length){need(!raw.text.trim(),'TEXT_WITHOUT_TIMING');return {status:'no_transcript',language,segments:[],transcript:''};}
  return {status:'draft',language,segments,transcript:raw.text.trim()};
}
function applyTranslation(segments,translated){
  need(Array.isArray(segments)&&Array.isArray(translated)&&segments.length===translated.length,'TRANSLATION_COUNT');
  const byId=new Map();
  for(const t of translated){need(t&&Number.isInteger(t.sequence)&&str(t.body,4000)&&!byId.has(t.sequence),'TRANSLATION_RESPONSE');byId.set(t.sequence,t.body.trim());}
  return segments.map(s=>{need(byId.has(s.sequence),'TRANSLATION_ID');return {...s,body:byId.get(s.sequence)};});
}
function clock(ms,sep){need(Number.isSafeInteger(ms)&&ms>=0,'TIMESTAMP');const pad=(n,w)=>String(n).padStart(w,'0');return pad(Math.floor(ms/3600000),2)+':'+pad(Math.floor(ms/60000)%60,2)+':'+pad(Math.floor(ms/1000)%60,2)+sep+pad(ms%1000,3);}
function captionFiles(segments){
  need(Array.isArray(segments),'SEGMENTS');
  let prev=0;
  const clean=segments.map((s,i)=>{
    need(s.sequence===i&&Number.isSafeInteger(s.start_ms)&&Number.isSafeInteger(s.end_ms)&&s.start_ms>=prev&&s.end_ms>s.start_ms&&str(s.body,4000),'SEGMENT');
    prev=s.end_ms;
    // Strip control characters & empty lines; plain captions only.
    const body=s.body.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/\r\n?/g,'\n').split('\n').filter(line=>line.trim()).join('\n');
    need(body.trim()&&!body.includes('-->'),'CAPTION_TEXT');
    return {...s,body};
  });
  const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const cues=(sep)=>clean.map(s=>[String(s.sequence+1),clock(s.start_ms,sep)+' --> '+clock(s.end_ms,sep),escape(s.body)].join('\n')).join('\n\n');
  return {srt:cues(',')+(clean.length?'\n':''),vtt:'WEBVTT\n\n'+cues('.')+(clean.length?'\n':''),segments:clean};
}
function validateSpeech(draft,durationLimit){
  need(Number.isSafeInteger(durationLimit)&&durationLimit>0&&durationLimit<=120,'SCRIPT_LIMIT');
  need(draft&&typeof draft==='object'&&!Array.isArray(draft),'SCRIPT_RESPONSE');
  // The eight fields are editorial guidance, not mandatory spoken sections.
  // Empty strings keep compatibility with the existing NOT NULL script columns.
  need(SPEECH_FIELDS.every(k=>draft[k]===undefined||draft[k]===null||(typeof draft[k]==='string'&&draft[k].length<=2500)),'SCRIPT_PARTS');
  need(Number.isSafeInteger(draft.estimated_seconds)&&draft.estimated_seconds>0&&draft.estimated_seconds<=durationLimit,'SCRIPT_DURATION');
  const parts=Object.fromEntries(SPEECH_FIELDS.map(k=>[k,typeof draft[k]==='string'?draft[k].trim():'']));
  need(draft.full_script===undefined||draft.full_script===null||(typeof draft.full_script==='string'&&draft.full_script.length<=8000),'SCRIPT_TEXT');
  const full=typeof draft.full_script==='string'&&draft.full_script.trim()?draft.full_script.trim():SPEECH_FIELDS.map(k=>parts[k]).filter(Boolean).join('\n\n');
  need(str(full,8000),'SCRIPT_TEXT');
  return {...parts,full_script:full,estimated_seconds:draft.estimated_seconds,status:'draft'};
}
module.exports={PLANS,SPEECH_FIELDS,voiceOriginalLimit,publishCopyOptions,planPublish,normalizeSTT,applyTranslation,captionFiles,validateSpeech};
