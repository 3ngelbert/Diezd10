'use strict';
const MAX_COVER=4*1024*1024;
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const SHA=/^[a-f0-9]{64}$/;
const need=(ok,code)=>{if(!ok)throw new Error(code)};
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function copyText(value,max,width,maxLines,required){
 need(typeof value==='string'&&value.length<=max&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\r\n\t]/u.test(value),'BRAND_TEXT');
 // Rendered by the installed Latin font, not by a shell or a template interpreter.
 const text=value.normalize('NFC').trim().replace(/\s+/gu,' ');
 need((!required||text.length>0)&&/^[\p{Script=Latin}\p{M}0-9 .,;:¡!¿?…%&@#()+/='“”‘’"$€_\-]*$/u.test(text),'BRAND_TEXT');
 let lines=1,used=0;
 for(const word of text.split(' ')){
   const n=Array.from(word).length;
   if(n>width){
     if(used){lines++;used=0;}
     lines+=Math.floor((n-1)/width);used=((n-1)%width)+1;
   }else if(used&&used+1+n>width){lines++;used=n;}
   else used+=n+(used?1:0);
 }
 need(lines<=maxLines,'BRAND_TEXT_LAYOUT');return text;
}
function parseBrandCards(variants,raw,confirmed){
 need(Array.isArray(variants)&&variants.length>=1&&variants.length<=2,'BRAND_VARIANTS');
 const languages=variants.map(v=>v?.language);
 need(languages.every(x=>['es','en'].includes(x))&&new Set(languages).size===languages.length&&variants.every(v=>typeof v.cover==='boolean'&&typeof v.endScreen==='boolean'&&typeof v.logo==='boolean'),'BRAND_VARIANTS');
 const required=variants.filter(v=>v.cover||v.endScreen);
 if(!required.length){
  need(raw===undefined&&confirmed===undefined,'BRAND_UNUSED_COPY');return undefined;
 }
 need(confirmed===true&&record(raw)&&Object.keys(raw).length===required.length,'BRAND_CONFIRMATION_REQUIRED');
 const output={};
 for(const v of required){
  const row=raw[v.language];
  need(Object.hasOwn(raw,v.language)&&record(row)&&Object.keys(row).length===2&&Object.hasOwn(row,'title')&&Object.hasOwn(row,'cta'),'BRAND_FIELDS');
  const title=copyText(row.title,56,14,4,true),cta=copyText(row.cta,90,21,5,v.endScreen);
  need(v.endScreen||cta==='','BRAND_UNUSED_CTA');output[v.language]={title,cta};
 }
 return output;
}
function coverKey(org,content,asset){
 need([org,content,asset].every(x=>typeof x==='string'&&UUID.test(x)),'COVER_KEY');
 return 'd10-media-processed/processed/'+org+'/'+content+'/'+asset+'.jpg';
}
function jpegDimensions(data){
 need(Buffer.isBuffer(data)&&data.length>12&&data.length<=MAX_COVER&&data[0]===255&&data[1]===216&&data[data.length-2]===255&&data[data.length-1]===217,'COVER_FORMAT');
 let p=2,dim;
 while(p+4<=data.length){
  need(data[p]===255,'COVER_FORMAT');
  while(data[p]===255)p++;
  const marker=data[p++];
  if(marker===0xda){need(dim,'COVER_FORMAT');return dim;}
  need(marker!==0xd9&&marker!==0xd8&&p+2<=data.length,'COVER_FORMAT');
  const n=data.readUInt16BE(p);
  need(n>=2&&p+n<=data.length,'COVER_FORMAT');
  if([0xc0,0xc1,0xc2].includes(marker)){
   need(!dim&&n>=8&&data[p+2]===8,'COVER_FORMAT');
   dim={width:data.readUInt16BE(p+5),height:data.readUInt16BE(p+3)};
   need(dim.width===720&&dim.height===1280,'COVER_DIMENSIONS');
  }
  p+=n;
 }
 throw new Error('COVER_FORMAT');
}
async function renderCommercialAssets({media,video,videoSha,maxMs,rendered,logo,logoSha256,variant,copy}){
 need(variant.logo===!!logo&&(!logo||SHA.test(logoSha256)),'BRAND_REFERENCE');
 need((variant.cover||variant.endScreen)===!!copy,'BRAND_FIELDS');
 need(!variant.endScreen||maxMs>=3000,'BRAND_DURATION');
 const approval={status:'approved',logoSha256:logo?logoSha256:undefined};
 let cover;
 // Separate cover from the original frame: do not double-overlay the logo or burn CTA into it.
 if(variant.cover){
  cover=await media.brandCover({video,videoSha,maxMs,logo,approvedBrand:{...approval,title:copy.title,cta:'',endScreen:false}});
  cover={...cover,...jpegDimensions(cover.data)};
 }
 if(variant.logo||variant.endScreen){
  const output=await media.brandVideo({video:rendered.data,videoSha:rendered.sha256,maxMs,logo,approvedBrand:{...approval,title:variant.endScreen?copy.title:'',cta:variant.endScreen?copy.cta:'',endScreen:variant.endScreen}});
  rendered={...rendered,...output};
 }
 return {rendered,cover};
}
module.exports={MAX_COVER,parseBrandCards,coverKey,jpegDimensions,renderCommercialAssets};
