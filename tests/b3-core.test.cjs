const test=require('node:test'),a=require('node:assert/strict');
const {planPublish,normalizeSTT,applyTranslation,captionFiles,validateSpeech,SPEECH_FIELDS}=require('../server/publish/publish-core.cjs');
const v=(over={})=>({language:'es',subtitles:false,voiceover:false,logo:false,cover:false,endScreen:false,burnIn:false,audioMode:'original',...over});
const p=(over={})=>({plan:'free',durationSeconds:60,hasAudio:true,variants:[v()],commercial:{description:false,hashtags:false,cta:false},voiceSource:null,...over});
test('solo compresión no usa IA',()=>a.equal(planPublish(p()).requiresSTT,false));
test('límite real no redondeado',()=>a.throws(()=>planPublish(p({durationSeconds:60.001})),/DURATION/));
test('Free no admite voz ni inglés',()=>{a.throws(()=>planPublish(p({variants:[v({language:'en'})]})),/FEATURE/);a.throws(()=>planPublish(p({variants:[v({voiceover:true,audioMode:'replace'})],voiceSource:'custom'})),/FEATURE/);});
test('dos idiomas voz cuenta un original',()=>{const x=planPublish(p({plan:'essential',variants:[v({voiceover:true,audioMode:'replace'}),v({language:'en',voiceover:true,audioMode:'duck'})],voiceSource:'custom'}));a.equal(x.voiceOriginalUnits,1);a.equal(x.requiresSTT,false);});
test('sin pista no inventa discurso',()=>{a.equal(normalizeSTT(null,{durationMs:1000,hasAudio:false}).status,'no_audio');a.throws(()=>planPublish(p({plan:'business',hasAudio:false,voiceSource:'transcript',variants:[v({voiceover:true,audioMode:'replace'})]})),/NO_AUDIO/);});
test('transcripción preserva marcas y traducción IDs',()=>{const x=normalizeSTT({text:'hola',language:'spanish',segments:[{start:0,end:0.8,text:'hola'}]},{durationMs:1000,hasAudio:true});const t=applyTranslation(x.segments,[{sequence:0,body:'hello'}]);a.equal(t[0].end_ms,800);a.match(captionFiles(t).vtt,/00:00:00.800/);a.match(captionFiles(t).srt,/00:00:00,800/);});
test('rechaza tiempo fuera del audio',()=>a.throws(()=>normalizeSTT({text:'x',language:'es',segments:[{start:0,end:2,text:'x'}]},{durationMs:1000,hasAudio:true}),/TIMING/));
test('guion orden determinista y borrador',()=>{let x=Object.fromEntries(SPEECH_FIELDS.map(k=>[k,k]));x.estimated_seconds=30;const s=validateSpeech(x,60);a.equal(s.status,'draft');a.equal(s.full_script.split('\n\n').length,8);});

test('Speech admite narración continua y piezas opcionales sin relleno',()=>{
 const v=validateSpeech({full_script:'Te cuento una idea. Prueba con un ejemplo sencillo.',hook:'Te cuento una idea.',estimated_seconds:10},20);
 a.equal(v.full_script,'Te cuento una idea. Prueba con un ejemplo sencillo.');
 a.equal(v.first_open_loop,'');a.equal(v.call_to_action,'');
 a.equal(validateSpeech({first_body:'Un consejo útil.',estimated_seconds:5},20).full_script,'Un consejo útil.');
 a.throws(()=>validateSpeech({estimated_seconds:5},20),/SCRIPT_TEXT/);
 a.throws(()=>validateSpeech({full_script:'Prueba',estimated_seconds:61},60),/SCRIPT_DURATION/);
 a.throws(()=>validateSpeech({full_script:'Prueba',hook:42,estimated_seconds:5},20),/SCRIPT_PARTS/);
});
