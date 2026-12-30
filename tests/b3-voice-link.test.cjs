'use strict';
const test=require('node:test');
const a=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawn,spawnSync,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {runVoiceLink}=require('../ops/integration/check-voice-link.cjs');
const available=spawnSync('ffmpeg',['-version']).status===0&&spawnSync('python',['--version']).status===0;
test('diagnóstico requiere opt-in, sin llamadas de red',async()=>{
 await a.rejects(runVoiceLink({}, {providerFetch:()=>a.fail(),mediaFetch:()=>a.fail()}),/VOICE_LINK_OPT_IN_REQUIRED/);
});
test('TTS simulado → HTTP privado FFmpeg real → video con voz', {skip:!available,timeout:90000},async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'d10-voice-link-test-'));
 const token='fixture-not-a-real-credential-00000000';
 const ffdir=path.resolve(__dirname,'../ops/b3/ffmpeg');
 const child=spawn('python',['-u','-c','import server; s=server.HTTPServer(("127.0.0.1",0),server.Handler); print(s.server_port,flush=True); s.serve_forever()'],{cwd:ffdir,env:{...process.env,D10_MEDIA_TOKEN:token,D10_WORK_DIR:tmp,D10_B3_PRIVATE_MEDIA:'1'},stdio:['ignore','pipe','ignore']});
 try{
  const port=await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('FFmpeg fixture start timeout')),5000);child.stdout.once('data',data=>{clearTimeout(timeout);resolve(Number(String(data).trim()))});child.once('error',err=>{clearTimeout(timeout);reject(err)});child.once('exit',code=>{clearTimeout(timeout);reject(Error('FFmpeg fixture exit '+code))})});
  a.ok(Number.isInteger(port)&&port>0);
  const mp3path=path.join(tmp,'fixture.mp3');
  execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','sine=frequency=440:sample_rate=24000','-t','1','-c:a','libmp3lame',mp3path]);
  const mp3=await fs.readFile(mp3path);let requests=0;const routes=[];
  const result=await runVoiceLink({D10_VOICE_LINK_TEST:'1',D10_OPENROUTER_KEY:'fixture',D10_FFMPEG_SERVER_TOKEN:token},{
   providerFetch:async(url,opts)=>{requests++;a.equal(url,'https://openrouter.ai/api/v1/audio/speech');a.equal(JSON.parse(opts.body).response_format,'mp3');return new Response(mp3,{headers:{'Content-Type':'audio/mpeg'}})},
   mediaFetch:async(url,opts)=>{const route=new URL(url).pathname;routes.push(route);return fetch('http://127.0.0.1:'+port+route,opts);}
  });
  a.equal(result.status,'ok');a.equal(requests,1);a.deepEqual(routes,['/thumbnail','/normalize-audio','/probe-audio','/normalize-audio','/probe-audio','/render']);a.equal(result.aiGeneratedVoice,true);a.ok(result.voiceSeconds>.9&&result.voiceSeconds<1.2);a.ok(result.videoBytes>1000);
 }finally{if(child.exitCode===null){child.kill();await once(child,'exit').catch(()=>{})}await fs.rm(tmp,{recursive:true,force:true})}
});
