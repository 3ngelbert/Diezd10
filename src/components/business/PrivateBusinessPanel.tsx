import React,{useEffect,useState,useRef} from 'react';
import {LogoAttachmentPicker} from '../studio/LogoAttachmentPicker';
import type {LogoAttachment} from '../../services/logoAttachment';
import {getBusinessSnapshot,uploadOriginalPrivate,uploadPrivateLogo,getPrivateJob,getPrivateCover,submitSpeechJob,submitPublishJob,createTestCheckout,type BusinessSnapshot,type IntegrationCapabilities} from '../../services/privateIntegrationService';

function PrivateCoverPreview({jobId,assetId,language}:{jobId:string;assetId:string;language:string}){
  const [url,setUrl]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const request=useRef<AbortController|null>(null),objectUrl=useRef('');
  useEffect(()=>()=>{request.current?.abort();if(objectUrl.current)URL.revokeObjectURL(objectUrl.current)},[]);
  async function load(){
    request.current?.abort();const controller=new AbortController();request.current=controller;
    setLoading(true);setError('');
    try{
      const blob=await getPrivateCover(jobId,assetId,controller.signal);
      if(controller.signal.aborted)return;
      if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);
      objectUrl.current=URL.createObjectURL(blob);setUrl(objectUrl.current);
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'No se pudo abrir la portada.')}
    finally{if(!controller.signal.aborted)setLoading(false)}
  }
  return <div className="space-y-2">
    {url?<img className="max-w-[180px] w-full rounded-lg border" src={url} alt={'Portada privada '+language.toUpperCase()}/>:<button className="underline text-sm disabled:opacity-40" disabled={loading} onClick={()=>void load()}>{loading?'Cargando…':'Ver portada ('+language.toUpperCase()+')'}</button>}
    {error&&<p role="status" className="text-sm text-red-700">{error}</p>}
  </div>;
}

