import React,{useEffect,useRef,useState} from 'react';
import {validateLogoAttachment,type LogoAttachment} from '../../services/logoAttachment';

// A shared controlled component for D10 Publish and Studio. A selection is a local preview,
// not a server upload or approved brand asset. Parent scopes it to one draft/organization.
export function useLogoPreview(attachment:LogoAttachment|null){
  const [state,setState]=useState<{file:File;url:string}|null>(null);
  useEffect(()=>{
    if(!attachment){setState(null);return}
    const url=URL.createObjectURL(attachment.file);
    setState({file:attachment.file,url});
    return ()=>URL.revokeObjectURL(url);
  },[attachment]);
  return attachment&&state?.file===attachment.file?state.url:null;
}
export function LogoAttachmentPicker({value,onChange,disabled=false}:{value:LogoAttachment|null;onChange:(logo:LogoAttachment|null)=>void;disabled?:boolean}){
  const input=useRef<HTMLInputElement>(null),generation=useRef(0);
  const [error,setError]=useState(''),[checking,setChecking]=useState(false);
  const preview=useLogoPreview(value);
  useEffect(()=>()=>{generation.current++},[]);
  async function choose(file:File|null){
    if(!file||disabled)return;
    const id=++generation.current;setChecking(true);setError('');
    try{
      const logo=await validateLogoAttachment(file);
      if(id===generation.current)onChange(logo);
    }catch(e){if(id===generation.current)setError(e instanceof Error?e.message:'No se pudo comprobar el PNG.')}
    finally{if(id===generation.current)setChecking(false)}
  }
  function remove(){generation.current++;setChecking(false);setError('');onChange(null);if(input.current)input.current.value=''}
  return <section className="rounded-xl border border-[#E4E4E7] p-3 space-y-2" aria-label="Logotipo del video">
    <h3 className="font-semibold text-[13px]">Logotipo del negocio</h3>
    <p className="text-xs text-[#5E5E66]">PNG sin fondo · hasta 2 MB · máximo 2048 × 2048 px.</p>
    <input ref={input} type="file" accept=".png,image/png" className="hidden" tabIndex={-1} onChange={e=>{const f=e.target.files?.[0]||null;e.target.value='';void choose(f)}} disabled={disabled} />
    {preview&&value&&<div className="flex gap-3 items-center">
      <div className="w-20 h-20 rounded-lg border border-[#D4D4D8] flex items-center justify-center overflow-hidden shrink-0" style={{backgroundImage:'conic-gradient(#e4e4e7 25%,#fff 0 50%,#e4e4e7 0 75%,#fff 0)',backgroundSize:'16px 16px'}}><img src={preview} alt="Vista previa del logo transparente" className="max-w-full max-h-full object-contain"/></div>
      <div className="min-w-0"><p className="text-sm font-medium break-all">{value.file.name}</p><p className="text-xs text-[#5E5E66]">{value.width} × {value.height} px · {Math.ceil(value.file.size/1024)} KB</p></div>
    </div>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className="rounded-lg bg-[#121214] text-white px-3 py-2 text-sm font-semibold disabled:opacity-50" disabled={disabled||checking} onClick={()=>input.current?.click()}>{checking?'Comprobando PNG…':value?'Reemplazar logo':'Adjuntar logo sin fondo'}</button>
      {value&&<button type="button" className="rounded-lg border border-[#E4E4E7] px-3 py-2 text-sm" disabled={disabled} onClick={remove}>Quitar logo</button>}
    </div>
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
    {value&&<p role="status" className="text-xs text-[#5E5E66]">Logo válido. Vista previa local; aún no subido al servidor.</p>}
  </section>
}
