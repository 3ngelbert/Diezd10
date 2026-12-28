'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {spawn,spawnSync}=require('node:child_process'),{once}=require('node:events');
const {runBrandLink}=require('../ops/integration/check-brand-link.cjs');
const {createPrivateMedia}=require('../server/publish/b3-media.cjs');
const {digest}=require('../server/publish/b3-stages.cjs');
const available=spawnSync('ffmpeg',['-version']).status===0&&spawnSync('python',['--version']).status===0;
test('sin opt-in ni revisión la marca no hace ninguna llamada',async()=>{
 await a.rejects(runBrandLink({}, {mediaFetch:()=>a.fail()}),/BRAND_LINK_OPT_IN_REQUIRED/);
 const media=createPrivateMedia({token:'x'.repeat(32),fetchImpl:()=>a.fail()});const video=Buffer.from('fixture');
 await a.rejects(media.brandVideo({video,videoSha:digest(video),maxMs:1000,approvedBrand:{status:'draft'}}),/BRAND_REVIEW_REQUIRED/);
 await a.rejects(media.brandVideo({video,videoSha:digest(video),maxMs:1000,approvedBrand:{status:'approved',title:'',cta:'',endScreen:false,logoSha256:'invalid'},logo:Buffer.from('svg')}),/BRAND_LOGO_INTEGRITY/);
});
test('adaptador de marca HTTP → FFmpeg real → MP4 y JPEG privados',{skip:!available,timeout:90000},async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'d10-brand-test-')),token='fixture-not-a-real-credential-00000000';
 const child=spawn('python',['-u','-c','import server; s=server.HTTPServer(("127.0.0.1",0),server.Handler); print(s.server_port,flush=True); s.serve_forever()'],{
  cwd:path.resolve(__dirname,'../ops/b3/ffmpeg'),env:{...process.env,D10_MEDIA_TOKEN:token,D10_WORK_DIR:tmp,D10_B3_PRIVATE_MEDIA:'1'},stdio:['ignore','pipe','ignore']});
 try{
  const port=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('FFmpeg fixture startup timeout')),5000);child.stdout.once('data',data=>{clearTimeout(timer);resolve(Number(String(data).trim()))});child.once('error',err=>{clearTimeout(timer);reject(err)});child.once('exit',code=>{clearTimeout(timer);reject(Error('FFmpeg fixture exit '+code))})});
  a.ok(Number.isInteger(port)&&port>0);
  const routes=[];
  const result=await runBrandLink({D10_BRAND_LINK_TEST:'1',D10_FFMPEG_SERVER_TOKEN:token},{mediaFetch:async(url,opts)=>{const route=new URL(url).pathname;routes.push(route);return fetch('http://127.0.0.1:'+port+route,opts)}});
  a.equal(result.status,'ok');a.deepEqual(routes,['/probe-logo','/brand','/brand-cover']);a.equal(result.private,true);a.equal(result.logoValidated,true);a.ok(result.videoBytes>1000&&result.coverBytes>1000);
 }finally{if(child.exitCode===null){child.kill();await once(child,'exit').catch(()=>{})}await fs.rm(tmp,{recursive:true,force:true})}
});
