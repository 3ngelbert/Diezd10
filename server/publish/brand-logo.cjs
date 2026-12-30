'use strict';
const {createHash}=require('node:crypto');
const LOGO_MAX=2*1024*1024;
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const SHA=/^[a-f0-9]{64}$/;
const digest=data=>createHash('sha256').update(data).digest('hex');
const need=(ok,code)=>{if(!ok)throw new Error(code)};
function logoKey(org,content,asset,sha){
 need([org,content,asset].every(x=>typeof x==='string'&&UUID.test(x))&&typeof sha==='string'&&SHA.test(sha),'LOGO_KEY');
 return 'd10-media-originals/branding/'+org+'/'+content+'/'+asset+'-'+sha+'.png';
}
function inspectPng(data){
 need(Buffer.isBuffer(data)&&data.length>=45&&data.length<=LOGO_MAX&&data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'LOGO_PNG');
 let p=8,width=0,height=0,idat=false;
 while(p+12<=data.length){
  const n=data.readUInt32BE(p),k=data.toString('ascii',p+4,p+8);
  need(n<=LOGO_MAX&&p+12+n<=data.length,'LOGO_PNG');
  if(p===8){need(k==='IHDR'&&n===13,'LOGO_PNG');width=data.readUInt32BE(p+8);height=data.readUInt32BE(p+12);need(width>=8&&height>=8&&width<=2048&&height<=2048,'LOGO_DIMENSIONS');}
  else need(k!=='IHDR','LOGO_PNG');
  need(!['acTL','fcTL','fdAT'].includes(k),'LOGO_ANIMATED');
  if(k==='IDAT')idat=true;
  p+=12+n;
  if(k==='IEND'){need(n===0&&p===data.length&&idat,'LOGO_PNG');return {width,height,sha256:digest(data),bytes:data.length};}
 }
 throw new Error('LOGO_PNG');
}
async function boundedResponse(r,max){
 need(r.ok&&r.body,'LOGO_R2');
 const reader=r.body.getReader(),chunks=[];let n=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;need(n<=max,'LOGO_SIZE');chunks.push(Buffer.from(value));}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 need(n>0,'LOGO_SIZE');return Buffer.concat(chunks,n);
}
async function readVerifiedLogo(storage,ref){
 const key=logoKey(ref.org,ref.content,ref.asset,ref.sha256);
 need(ref.key===key&&Number.isSafeInteger(ref.bytes)&&ref.bytes>0&&ref.bytes<=LOGO_MAX,'LOGO_REFERENCE');
 const data=await storage.get(key,LOGO_MAX);
 const meta=inspectPng(data);
 need(meta.sha256===ref.sha256&&meta.bytes===ref.bytes,'LOGO_INTEGRITY');
 return data;
}
async function putVerifiedLogo(storage,ref,data){
 const meta=inspectPng(data);
 need(meta.sha256===ref.sha256&&meta.bytes===ref.bytes&&ref.key===logoKey(ref.org,ref.content,ref.asset,ref.sha256),'LOGO_INTEGRITY');
 await storage.put(ref.key,data); // conditional put; 412 requires read-back verification
 await readVerifiedLogo(storage,ref);
 return meta;
}
module.exports={LOGO_MAX,logoKey,inspectPng,boundedResponse,readVerifiedLogo,putVerifiedLogo};
