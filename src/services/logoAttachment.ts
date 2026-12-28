// The original PNG stays in memory; never persist a blob/data URL in the legacy local project.
export const LOGO_MAX_BYTES=2*1024*1024;
export const LOGO_MAX_DIMENSION=2048;
export type LogoAttachment={file:File;sha256:string;width:number;height:number};
export type LogoDimensions={width:number;height:number};
const pngSignature=[137,80,78,71,13,10,26,10];
export function inspectLogoPngBytes(bytes:Uint8Array):LogoDimensions {
  if(bytes.length<45||bytes.length>LOGO_MAX_BYTES||!pngSignature.every((b,i)=>bytes[i]===b))throw new Error('Selecciona un archivo PNG válido de hasta 2 MB.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let pos=8,width=0,height=0,hasData=false;
  while(pos+12<=bytes.length){
    const size=view.getUint32(pos),kind=String.fromCharCode(...bytes.subarray(pos+4,pos+8));
    if(size>LOGO_MAX_BYTES||pos+12+size>bytes.length)throw new Error('El archivo PNG está dañado.');
    if(pos===8){
      if(kind!=='IHDR'||size!==13)throw new Error('El archivo PNG está dañado.');
      width=view.getUint32(pos+8);height=view.getUint32(pos+12);
      if(width<8||height<8||width>LOGO_MAX_DIMENSION||height>LOGO_MAX_DIMENSION)throw new Error('El logo debe medir entre 8 y 2048 píxeles por lado.');
    }else if(kind==='IHDR')throw new Error('El archivo PNG está dañado.');
    if(['acTL','fcTL','fdAT'].includes(kind))throw new Error('Utiliza un PNG estático, no animado.');
    if(kind==='IDAT')hasData=true;
    pos+=size+12;
    if(kind==='IEND'){
      if(size!==0||pos!==bytes.length||!hasData)throw new Error('El archivo PNG está dañado.');
      return {width,height};
    }
  }
  throw new Error('El archivo PNG está dañado.');
}
export function hasVisibleTransparency(rgba:Uint8ClampedArray|Uint8Array):boolean{
  let clear=false,visible=false;
  for(let i=3;i<rgba.length;i+=4){if(rgba[i]===0)clear=true;if(rgba[i]>0)visible=true;if(clear&&visible)return true}
  return false;
}
export async function validateLogoAttachment(file:File):Promise<LogoAttachment>{
  if(!file.name.toLowerCase().endsWith('.png')||(file.type&&file.type!=='image/png')||file.size>LOGO_MAX_BYTES||file.size<45)throw new Error('Selecciona un PNG sin fondo de hasta 2 MB.');
  const buffer=await file.arrayBuffer(),dimensions=inspectLogoPngBytes(new Uint8Array(buffer));
  let bitmap:ImageBitmap|undefined;
  try{
    bitmap=await createImageBitmap(file);
    if(bitmap.width!==dimensions.width||bitmap.height!==dimensions.height)throw new Error('El tamaño del PNG no coincide.');
    const canvas=document.createElement('canvas');canvas.width=dimensions.width;canvas.height=dimensions.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw new Error('No se pudo comprobar la transparencia.');
    try{
      ctx.drawImage(bitmap,0,0);
      if(!hasVisibleTransparency(ctx.getImageData(0,0,canvas.width,canvas.height).data))throw new Error('El logo necesita fondo transparente y contenido visible.');
    }finally{canvas.width=0;canvas.height=0}
  }finally{bitmap?.close()}
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');
  return {file,sha256,...dimensions};
}
