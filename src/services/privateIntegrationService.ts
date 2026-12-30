import {getActiveAccessToken} from '../lib/supabaseClient';
import {gatewayRequest,buildGatewayUrl} from './gatewayClient';
export type IntegrationCapabilities={contractVersion:1;privatePreview:boolean;rag:boolean;business:boolean;knowledge:boolean;stripeTest:boolean;adminImport:boolean;speechQueue:boolean;publishQueue:boolean;pub02Upload:boolean;brandLogo?:boolean;brandCards?:boolean;voiceQueue?:boolean;voices?:Record<'es'|'en',string[]>};
export type RagCard={placeId:string;name:string;address:string|null;compatibility:string|null;sources:{title:string|null;sourceId:string;documentId:string;chunkId:string}[];prices:{item:string;mxn:number}[]};
export const getIntegrationCapabilities=()=>gatewayRequest<IntegrationCapabilities>('/api/integration/capabilities');
export const discoverPrivate=(query:string)=>gatewayRequest<{cards:RagCard[];mode:'semantic_hybrid'|'lexical_preview'}>('/api/integration/discover',{method:'POST',body:{query}});
export type RagQueryResponse={mode:'semantic_hybrid'|'lexical_fallback';answer:string;cards:RagCard[];places:{id:string;name:string;city?:string|null;category?:string|null}[]};
export const queryRag=(body:{query:string;placeId?:string;limit?:number})=>gatewayRequest<RagQueryResponse>('/api/rag/query',{method:'POST',body});
export const submitAdminImport=(body:{requestId:string;youtubeUrl:string;city:string})=>gatewayRequest<{jobId:string;status:string}>('/api/integration/admin/imports',{method:'POST',body});
export const submitSpeechJob=(body:{organizationId:string;contentId:string;requestId:string;language?:'es'|'en';idea?:string;objective?:string;audience?:string;tone?:string;durationLimit?:number})=>gatewayRequest<{jobId:string;status:string}>('/api/integration/speech/jobs',{method:'POST',body});
export const submitPublishJob=(body:{organizationId:string;contentId:string;originalAssetId:string;requestId:string;variants:unknown[];commercial:{description:boolean;hashtags:boolean;cta:boolean};voiceSource:null|'custom';narrations?:Partial<Record<'es'|'en',{text:string;voiceId:string}>>;narrationConfirmed?:true;logoAssetId?:string;logoSha256?:string;brandCards?:Partial<Record<'es'|'en',{title:string;cta:string}>>;brandTextConfirmed?:true})=>gatewayRequest<{jobId:string;status:string}>('/api/integration/publish/jobs',{method:'POST',body});
export const getPrivateJob=(id:string)=>gatewayRequest<{jobId:string;action:string;status:string;result:unknown}>('/api/integration/jobs/'+encodeURIComponent(id));
export type BusinessSnapshot={organizations:{id:string;name:string;role:string;status:string}[];subscriptions:{organization_id:string;plan_code:string;status:string}[];usage:{organization_id:string;resource_code:string;amount:number;status:string}[];content:{id:string;organization_id:string;title:string;kind:string;status:string;rights_status:string}[];media:{id:string;organization_id:string;content_id:string;asset_role:string;processing_status:string;hosting_provider:string}[];jobs:{id:string;organization_id:string;action:string;status:string}[];scripts:{id:string;organization_id:string;title:string;status:string}[];plans:{code:string;name:string;available:boolean;amount_minor:number;currency:string}[]};
export const getBusinessSnapshot=()=>gatewayRequest<BusinessSnapshot>('/api/integration/business');
export const createTestCheckout=(body:{organizationId:string;planCode:string;requestId:string})=>gatewayRequest<{url:string;test:true;status:string}>('/api/integration/billing/checkout',{method:'POST',body});

