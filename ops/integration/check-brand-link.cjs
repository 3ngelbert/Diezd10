'use strict';
// Explicit synthetic private media diagnostic. No database, customer assets, provider spend or publication.
const fs=require('node:fs/promises');
const path=require('node:path');
const {createPrivateMedia}=require('../../server/publish/b3-media.cjs');
const {digest}=require('../../server/publish/b3-stages.cjs');
async function runBrandLink(env=process.env,{mediaFetch}={}){
 if(env.D10_BRAND_LINK_TEST!=='1')throw new Error('BRAND_LINK_OPT_IN_REQUIRED');
 const token=env.D10_FFMPEG_SERVER_TOKEN;
 if(!token||token.length<32)throw new Error('BRAND_LINK_CONFIG');
 const video=Buffer.from((await fs.readFile(path.join(__dirname,'voice-link-fixture.b64'),'utf8')).trim(),'base64');
 const logo=Buffer.from((await fs.readFile(path.join(__dirname,'brand-logo-fixture.b64'),'utf8')).trim(),'base64');
 const media=createPrivateMedia({token,fetchImpl:mediaFetch});
 const probe=await media.inspectLogo(logo);
 const input={video,videoSha:digest(video),maxMs:8000,logo};
 const approved={status:'approved',title:'Diezd10 prueba',cta:'Descubre más',endScreen:true,logoSha256:digest(logo)};
 const branded=await media.brandVideo({...input,approvedBrand:approved});
 const cover=await media.brandCover({...input,approvedBrand:{...approved,cta:'',endScreen:false}});
 return {status:'ok',videoBytes:branded.data.length,coverBytes:cover.data.length,logo:true,logoValidated:probe.sha256===digest(logo),endScreen:true,private:true};
}
if(require.main===module)runBrandLink().then(x=>console.log(JSON.stringify(x))).catch(err=>{
 const safe=typeof err?.message==='string'&&/^[A-Z_]{3,80}$/.test(err.message)?err.message:'BRAND_LINK_FAILED';
 console.error(safe);process.exitCode=1;
});
module.exports={runBrandLink};
