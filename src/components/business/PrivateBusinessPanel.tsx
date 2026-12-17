import React,{useEffect,useState,useRef} from 'react';
import {getBusinessSnapshot,uploadOriginalPrivate,getPrivateJob,submitSpeechJob,submitPublishJob,createTestCheckout,type BusinessSnapshot,type IntegrationCapabilities} from '../../services/privateIntegrationService';

export function PrivateBusinessPanel({capabilities,onBack}:{capabilities:IntegrationCapabilities;onBack?:()=>void}){
  const [snapshot,setSnapshot]=useState<BusinessSnapshot|null>(null);
  const [org,setOrg]=useState(''),[content,setContent]=useState(''),[asset,setAsset]=useState('');
  const [objective,setObjective]=useState(''),[audience,setAudience]=useState(''),[tone,setTone]=useState('informativo');
  const [plan,setPlan]=useState(''),[message,setMessage]=useState(''),[pending,setPending]=useState(false);
  const [job,setJob]=useState<{id:string;status:string;result?:unknown}|null>(null);
  const [checkoutUrl,setCheckoutUrl]=useState('');
  const ids=useRef(new Map<string,string>());
  const requestId=(key:string)=>{if(!ids.current.has(key))ids.current.set(key,crypto.randomUUID());return ids.current.get(key)!};
  const [file,setFile]=useState<File|null>(null);
  const reload=async()=>{const r=await getBusinessSnapshot();if(r.ok&&r.data)setSnapshot(r.data);else setMessage(r.error?.message||'No se pudo cargar Business.')};
  useEffect(()=>{void reload()},[]);
  const contents=snapshot?.content.filter(c=>c.organization_id===org&&c.status==='draft'&&c.rights_status==='authorized')||[];
  const media=snapshot?.media.filter(a=>a.organization_id===org&&a.content_id===content&&a.asset_role==='original'&&a.hosting_provider==='r2')||[];
  const owner=snapshot?.organizations.find(x=>x.id===org);
  const canEdit=!!owner&&['owner','admin','editor'].includes(owner.role);
  async function submit(action:'speech'|'publish'|'checkout'){
    setPending(true);setMessage('');setCheckoutUrl('');
    try{
      if(action==='checkout'){
        const r=await createTestCheckout({organizationId:org,planCode:plan,requestId:requestId(JSON.stringify([action,org,plan]))});
        if(r.ok&&r.data)setCheckoutUrl(r.data.url);else setMessage(r.error?.message||'Checkout no disponible.');
      }else{
        const r=action==='speech'?await submitSpeechJob({organizationId:org,contentId:content,requestId:requestId(JSON.stringify([action,org,content,objective,audience,tone])),language:'es',objective,audience,tone,durationLimit:60}):
          await submitPublishJob({organizationId:org,contentId:content,originalAssetId:asset,requestId:requestId(JSON.stringify([action,org,content,asset])),variants:[{language:'es',subtitles:true,voiceover:false,burnIn:true,logo:false,cover:false,endScreen:false,audioMode:'original'}],commercial:{description:false,hashtags:false,cta:false},voiceSource:null});
        if(r.ok&&r.data)setJob({id:r.data.jobId,status:r.data.status});else setMessage(r.error?.message||'Trabajo no aceptado.');
      }
    }finally{setPending(false)}
  }
  async function status(){
    if(!job)return;const r=await getPrivateJob(job.id);
    if(r.ok&&r.data){setJob({id:r.data.jobId,status:r.data.status,result:r.data.result});await reload()}else setMessage(r.error?.message||'Estado no disponible.');
  }
  const input='border rounded-lg px-3 py-2 w-full bg-white text-slate-900';
  const button='rounded-lg bg-slate-900 text-white px-4 py-2 disabled:opacity-40';
  return <main className="max-w-4xl mx-auto p-5 space-y-5 bg-white text-slate-900">
    <header className="flex justify-between items-center"><h1 className="text-xl font-bold">D10 Business · integración privada</h1>{onBack&&<button className={button} onClick={onBack}>Volver</button>}</header>
    <p className="text-sm text-slate-600">Datos de Rag 10. Los trabajos quedan en revisión; no se publica contenido ni se activan suscripciones.</p>
    <label className="block">Organización<select className={input} value={org} onChange={e=>{setOrg(e.target.value);setContent('');setAsset('');setJob(null);setCheckoutUrl('')}}><option value="">Selecciona</option>{snapshot?.organizations.filter(o=>o.status==='active').map(o=><option key={o.id} value={o.id}>{o.name} ({o.role})</option>)}</select></label>
    {org&&<>
      <p>Plan: {snapshot?.subscriptions.find(s=>s.organization_id===org)?.plan_code||'Sin suscripción disponible'}</p>
      <p>Uso registrado: {snapshot?.usage.filter(u=>u.organization_id===org&&u.status==='consumed').map(u=>u.resource_code+' '+u.amount).join(' · ')||'Sin consumos visibles'}</p>
      <label className="block">Borrador autorizado<select className={input} value={content} onChange={e=>{setContent(e.target.value);setAsset('')}}><option value="">Selecciona</option>{contents.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      {capabilities.pub02Upload&&canEdit&&content&&<section className="border rounded-xl p-4 space-y-2"><h2 className="font-semibold">PUB-02 · original privado</h2><input type="file" accept=".mp4,.mov" onChange={e=>setFile(e.target.files?.[0]||null)}/><button className={button} disabled={pending||!file} onClick={async()=>{if(!file)return;setPending(true);const uploadId=requestId(JSON.stringify([org,content,file.name,file.size,file.lastModified]));setMessage('Carga '+uploadId+' en proceso.');try{const r=await uploadOriginalPrivate(org,content,file,uploadId);setMessage('PUB-02 '+r.jobId+' · '+r.status);await reload()}catch(e){setMessage('Carga '+uploadId+': '+(e instanceof Error?e.message:'No confirmada'))}finally{setPending(false)}}}>Subir y comprimir original</button></section>}
      {capabilities.speechQueue&&canEdit&&content&&<section className="border rounded-xl p-4 space-y-2"><h2 className="font-semibold">D10 Speech</h2><input className={input} placeholder="Objetivo" value={objective} onChange={e=>setObjective(e.target.value)}/><input className={input} placeholder="Audiencia" value={audience} onChange={e=>setAudience(e.target.value)}/><input className={input} placeholder="Tono" value={tone} onChange={e=>setTone(e.target.value)}/><button className={button} disabled={pending||!objective.trim()||!audience.trim()||!tone.trim()} onClick={()=>void submit('speech')}>Solicitar guion de 60 segundos</button></section>}
      {capabilities.publishQueue&&canEdit&&content&&<section className="border rounded-xl p-4 space-y-2"><h2 className="font-semibold">D10 Publish</h2><label>Original de R2<select className={input} value={asset} onChange={e=>setAsset(e.target.value)}><option value="">Selecciona</option>{media.map(m=><option key={m.id} value={m.id}>{m.id} · {m.processing_status}</option>)}</select></label><button className={button} disabled={pending||!asset} onClick={()=>void submit('publish')}>Generar subtítulos y video privado</button></section>}
      {capabilities.stripeTest&&owner&&['owner','billing'].includes(owner.role)&&<section className="border rounded-xl p-4 space-y-2"><h2 className="font-semibold">Stripe · modo de prueba</h2><select className={input} value={plan} onChange={e=>{setPlan(e.target.value);setCheckoutUrl('')}}><option value="">Plan disponible</option>{snapshot?.plans.filter(p=>p.available&&p.amount_minor>0).map(p=><option key={p.code} value={p.code}>{p.name}</option>)}</select><button className={button} disabled={pending||!plan} onClick={()=>void submit('checkout')}>Preparar checkout de prueba</button>{checkoutUrl&&<a className="block underline" href={checkoutUrl} rel="noreferrer" target="_blank">Abrir Stripe de prueba</a>}</section>}
      <section><h2 className="font-semibold">Guiones guardados</h2>{snapshot?.scripts.filter(s=>s.organization_id===org).map(s=><p key={s.id}>{s.title} · {s.status}</p>)}</section>
    </>}
    {job&&<section role="status" className="border rounded-xl p-4"><p>Trabajo {job.id} · {job.status}</p><button className={button} onClick={()=>void status()}>Consultar estado</button>{job.result!=null&&<pre className="whitespace-pre-wrap break-words text-sm">{JSON.stringify(job.result,null,2)}</pre>}</section>}
    {message&&<p role="status" className="text-sm text-red-700">{message}</p>}
  </main>
}
