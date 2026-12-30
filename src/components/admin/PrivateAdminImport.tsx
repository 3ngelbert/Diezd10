import React,{useEffect,useState,useRef} from 'react';
import {getIntegrationCapabilities,submitAdminImport,getPrivateJob} from '../../services/privateIntegrationService';
export function PrivateAdminImport(){
 const [enabled,setEnabled]=useState(false),[url,setUrl]=useState(''),[city,setCity]=useState('Guanajuato, Gto.'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const requests=useRef(new Map<string,string>());
 const [job,setJob]=useState<{id:string;status:string;result?:unknown}|null>(null);
 useEffect(()=>{let live=true;void getIntegrationCapabilities().then(r=>{if(live)setEnabled(r.ok&&r.data?.adminImport===true)});return()=>{live=false}},[]);
 if(!enabled)return null;
 return <section className="border rounded-xl p-4 mb-4 space-y-3"><h2 className="font-semibold">Importar al backend privado</h2><p className="text-sm">El trabajo queda en revisión editorial. No se publica automáticamente.</p>
 <form className="space-y-2" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{const key=JSON.stringify([url,city]);if(!requests.current.has(key))requests.current.set(key,crypto.randomUUID());const r=await submitAdminImport({requestId:requests.current.get(key)!,youtubeUrl:url,city});if(r.ok&&r.data){setJob({id:r.data.jobId,status:r.data.status});setUrl('')}else setError(r.error?.message||'No se aceptó el trabajo.')}finally{setBusy(false)}}}>
 <label className="block">URL de YouTube<input className="block border rounded-lg p-2 w-full" required type="url" value={url} onChange={e=>setUrl(e.target.value)}/></label>
 <label className="block">Ciudad<input className="block border rounded-lg p-2 w-full" required value={city} onChange={e=>setCity(e.target.value)}/></label>
 <button className="rounded bg-slate-900 text-white px-4 py-2 disabled:opacity-40" disabled={busy}>Enviar a la cola privada</button></form>
 {job&&<div role="status"><p>{job.id} · {job.status}</p><button type="button" className="underline" onClick={async()=>{const r=await getPrivateJob(job.id);if(r.ok&&r.data)setJob({id:r.data.jobId,status:r.data.status,result:r.data.result});else setError(r.error?.message||'Estado no disponible.')}}>Consultar estado</button>{job.result!=null&&<pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(job.result,null,2)}</pre>}</div>}
 {error&&<p role="status">{error}</p>}
 </section>
}