export async function uploadOriginalPrivate(organizationId:string,contentId:string,file:File,uploadId:string){
  const token=await getActiveAccessToken();
  if(!token)throw new Error('Inicia sesión.');
  const ext=file.name.toLowerCase().endsWith('.mov')?'mov':file.name.toLowerCase().endsWith('.mp4')?'mp4':null;
  if(!ext||file.size<1||file.size>100*1024*1024)throw new Error('Selecciona un MP4 o MOV de hasta 100 MB.');
  const path='/api/internal/pub02/'+encodeURIComponent(organizationId)+'/'+encodeURIComponent(contentId)+'/uploads/'+encodeURIComponent(uploadId)+'/'+ext;
  // Binary uploads must target the configured EasyPanel Gateway, not Vercel serverless.
  const response=await fetch(buildGatewayUrl(path),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},body:file,credentials:'include',redirect:'error'});
  const data=await response.json().catch(()=>null);
  if(!response.ok||typeof data?.jobId!=='string')throw new Error('La carga no fue confirmada. Consulta el estado antes de repetir.');
  return data as {jobId:string;status:string};
}


export async function uploadPrivateLogo(organizationId:string,contentId:string,uploadId:string,file:File,sha256:string){
  const token=await getActiveAccessToken();
  if(!token)throw new Error('Inicia sesión.');
  if(file.size<45||file.size>2*1024*1024||!/^[a-f0-9]{64}$/.test(sha256))throw new Error('Selecciona un PNG válido de hasta 2 MB.');
  const path='/api/integration/branding/'+[organizationId,contentId,uploadId].map(encodeURIComponent).join('/')+'/logo?rights=1';
  const response=await fetch(buildGatewayUrl(path),{method:'POST',credentials:'include',redirect:'error',signal:AbortSignal.timeout(120000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},body:file});
  const result=await response.json().catch(()=>null);
  if(!response.ok||result?.ok!==true||result.data?.assetId!==uploadId||result.data?.sha256!==sha256||result.data?.status!=='ready')throw new Error(result?.error?.message||'No se confirmó el logo privado. Intenta de nuevo con el mismo archivo.');
  return {logoAssetId:uploadId,logoSha256:sha256};
}


export async function getPrivateCover(jobId:string,assetId:string,signal?:AbortSignal):Promise<Blob>{
  const token=await getActiveAccessToken();
  if(!token)throw new Error('Inicia sesión.');
  const path='/api/integration/jobs/'+encodeURIComponent(jobId)+'/covers/'+encodeURIComponent(assetId);
  const response=await fetch(buildGatewayUrl(path),{method:'GET',credentials:'include',redirect:'error',cache:'no-store',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(35000)]):AbortSignal.timeout(35000),headers:{Authorization:'Bearer '+token,Accept:'image/jpeg'}});
  if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='image/jpeg')throw new Error('Portada privada no disponible.');
  const blob=await response.blob();
  if(blob.size<1||blob.size>4*1024*1024)throw new Error('Tamaño de portada no válido.');
  return blob;
}


export const approveVoiceReview=(jobId:string,reviewHash:string)=>gatewayRequest<{jobId:string;status:string}>('/api/integration/jobs/'+encodeURIComponent(jobId)+'/approve-narration',{method:'POST',body:{reviewHash,confirmed:true}});
export async function getPrivateVoiceReview(jobId:string,assetId:string,signal:AbortSignal):Promise<Blob>{
  const token=await getActiveAccessToken();
  if(!token)throw new Error('Inicia sesión.');
  const path='/api/integration/jobs/'+encodeURIComponent(jobId)+'/voices/'+encodeURIComponent(assetId);
  const response=await fetch(buildGatewayUrl(path),{method:'GET',credentials:'include',redirect:'error',cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(35000)]),headers:{Authorization:'Bearer '+token,Accept:'audio/wav'}});
  if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='audio/wav')throw new Error('Narración privada no disponible.');
  const blob=await response.blob();
  if(blob.size<=44||blob.size>4*1024*1024)throw new Error('Tamaño de audio inválido.');
  return blob;
}
