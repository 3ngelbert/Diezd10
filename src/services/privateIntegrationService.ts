import {getActiveAccessToken} from '../lib/supabaseClient';
import {gatewayRequest} from './gatewayClient';
export type IntegrationCapabilities={contractVersion:1;privatePreview:boolean;rag:boolean;business:boolean;knowledge:boolean;stripeTest:boolean;adminImport:boolean;speechQueue:boolean;publishQueue:boolean;pub02Upload:boolean};
export type RagCard={placeId:string;name:string;address:string|null;compatibility:string|null;sources:{title:string|null;sourceId:string;documentId:string;chunkId:string}[];prices:{item:string;mxn:number}[]};
export const getIntegrationCapabilities=()=>gatewayRequest<IntegrationCapabilities>('/api/integration/capabilities');
export const discoverPrivate=(query:string)=>gatewayRequest<{cards:RagCard[];mode:'lexical_preview'}>('/api/integration/discover',{method:'POST',body:{query}});
export const submitAdminImport=(body:{requestId:string;youtubeUrl:string;city:string})=>gatewayRequest<{jobId:string;status:string}>('/api/integration/admin/imports',{method:'POST',body});
export const submitSpeechJob=(body:{organizationId:string;contentId:string;requestId:string;language?:'es'|'en';idea?:string;objective?:string;audience?:string;tone?:string;durationLimit?:number})=>gatewayRequest<{jobId:string;status:string}>('/api/integration/speech/jobs',{method:'POST',body});
export const submitPublishJob=(body:{organizationId:string;contentId:string;originalAssetId:string;requestId:string;variants:unknown[];commercial:{description:boolean;hashtags:boolean;cta:boolean};voiceSource:null})=>gatewayRequest<{jobId:string;status:string}>('/api/integration/publish/jobs',{method:'POST',body});
export const getPrivateJob=(id:string)=>gatewayRequest<{jobId:string;action:string;status:string;result:unknown}>('/api/integration/jobs/'+encodeURIComponent(id));
export type BusinessSnapshot={organizations:{id:string;name:string;role:string;status:string}[];subscriptions:{organization_id:string;plan_code:string;status:string}[];usage:{organization_id:string;resource_code:string;amount:number;status:string}[];content:{id:string;organization_id:string;title:string;kind:string;status:string;rights_status:string}[];media:{id:string;organization_id:string;content_id:string;asset_role:string;processing_status:string;hosting_provider:string}[];jobs:{id:string;organization_id:string;action:string;status:string}[];scripts:{id:string;organization_id:string;title:string;status:string}[];plans:{code:string;name:string;available:boolean;amount_minor:number;currency:string}[]};
export const getBusinessSnapshot=()=>gatewayRequest<BusinessSnapshot>('/api/integration/business');
export const createTestCheckout=(body:{organizationId:string;planCode:string;requestId:string})=>gatewayRequest<{url:string;test:true;status:string}>('/api/integration/billing/checkout',{method:'POST',body});

export async function uploadOriginalPrivate(organizationId:string,contentId:string,file:File,uploadId:string){
  const token=await getActiveAccessToken();
  if(!token)throw new Error('Inicia sesión.');
  const ext=file.name.toLowerCase().endsWith('.mov')?'mov':file.name.toLowerCase().endsWith('.mp4')?'mp4':null;
  if(!ext||file.size<1||file.size>100*1024*1024)throw new Error('Selecciona un MP4 o MOV de hasta 100 MB.');
  const response=await fetch('/api/internal/pub02/'+encodeURIComponent(organizationId)+'/'+encodeURIComponent(contentId)+'/uploads/'+encodeURIComponent(uploadId)+'/'+ext,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream'},body:file,credentials:'include'});
  const data=await response.json();
  if(!response.ok||typeof data.jobId!=='string')throw new Error('La carga no fue confirmada. Consulta el estado antes de repetir.');
  return data as {jobId:string;status:string};
}