export function PrivateBusinessPanel({capabilities,onBack}:{capabilities:IntegrationCapabilities;onBack?:()=>void}){
  const [snapshot,setSnapshot]=useState<BusinessSnapshot|null>(null);
  const [org,setOrg]=useState(''),[content,setContent]=useState(''),[asset,setAsset]=useState('');
  const [idea,setIdea]=useState(''),[objective,setObjective]=useState(''),[audience,setAudience]=useState(''),[tone,setTone]=useState('');
  const [speechDraft,setSpeechDraft]=useState('');
  const [commercial,setCommercial]=useState({description:true,hashtags:true,cta:true});
  const logoScope=org+':'+content;
  const [logoSelection,setLogoSelection]=useState<{scope:string;logo:LogoAttachment}|null>(null);
  const logoAttachment=logoSelection?.scope===logoScope?logoSelection.logo:null;
  const [logoRights,setLogoRights]=useState(false);
  const [cards,setCards]=useState({cover:false,endScreen:false,title:'',cta:''});
  const [cardsConfirmed,setCardsConfirmed]=useState(false);
  const wantsCards=cards.cover||cards.endScreen;
  const cardsReady=!wantsCards||!!capabilities.brandCards&&cardsConfirmed&&!!cards.title.trim()&&(!cards.endScreen||!!cards.cta.trim());
  const changeCards=(next:Partial<typeof cards>)=>{setCards(prev=>({...prev,...next}));setCardsConfirmed(false)};
  useEffect(()=>{setCards({cover:false,endScreen:false,title:'',cta:''});setCardsConfirmed(false)},[org,content,asset]);
  useEffect(()=>{setLogoSelection(null);setLogoRights(false)},[org,content]);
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
    if(action==='publish'&&logoAttachment&&(!capabilities.brandLogo||!logoRights)){setMessage('La marca requiere entrega privada habilitada y confirmar el permiso de uso.');return}
    if(action==='publish'&&!cardsReady){setMessage('Confirma el texto de portada y pantalla final antes de continuar.');return}
    setPending(true);setMessage('');setCheckoutUrl('');setSpeechDraft('');
    try{
      if(action==='checkout'){
        const r=await createTestCheckout({organizationId:org,planCode:plan,requestId:requestId(JSON.stringify([action,org,plan]))});
        if(r.ok&&r.data)setCheckoutUrl(r.data.url);else setMessage(r.error?.message||'Checkout no disponible.');
      }else{
        const logoRef=action==='publish'&&logoAttachment?await uploadPrivateLogo(org,content,requestId(JSON.stringify(['logo',org,content,logoAttachment.sha256])),logoAttachment.file,logoAttachment.sha256):undefined;
        const cardRef=action==='publish'&&wantsCards?{brandCards:{es:{title:cards.title.trim(),cta:cards.endScreen?cards.cta.trim():''}},brandTextConfirmed:true as const}:undefined;
        const r=action==='speech'?await submitSpeechJob({organizationId:org,contentId:content,requestId:requestId(JSON.stringify([action,org,content,idea,objective,audience,tone])),language:'es',idea,objective,audience,tone,durationLimit:60}):
          await submitPublishJob({organizationId:org,contentId:content,originalAssetId:asset,requestId:requestId(JSON.stringify([action,org,content,asset,commercial,logoRef?.logoSha256??null,cards.cover,cards.endScreen,cardRef?.brandCards??null])),variants:[{language:'es',subtitles:true,voiceover:false,burnIn:true,logo:!!logoRef,cover:cards.cover,endScreen:cards.endScreen,audioMode:'original'}],commercial,voiceSource:null,...logoRef,...cardRef});
        if(r.ok&&r.data)setJob({id:r.data.jobId,status:r.data.status});else setMessage(r.error?.message||'Trabajo no aceptado.');
      }
    }catch(e){setMessage(e instanceof Error?e.message:'No se confirmó la solicitud.')}finally{setPending(false)}
  }
  async function status(){
    if(!job)return;const r=await getPrivateJob(job.id);
    if(r.ok&&r.data){setJob({id:r.data.jobId,status:r.data.status,result:r.data.result});const result=r.data.result as {draft?:{text?:unknown}}|null;if(r.data.action==='speech'&&typeof result?.draft?.text==='string')setSpeechDraft(result.draft.text);await reload()}else setMessage(r.error?.message||'Estado no disponible.');
  }
  const publishResult=job?.result as {assets?:{id:string;language:string;kind:string}[];branding?:{endScreenLanguages?:string[]};copyDrafts?:{language:string;draft:{description?:string;hashtags?:string[];cta?:string;status:string}}[]}|null|undefined;
  const input='border rounded-lg px-3 py-2 w-full bg-white text-slate-900';
  const button='rounded-lg bg-slate-900 text-white px-4 py-2 disabled:opacity-40';
  return <main className="max-w-4xl mx-auto p-5 space-y-5 bg-white text-slate-900">
    <header className="flex justify-between items-center"><h1 className="text-xl font-bold">D10 Business · integración privada</h1>{onBack&&<button className={button} onClick={onBack}>Volver</button>}</header>
    <p className="text-sm text-slate-600">Datos de Rag 10. Los trabajos quedan en revisión; no se publica contenido ni se activan suscripciones.</p>
    <label className="block">Organización<select className={input} disabled={pending} value={org} onChange={e=>{setOrg(e.target.value);setContent('');setAsset('');setJob(null);setCheckoutUrl('');setSpeechDraft('')}}><option value="">Selecciona</option>{snapshot?.organizations.filter(o=>o.status==='active').map(o=><option key={o.id} value={o.id}>{o.name} ({o.role})</option>)}</select></label>
    {org&&<>
      <p>Plan: {snapshot?.subscriptions.find(s=>s.organization_id===org)?.plan_code||'Sin suscripción disponible'}</p>
      <p>Uso registrado: {snapshot?.usage.filter(u=>u.organization_id===org&&u.status==='consumed').map(u=>u.resource_code+' '+u.amount).join(' · ')||'Sin consumos visibles'}</p>
      <label className="block">Borrador autorizado<select className={input} disabled={pending} value={content} onChange={e=>{setContent(e.target.value);setAsset('');setJob(null)}}><option value="">Selecciona</option>{contents.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      {capabilities.pub02Upload&&canEdit&&content&&<section className="border rounded-xl p-4 space-y-2"><h2 className="font-semibold">PUB-02 · original privado</h2><input type="file" accept=".mp4,.mov" onChange={e=>setFile(e.target.files?.[0]||null)}/><button className={button} disabled={pending||!file} onClick={async()=>{if(!file)return;setPending(true);const uploadId=requestId(JSON.stringify([org,content,file.name,file.size,file.lastModified]));setMessage('Carga '+uploadId+' en proceso.');try{const r=await uploadOriginalPrivate(org,content,file,uploadId);setMessage('PUB-02 '+r.jobId+' · '+r.status);await reload()}catch(e){setMessage('Carga '+uploadId+': '+(e instanceof Error?e.message:'No confirmada'))}finally{setPending(false)}}}>Subir y comprimir original</button></section>}
      {capabilities.speechQueue&&canEdit&&content&&<section className="border rounded-xl p-4 space-y-2"><h2 className="font-semibold">D10 Speech</h2><label className="block">¿Qué quieres contar en tu video?<textarea className={input} rows={4} maxLength={2000} placeholder="Escribe tu idea, una anécdota o un tema..." value={idea} onChange={e=>setIdea(e.target.value)}/></label><details><summary className="cursor-pointer text-sm">Personalizar la propuesta (opcional)</summary><div className="space-y-2 pt-2"><input className={input} maxLength={300} placeholder="Objetivo" value={objective} onChange={e=>setObjective(e.target.value)}/><input className={input} maxLength={300} placeholder="Audiencia" value={audience} onChange={e=>setAudience(e.target.value)}/><input className={input} maxLength={300} placeholder="Tono" value={tone} onChange={e=>setTone(e.target.value)}/></div></details><button className={button} disabled={pending||!idea.trim()} onClick={()=>void submit('speech')}>Crear propuesta de guion</button></section>}
      {capabilities.publishQueue&&canEdit&&content&&<section className="border rounded-xl p-4 space-y-2"><h2 className="font-semibold">D10 Publish</h2><label>Original de R2<select className={input} disabled={pending} value={asset} onChange={e=>setAsset(e.target.value)}><option value="">Selecciona</option>{media.map(m=><option key={m.id} value={m.id}>{m.id} · {m.processing_status}</option>)}</select></label><fieldset className="space-y-1"><legend className="text-sm font-medium">Texto del video (opcional, incluido)</legend>{([{key:'description',label:'Descripción'},{key:'hashtags',label:'Hashtags'},{key:'cta',label:'Llamada a la acción'}] as const).map(({key,label})=><label key={key} className="flex items-center gap-2"><input type="checkbox" checked={commercial[key]} onChange={e=>setCommercial(prev=>({...prev,[key]:e.target.checked}))}/>{label}</label>)}</fieldset><LogoAttachmentPicker key={logoScope} value={logoAttachment} onChange={logo=>{setLogoSelection(logo?{scope:logoScope,logo}:null);setLogoRights(false)}} disabled={pending}/>{logoAttachment&&(capabilities.brandLogo?<label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={logoRights} disabled={pending} onChange={e=>setLogoRights(e.target.checked)}/>Confirmo que tengo permiso para usar este logo en el video (requiere plan de pago).</label>:<p className="text-xs text-slate-600">La entrega privada del logo aún no está disponible; no se enviará un video sin el logo seleccionado.</p>)}<fieldset className="space-y-2 border rounded-lg p-3" disabled={pending||!capabilities.brandCards}>
        <legend className="text-sm font-medium">Personalización comercial</legend>
        <label className="flex gap-2 items-center"><input type="checkbox" checked={cards.cover} onChange={e=>changeCards({cover:e.target.checked})}/>Portada vertical (JPEG)</label>
        <label className="flex gap-2 items-center"><input type="checkbox" checked={cards.endScreen} onChange={e=>changeCards({endScreen:e.target.checked})}/>Pantalla final</label>
        {cards.endScreen&&<p className="text-xs text-slate-600">Usa los últimos segundos del video (mínimo 3 segundos de duración). Conserva el audio y la duración.</p>}
        {wantsCards&&<div className="space-y-2">
          <label className="block">Título<input className={input} maxLength={56} value={cards.title} onChange={e=>changeCards({title:e.target.value})} placeholder="Nombre o título de la experiencia"/></label>
          {cards.endScreen&&<label className="block">Llamada a la acción<input className={input} maxLength={90} value={cards.cta} onChange={e=>changeCards({cta:e.target.value})} placeholder="Qué quieres que haga el visitante"/></label>}
          <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={cardsConfirmed} onChange={e=>setCardsConfirmed(e.target.checked)}/>Confirmo el texto para renderizar mi borrador privado.</label>
        </div>}
        {!capabilities.brandCards&&<p className="text-xs text-slate-600">Portada y pantalla final esperan la activación del flujo privado.</p>}
      </fieldset><button className={button} disabled={pending||!asset||!cardsReady||!!logoAttachment&&(!capabilities.brandLogo||!logoRights)} onClick={()=>void submit('publish')}>Generar subtítulos y video privado</button></section>}
      {capabilities.stripeTest&&owner&&['owner','billing'].includes(owner.role)&&<section className="border rounded-xl p-4 space-y-2"><h2 className="font-semibold">Stripe · modo de prueba</h2><select className={input} value={plan} onChange={e=>{setPlan(e.target.value);setCheckoutUrl('')}}><option value="">Plan disponible</option>{snapshot?.plans.filter(p=>p.available&&p.amount_minor>0).map(p=><option key={p.code} value={p.code}>{p.name}</option>)}</select><button className={button} disabled={pending||!plan} onClick={()=>void submit('checkout')}>Preparar checkout de prueba</button>{checkoutUrl&&<a className="block underline" href={checkoutUrl} rel="noreferrer" target="_blank">Abrir Stripe de prueba</a>}</section>}
      <section><h2 className="font-semibold">Guiones guardados</h2>{snapshot?.scripts.filter(s=>s.organization_id===org).map(s=><p key={s.id}>{s.title} · {s.status}</p>)}</section>
    </>}
    {job&&<section role="status" className="border rounded-xl p-4"><p>Trabajo {job.id} · {job.status}</p><button className={button} onClick={()=>void status()}>Consultar estado</button>{speechDraft? <div className="space-y-2"><label className="block font-medium">Propuesta de guion<textarea className={input} rows={9} value={speechDraft} onChange={e=>setSpeechDraft(e.target.value)}/></label><p className="text-xs text-slate-600">Puedes ajustar y copiar esta versión. Los cambios aquí no modifican el borrador guardado.</p><button className={button} onClick={()=>void navigator.clipboard.writeText(speechDraft)}>Copiar guion</button></div>:publishResult?.assets?.length?<div className="space-y-3"><p className="text-sm">Videos privados listos para revisión: {publishResult.assets.filter(a=>a.kind==='video').map(a=>a.language.toUpperCase()).join(", ")}</p>{publishResult.branding?.endScreenLanguages?.length? <p className="text-sm">Pantalla final incluida: {publishResult.branding.endScreenLanguages.map(l=>l.toUpperCase()).join(', ')}</p>:null}{publishResult.assets.filter(a=>a.kind==='cover').map(a=><PrivateCoverPreview key={job.id+':'+a.id} jobId={job.id} assetId={a.id} language={a.language}/>)}{publishResult.copyDrafts?.map(({language,draft})=><div key={language} className="border rounded-lg p-3 space-y-2"><h3 className="font-medium">Texto propuesto · {language.toUpperCase()}</h3>{draft.description&&<p className="whitespace-pre-wrap">{draft.description}</p>}{draft.hashtags?.length&&<p>{draft.hashtags.join(" ")}</p>}{draft.cta&&<p><strong>CTA:</strong> {draft.cta}</p>}<p className="text-xs text-slate-600">Revisa los datos antes de compartir.</p><button className={button} onClick={()=>void navigator.clipboard.writeText([draft.description,draft.hashtags?.join(" "),draft.cta].filter(Boolean).join("\n\n"))}>Copiar texto</button></div>)}</div>:job.result!=null&&<pre className="whitespace-pre-wrap break-words text-sm">{JSON.stringify(job.result,null,2)}</pre>}</section>}
    {message&&<p role="status" className="text-sm text-red-700">{message}</p>}
  </main>
}
