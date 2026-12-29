// Run only as an explicitly started private worker on EasyPanel. Nothing is started by importing this module.
import pg from 'pg';
import { randomUUID, createHash } from 'node:crypto';
import { AwsClient } from 'aws4fetch';
import { scopedContent, requireVideoStorageCapacity } from './integrationRouter.js';
import { createStages } from './publish/b3-stages.cjs';
import { createPrivateMedia } from './publish/b3-media.cjs';
import {configuredVoices,validateNarrations,voiceKey,MAX_WAV,reviewEntry,verifyReview,reviewHash,approvedAudio} from './publish/voice-review.cjs';
import {parseBrandCards,coverKey,renderCommercialAssets,MAX_COVER} from './publish/brand-cards.cjs';
import { logoKey, readVerifiedLogo } from './publish/brand-logo.cjs';
import { planPublish, captionFiles, publishCopyOptions } from './publish/publish-core.cjs';

const MAX=100*1024*1024;
const id=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
function need(x:unknown,code='REVIEW_REQUIRED'):asserts x {if(!x)throw new Error(code)}
const enabled=(n:string)=>process.env[n]==='1';
const env=(n:string)=>{const v=process.env[n];need(v,'CONFIG');return v};
async function bytes(r:Response,max:number,mime?:string){
  need(r.ok&&r.body&&(!mime||r.headers.get('content-type')?.split(';')[0]===mime),'UPSTREAM');
  const chunks:Buffer[]=[];let len=0;const reader=r.body.getReader();
  try {while(true){const {value,done}=await reader.read();if(done)break;len+=value.length;need(len<=max,'SIZE');chunks.push(Buffer.from(value))}}
  catch(e){await reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}
  need(len>0,'EMPTY');return Buffer.concat(chunks,len);
}
function storage(){
  const a=env('D10_R2_ACCOUNT_ID');need(/^[a-f0-9]{32}$/.test(a),'CONFIG');
  const r2=new AwsClient({accessKeyId:env('D10_R2_ACCESS_KEY_ID'),secretAccessKey:env('D10_R2_SECRET_ACCESS_KEY'),region:'auto',service:'s3',retries:0});
  const url=(key:string)=>{need(/^d10-media-(originals|processed)\/[a-zA-Z0-9_./-]+$/.test(key)&&key.split('/').every(s=>s&&s!=='.'&&s!=='..'),'KEY');return new URL('https://'+a+'.r2.cloudflarestorage.com/'+key)};
  return {
    get:async(key:string,max=MAX)=>bytes(await r2.fetch(url(key),{redirect:'error',signal:AbortSignal.timeout(40000)}),max),
    put:async(key:string,data:Buffer,mime='video/mp4')=>{
      need((mime==='video/mp4'&&key.endsWith('.mp4'))||(mime==='image/jpeg'&&key.endsWith('.jpg')&&data.length<=MAX_COVER)||(mime==='audio/wav'&&key.endsWith('.wav')&&data.length<=MAX_WAV),'OUTPUT_TYPE');
      const r=await r2.fetch(url(key),{method:'PUT',aws:{allHeaders:true},headers:{'If-None-Match':'*','Content-Type':mime},body:new Uint8Array(data),redirect:'error',signal:AbortSignal.timeout(40000)});
      need(r.ok||r.status===412,'R2');await r.body?.cancel();
    }
  };
}
async function ff(path:'/probe'|'/extract-audio',video:Buffer){
  return bytes(await fetch('http://diezd10_d10-ffmpeg:8000'+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(path==='/probe'?30000:100000),
    headers:{Authorization:'Bearer '+env('D10_FFMPEG_SERVER_TOKEN'),'Content-Type':'application/octet-stream'},body:new Uint8Array(video)}),
    path==='/probe'?64000:4*1024*1024,path==='/probe'?'application/json':'audio/wav');
}
const fields=['hook','introduction','first_body','first_open_loop','second_body','second_open_loop','final_body','call_to_action'] as const;
type Job={id:string;actor_id:string;organization_id:string;content_id:string;action:'speech'|'publish'|'admin_import';payload:any;result?:any};

// WF26 v0.3.1, inspected in the existing n8n editor (b9UVPmT0etPLBFUs).
// Exact response fields are mapped to a private draft; resume URLs never leave n8n.
export function parseAdminDraft(result:any,expected:{youtubeId:string;city:string}){
  need(result?.estado==='pendiente_aprobacion'&&typeof result.import_id==='string'&&/^\d{1,30}$/.test(result.import_id),'ADMIN_CONTRACT');
  need(result.video?.external_video_id===expected.youtubeId&&result.video?.hosting_provider==='youtube'&&result.ciudad_referencia===expected.city,'ADMIN_CONTRACT');
  const c=result.establecimiento;
  need(c&&typeof c==='object'&&!Array.isArray(c),'ADMIN_CONTRACT');
  const candidate:Record<string,string>={};
  for(const [to,from] of Object.entries({placeName:'nombre_comercial',category:'categoria',description:'descripcion',address:'direccion',postalCode:'codigo_postal',phone:'telefono',website:'sitio_web'})){
    if(typeof c[from]==='string')candidate[to]=c[from].slice(0,2000);
  }
  if(typeof result.video.transcripcion==='string')candidate.transcript=result.video.transcripcion.slice(0,30000);
  need(candidate.placeName&&candidate.description,'ADMIN_CONTRACT');
  const evidence=(Array.isArray(c.evidencias)?c.evidencias:[]).slice(0,40).flatMap((e:any)=>
    e&&typeof e.campo==='string'&&typeof e.extracto==='string'&&typeof e.fuente_id==='string'?
      [{field:e.campo.slice(0,100),excerpt:e.extracto.slice(0,1000),sourceId:e.fuente_id.slice(0,100)}]:[]);
  return {candidate,status:'review_required',importId:result.import_id,evidence};
}
async function runAdmin(job:Job){
  const endpoint=new URL(env('D10_ADMIN_PRIVATE_INVOKER_URL'));
  need(endpoint.origin==='https://diezd10-n8n.m3mwdo.easypanel.host'&&endpoint.pathname==='/webhook/wf26-importar'&&!endpoint.username&&!endpoint.password&&!endpoint.hash&&!endpoint.search,'CONFIG');
  // Match the existing Header Auth credential exactly, not an assumed Bearer scheme.
  const header=env('D10_ADMIN_PRIVATE_INVOKER_HEADER').toLowerCase();
  const token=env('D10_ADMIN_PRIVATE_INVOKER_TOKEN');need(token.length>=16&&!/[\r\n]/.test(token)&&/^(authorization|api-key|x-[a-z0-9-]+)$/.test(header),'CONFIG');
  const body={url:job.payload.youtubeUrl,ciudad:job.payload.city};
  const r=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),headers:{[header]:token,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=JSON.parse((await bytes(r,256*1024,'application/json')).toString());
  return parseAdminDraft(result,{youtubeId:job.payload.youtubeId,city:job.payload.city});
}
async function finish(db:pg.Pool,job:Job,result:unknown,save?:(c:pg.PoolClient)=>Promise<void>){
  const c=await db.connect();
  try{
    await c.query('BEGIN');
    if(job.organization_id){
      // A private storage lock serializes preview renders without write access to core organizations.
      if(job.action==='publish')await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['d10-preview-storage:'+job.organization_id]);
      await scopedContent(c as any,job.actor_id,job.organization_id,job.content_id,job.action==='speech'?'d10_speech':'video_processing');
    }
    if(save)await save(c);
    if(job.organization_id){
      // Reserved -> consumed keeps both the tenant and global budget totals unchanged.
      // No release, other resource, or other tenant is accessible to the worker.
      const resource=job.action==='speech'?'scripts':'processed_pieces';
      const amount=job.action==='speech'?1:job.payload.variants.length;
      const consumed=await c.query(`UPDATE commerce.usage_records SET status='consumed',finalized_at=now()
        WHERE organization_id=$1 AND request_key=$2 AND resource_code=$3 AND amount=$4 AND status='reserved' AND period_end>now()`,[job.organization_id,'preview:'+job.id,resource,amount]);
      need(consumed.rowCount===1,'RESERVATION');
    }
    const q=await c.query("UPDATE private.d10_preview_jobs SET status='review_required',result=$2::jsonb,updated_at=now() WHERE id=$1 AND status='running'",[job.id,JSON.stringify(result)]);
    need(q.rowCount===1);await c.query('COMMIT');
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
}
// A single snapshot counts registered media, outstanding compression capacity and
// unreconciled render objects. The shared advisory lock protects new PUB-02 reservations.
export async function usedPreviewStorage(db:Pick<pg.Pool,'query'>,organizationId:string,jobId:string):Promise<bigint>{
  const used=await db.query(`SELECT
    (SELECT coalesce(sum(a.file_size_bytes),0) FROM content.media_assets a JOIN content.content_items i ON i.id=a.content_id
      WHERE i.organization_id=$1 AND a.hosting_provider='r2' AND a.deleted_at IS NULL)
    + (SELECT count(*)*104857600::bigint FROM content.processing_jobs j
      WHERE j.organization_id=$1 AND j.action='compress_video' AND j.status<>'succeeded')
    + (SELECT coalesce(sum(CASE WHEN obj->>'bytes' ~ '^[1-9][0-9]{0,8}$' THEN greatest(1,(obj->>'bytes')::bigint) ELSE 104857600 END),0)
      FROM private.d10_preview_jobs j CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(j.result->'pendingObjects')='array' THEN j.result->'pendingObjects' ELSE '[]'::jsonb END) obj
      WHERE j.organization_id=$1 AND j.id<>$2 AND j.action='publish' AND j.status IN ('running','uncertain','failed')) AS bytes`,[organizationId,jobId]);
  const raw=String(used.rows[0]?.bytes);
  need(used.rowCount===1&&/^\d+$/.test(raw),'STORAGE_CAPACITY');
  return BigInt(raw);
}
export async function optionalSpeechFacts(db:Pick<pg.Pool,'query'>,placeId:string|null|undefined,allowEnrichment:boolean):Promise<string[]>{
  if(!allowEnrichment||!placeId)return [];
  try{
    const q=await db.query(`SELECT f.fact_value FROM knowledge.facts f JOIN knowledge.sources s ON s.id=f.source_id
      JOIN knowledge.documents d ON d.source_id=s.id AND d.id::text=f.fact_value->>'document_id'
      WHERE s.place_id=$1 AND 'speech'=ANY(s.purposes) AND api.know04_public_source_allowed(s.id)
      AND d.status='active' AND (d.retention_until IS NULL OR d.retention_until>now())
      AND f.status='confirmed' AND f.verification_status IN ('verified','evidence_reviewed') AND f.reviewed_by IS NOT NULL AND f.reviewed_at IS NOT NULL
      AND (f.valid_until IS NULL OR f.valid_until>now()) ORDER BY f.observed_at DESC NULLS LAST,f.id LIMIT 30`,[placeId]);
    return q.rows.map(x=>JSON.stringify(x.fact_value?.claim)).filter(x=>typeof x==='string'&&x.length<=500);
  }catch{return []} // No permission fallback to any broader role, private source or unverified evidence.
}
async function voiceBudget(db:Pick<pg.Pool,'query'>,job:Job,narrations:Record<string,any>){
  const q=await db.query(`SELECT language,narration_sha256,voice_id,characters FROM private.d10_voice_language_reservations
    WHERE job_id=$1 AND organization_id=$2 AND period_end>now()`,[job.id,job.organization_id]);
  need(q.rowCount===Object.keys(narrations).length&&q.rows.every(r=>narrations[r.language]?.sha256===r.narration_sha256&&narrations[r.language]?.voiceId===r.voice_id&&Number(r.characters)===narrations[r.language]?.characters),'VOICE_BUDGET');
}
async function storeVoiceReview(db:pg.Pool,job:Job,narrations:Record<string,any>,entries:{entry:any;wav:Buffer}[],r2:ReturnType<typeof storage>){
  const pendingObjects=entries.map(({entry})=>({id:entry.assetId,storagePath:voiceKey(job.organization_id,job.content_id,entry.assetId),sha256:entry.audioSha256,bytes:entry.bytes,kind:'voice',language:entry.language}));
  const pending=await db.query("UPDATE private.d10_preview_jobs SET result=$2::jsonb WHERE id=$1 AND status='running'",[job.id,JSON.stringify({pendingObjects})]);
  need(pending.rowCount===1,'JOB_STATE');
  const c=await db.connect();
  try{
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['d10-preview-storage:'+job.organization_id]);
    const scope=await scopedContent(c,job.actor_id,job.organization_id,job.content_id,'voiceover');
    await scopedContent(c,job.actor_id,job.organization_id,job.content_id,'video_processing');
    await voiceBudget(c,job,narrations);
    const cap=await requireVideoStorageCapacity(c,job.actor_id,job.organization_id,scope.plan_code);
    const used=await usedPreviewStorage(c,job.organization_id,job.id);
    need(used+BigInt(entries.reduce((n,x)=>n+x.wav.length,0))<=cap,'STORAGE_CAPACITY');
    for(const {entry,wav} of entries){
      const key=voiceKey(job.organization_id,job.content_id,entry.assetId);
      await r2.put(key,wav,'audio/wav');need(sha(await r2.get(key,MAX_WAV))===entry.audioSha256,'VOICE_AUDIO_INTEGRITY');
      await c.query(`INSERT INTO content.media_assets(id,content_id,parent_asset_id,asset_role,hosting_provider,storage_path,playback_type,playback_status,processing_status,visibility,mime_type,duration_seconds,file_size_bytes,language,retention_until)
        VALUES($1,$2,$3,'audio','r2',$4,'none','restricted','ready','private','audio/wav',$5,$6,$7,now()+interval '7 days')`,[entry.assetId,job.content_id,job.payload.originalAssetId,key,entry.durationSeconds,entry.bytes,entry.language]);
    }
    const voices=entries.map(x=>x.entry),result={phase:'voice_alignment_review',reviewHash:reviewHash(job.id,voices),voices,aiGeneratedVoice:true};
    const updated=await c.query("UPDATE private.d10_preview_jobs SET status='review_required',result=$2::jsonb,updated_at=now() WHERE id=$1 AND status='running'",[job.id,JSON.stringify(result)]);
    need(updated.rowCount===1,'JOB_STATE');await c.query('COMMIT');
    // Deliberately keep the processed_pieces reservation for the final render.
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}
}
async function work(db:pg.Pool,job:Job){
  if(job.action==='admin_import'){await finish(db,job,await runAdmin(job));return}
  if(job.action==='publish')need(Array.isArray(job.payload.variants)&&job.payload.variants.every((v:any)=>typeof v?.voiceover==='boolean'),'VOICE_VARIANTS');
  const voiceRequested=job.action==='publish'&&job.payload.variants.some((v:any)=>v.voiceover);
  const feature=job.action==='speech'?'d10_speech':'video_processing';
  const scope=await scopedContent(db,job.actor_id,job.organization_id,job.content_id,feature);
  const plan=scope.plan_code;
  if(voiceRequested){
    need(enabled('D10_VOICE_QUEUE_PREVIEW')&&!['free','personal_free'].includes(plan),'VOICE_DISABLED');
    await scopedContent(db,job.actor_id,job.organization_id,job.content_id,'voiceover');
  }
  const hasLogo=job.action==='publish'&&(job.payload.logoAssetId!==undefined||job.payload.logoSha256!==undefined);
  const brandCards=job.action==='publish'?parseBrandCards(job.payload.variants,job.payload.brandCards,job.payload.brandTextConfirmed):undefined;
  const branding=hasLogo||!!brandCards;
  if(job.action==='publish')need(job.payload.variants.every((v:any)=>v?.logo===hasLogo),'BRAND_REFERENCE');
  if(branding){
    need(enabled('D10_BRAND_QUEUE_PREVIEW')&&(!brandCards||enabled('D10_BRAND_CARDS_PREVIEW'))&&!['free','personal_free'].includes(plan),'BRAND_DISABLED');
    await scopedContent(db,job.actor_id,job.organization_id,job.content_id,'video_branding');
  }
  const resource=job.action==='speech'?'scripts':'processed_pieces';
  const amount=job.action==='speech'?1:job.payload.variants?.length;
  need(Number.isSafeInteger(amount)&&amount>=1&&amount<=2,'RESERVATION');
  const reservation=await db.query(`SELECT 1 FROM commerce.usage_records u WHERE u.organization_id=$1 AND u.request_key=$2 AND u.resource_code=$3 AND u.amount=$4 AND u.status='reserved' AND u.period_end>now()`,[job.organization_id,'preview:'+job.id,resource,amount]);
  need(reservation.rowCount===1,'RESERVATION');
  const authorize=async()=>{await scopedContent(db,job.actor_id,job.organization_id,job.content_id,feature);if(branding)await scopedContent(db,job.actor_id,job.organization_id,job.content_id,'video_branding');if(voiceRequested)await scopedContent(db,job.actor_id,job.organization_id,job.content_id,'voiceover');};
  const journal={
    async claim(s:any){
      await authorize();const lease=randomUUID();
      const q=await db.query(`INSERT INTO private.d10_stage_journal(key,job_id,lease,status) VALUES($1,$2,$3,'claimed') ON CONFLICT(key) DO NOTHING RETURNING lease`,[s.key,job.id,lease]);
      return q.rowCount===1?{status:'claimed',lease}:{status:'uncertain'};
    },
    async complete(s:any){
      const q=await db.query(`UPDATE private.d10_stage_journal SET status='completed',result=$4::jsonb WHERE key=$1 AND job_id=$2 AND lease=$3 AND status='claimed'`,[s.key,job.id,s.lease,JSON.stringify(s.result)]);
      need(q.rowCount===1);
    },
    async uncertain(s:any){await db.query("UPDATE private.d10_stage_journal SET status='uncertain' WHERE key=$1 AND job_id=$2 AND lease=$3 AND status='claimed'",[s.key,job.id,s.lease])}
  };
  // TTS transport is wired to the private FFmpeg adapter, but queued narration remains gated on the paid quota and reviewed versions.
  const privateMedia=job.action==='publish'?createPrivateMedia({token:env('D10_FFMPEG_SERVER_TOKEN')}):undefined;
  const stages=createStages({journal,inspectAudio:privateMedia?.inspectAudio,normalizeAudio:privateMedia?.normalizeAudio,voices:configuredVoices(),groqKey:process.env.D10_GROQ_KEY,routerKey:process.env.D10_OPENROUTER_KEY});
  if(job.action==='speech'){
    // Creative generation does not require a place, knowledge source, or editorial access.
    // Optional enrichment stays disabled until the separately scoped read permissions are installed.
    const approvedFacts=await optionalSpeechFacts(db,scope.place_id,enabled('D10_SPEECH_FACTS_PREVIEW'));
    need(job.payload.durationLimit<=(['free','personal_free'].includes(plan)?60:120),'SCRIPT_DURATION');
    const input={language:job.payload.language,durationLimit:job.payload.durationLimit,idea:job.payload.idea||job.payload.objective,approvedFacts,objective:job.payload.objective||'',audience:job.payload.audience||'',tone:job.payload.tone||''};
    const script=await stages.speech({organizationId:job.organization_id,subjectId:job.content_id,materialSha:sha(JSON.stringify([input.idea,approvedFacts]))},input);
    const scriptId=randomUUID();
    await finish(db,job,{scriptId,status:'draft',draft:{text:script.full_script,estimatedSeconds:script.estimated_seconds,enriched:approvedFacts.length>0}},async c=>{
      await c.query(`INSERT INTO content.scripts(id,organization_id,content_id,place_id,title,objective,input_parameters,
      hook,introduction,first_body,first_open_loop,second_body,second_open_loop,final_body,call_to_action,full_script,estimated_seconds,status,model,prompt_version,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'draft',$18,$19,$20)`,
      [scriptId,job.organization_id,job.content_id,scope.place_id,scope.title,input.objective,JSON.stringify({language:input.language,idea:input.idea,audience:input.audience,tone:input.tone,durationLimit:input.durationLimit,enriched:approvedFacts.length>0}),
       ...fields.map(k=>script[k]),script.full_script,script.estimated_seconds,script.model,script.prompt_version,job.actor_id]);
    });return;
  }
  const previewCap=await requireVideoStorageCapacity(db,job.actor_id,job.organization_id,plan);
  need(await usedPreviewStorage(db,job.organization_id,job.id)<previewCap,'STORAGE_CAPACITY');
  const asset=job.payload.originalAssetId;need(id.test(asset),'ASSET');
  const q=await db.query(`SELECT a.storage_path,a.file_size_bytes,a.duration_seconds FROM content.media_assets a
    WHERE a.id=$1 AND a.content_id=$2 AND a.asset_role='original' AND a.visibility='private' AND a.hosting_provider='r2'
    AND a.deleted_at IS NULL AND (a.retention_until IS NULL OR a.retention_until>now()) AND EXISTS(
      SELECT 1 FROM content.processing_jobs j WHERE j.organization_id=$3 AND j.asset_id=a.id AND j.action='compress_video' AND j.status='succeeded')`,[asset,job.content_id,job.organization_id]);
  need(q.rowCount===1,'ORIGINAL');const original=q.rows[0];
  const prefix='d10-media-originals/originals/'+job.organization_id+'/'+job.content_id+'/'+asset;
  need([prefix+'.mp4',prefix+'.mov'].includes(original.storage_path),'ORIGINAL_KEY');
  const r2=storage();
  const logoQuery=async(conn:Pick<pg.Pool,'query'>)=>{
    const key=logoKey(job.organization_id,job.content_id,job.payload.logoAssetId,job.payload.logoSha256);
    const row=await conn.query(`SELECT storage_path,file_size_bytes FROM content.media_assets WHERE id=$1 AND content_id=$2 AND asset_role='temporary' AND hosting_provider='r2' AND visibility='private' AND deleted_at IS NULL AND retention_until>now() AND storage_path=$3`,[job.payload.logoAssetId,job.content_id,key]);
    need(row.rowCount===1,'LOGO_REFERENCE');
    return {org:job.organization_id,content:job.content_id,asset:job.payload.logoAssetId,sha256:job.payload.logoSha256,key:row.rows[0].storage_path,bytes:Number(row.rows[0].file_size_bytes)};
  };
  const logo=hasLogo?await readVerifiedLogo(r2,await logoQuery(db)):undefined;
  if(logo)await privateMedia!.inspectLogo(logo);
  const manifest=JSON.parse((await r2.get('d10-media-originals/_pub02/manifest/'+job.organization_id+'/'+asset+'.json',4096)).toString());
  const video=await r2.get(original.storage_path);
  need(manifest.org===job.organization_id&&manifest.content===job.content_id&&manifest.upload===asset&&manifest.sha256===sha(video)&&manifest.bytes===video.length&&video.length===Number(original.file_size_bytes),'INTEGRITY');
  const meta=JSON.parse((await ff('/probe',video)).toString());
  need(meta.sha256===manifest.sha256&&meta.file_size_bytes===video.length&&meta.duration_seconds===Number(original.duration_seconds)&&typeof meta.has_audio==='boolean','MEDIA');
  need(meta.has_audio===true||job.payload.variants.every((v:any)=>v.voiceover&&v.audioMode==='replace'),'AUDIO_REQUIRED');
  need(!job.payload.variants.some((v:any)=>v.endScreen)||meta.duration_seconds>=3,'BRAND_DURATION');
  const maxMs=Math.round(meta.duration_seconds*1000);
  const narrations=validateNarrations({variants:job.payload.variants,narrations:job.payload.narrations,voiceSource:job.payload.voiceSource,confirmed:job.payload.narrationConfirmed,voices:configuredVoices(),ms:maxMs,requestId:job.payload.requestId,organizationId:job.organization_id});
  need(voiceRequested===!!narrations,'VOICE_REVIEW_REQUIRED');
  const commercial=publishCopyOptions(job.payload.commercial);
  const publishPlan=planPublish({plan,durationSeconds:meta.duration_seconds,hasAudio:meta.has_audio,variants:job.payload.variants,commercial,voiceSource:narrations?'custom':null});
  const scopeArgs={organizationId:job.organization_id,subjectId:voiceRequested?job.id:asset,materialSha:manifest.sha256};
  const media=privateMedia!;
  let voiceEntries:any[]=[];
  if(narrations){
    await voiceBudget(db,job,narrations);
    if(!job.result||Object.keys(job.result).length===0){
      // First pass: one reserved synthesis and actual-audio STT per requested language.
      // No MP4 render until the actor has reviewed each generated WAV and its timings.
      const entries=[];
      for(const v of job.payload.variants.filter((x:any)=>x.voiceover)){
        await authorize();await voiceBudget(db,job,narrations);
        const approved=narrations[v.language];
        const voice=await stages.voice(scopeArgs,approved,{language:v.language,voiceId:approved.voiceId,maxMs});
        const alignment=await stages.transcribe(scopeArgs,{wav:voice.wav,hasAudio:true,durationMs:Math.round(voice.durationSeconds*1000),narration:true});
        entries.push({entry:reviewEntry({assetId:randomUUID(),approved,voice,alignment,maxMs}),wav:voice.wav});
      }
      await storeVoiceReview(db,job,narrations,entries,r2);return;
    }
    voiceEntries=verifyReview(job.id,job.result,narrations,maxMs,'voice_render_approved');
  }
  const loadVoice=async(entry:any,conn:Pick<pg.Pool,'query'>=db)=>{
    const key=voiceKey(job.organization_id,job.content_id,entry.assetId);
    const q=await conn.query(`SELECT file_size_bytes,duration_seconds FROM content.media_assets WHERE id=$1 AND content_id=$2 AND asset_role='audio' AND visibility='private' AND hosting_provider='r2' AND deleted_at IS NULL AND retention_until>now() AND storage_path=$3 AND parent_asset_id=$4`,
      [entry.assetId,job.content_id,key,asset]);
    need(q.rowCount===1&&Number(q.rows[0].file_size_bytes)===entry.bytes&&Number(q.rows[0].duration_seconds)===entry.durationSeconds,'VOICE_REFERENCE');
    return key;
  };
  // Unvoiced variants use the original transcription, voiced variants use reviewed narration timing.
  const requiresOriginal=job.payload.variants.some((v:any)=>!v.voiceover);
  const stt=requiresOriginal?await stages.transcribe(scopeArgs,{wav:await ff('/extract-audio',video),hasAudio:true,durationMs:maxMs}):undefined;
  if(stt)need(stt.status==='draft'&&stt.segments.length>0,'CAPTIONS');
  const results:any[]=[];
  const copyDrafts: {language:string;draft:unknown}[]=[];
  for(const v of job.payload.variants){
    await authorize();
    const entry=v.voiceover?voiceEntries.find(e=>e.language===v.language):undefined;
    let voiceInput:any;
    if(v.voiceover){
      need(entry,'VOICE_REFERENCE');
      const wav=await r2.get(await loadVoice(entry),MAX_WAV);
      const probe=await media.inspectAudio(wav);
      need(probe.sha256===entry.audioSha256&&probe.duration_seconds===entry.durationSeconds,'VOICE_AUDIO_INTEGRITY');
      voiceInput=approvedAudio(entry,wav);
    }
    const tracks=voiceInput?captionFiles(voiceInput.segments):stt!.language===v.language?captionFiles(stt!.segments):await stages.translate(scopeArgs,{segments:stt!.segments,target:v.language,sourceLanguage:stt!.language});
    const base=await media.render({video,videoSha:manifest.sha256,maxMs,mode:v.audioMode,segments:tracks.segments,voice:voiceInput?.voice,alignment:voiceInput?.alignment});
    const {rendered,cover}=await renderCommercialAssets({media,video,videoSha:manifest.sha256,maxMs:Math.round(meta.duration_seconds*1000),rendered:base,logo,logoSha256:job.payload.logoSha256,variant:v,copy:brandCards?.[v.language]});
    const checked=JSON.parse((await ff('/probe',rendered.data)).toString());
    need(checked.sha256===rendered.sha256&&checked.video_codec==='h264'&&checked.has_audio===true&&Math.abs(checked.duration_seconds-meta.duration_seconds)<=0.5,'RENDER');
    if(publishPlan.requiresCommercialText){
      await authorize();
      const draft=await stages.copy(scopeArgs,{language:v.language,approvedFacts:[],transcript:tracks.segments.map((s:any)=>s.body).join(' '),requested:commercial});
      copyDrafts.push({language:v.language,draft});
    }
    const outputId=randomUUID();
    const coverId=cover?randomUUID():undefined;
    results.push({outputId,language:v.language,rendered,checked,segments:tracks.segments,storagePath:'d10-media-processed/processed/'+job.organization_id+'/'+job.content_id+'/'+outputId+'.mp4',cover,coverId,coverPath:coverId?coverKey(job.organization_id,job.content_id,coverId):undefined});
  }
  const pendingObjects=results.flatMap(r=>[
    {id:r.outputId,storagePath:r.storagePath,sha256:r.rendered.sha256,bytes:r.rendered.data.length,kind:'video',language:r.language},
    ...(r.cover?[{id:r.coverId,storagePath:r.coverPath,sha256:r.cover.sha256,bytes:r.cover.data.length,kind:'cover',language:r.language}]:[])
  ]);
  const pending=await db.query("UPDATE private.d10_preview_jobs SET result=$2::jsonb WHERE id=$1 AND status='running'",[job.id,JSON.stringify({pendingObjects})]);
  need(pending.rowCount===1,'JOB_STATE');
  await finish(db,job,{assets:results.flatMap(r=>[{id:r.outputId,language:r.language,kind:'video'},...(r.cover?[{id:r.coverId,language:r.language,kind:'cover',sha256:r.cover.sha256,bytes:r.cover.data.length}]:[])]),...(copyDrafts.length?{copyDrafts}:{}),...(branding?{branding:{...(hasLogo?{logoAssetId:job.payload.logoAssetId,logoSha256:job.payload.logoSha256}:{}),...(brandCards?{cards:brandCards}:{}),endScreenLanguages:job.payload.variants.filter((v:any)=>v.endScreen).map((v:any)=>v.language)}}:{}),...(narrations?{voice:{aiGenerated:true,reviewHash:job.result.reviewHash,languages:voiceEntries.map(e=>e.language)}}:{}),status:'review_required'},async c=>{
    // Serialize private render capacity checks with the preview storage transaction lock.
    const current=await scopedContent(c,job.actor_id,job.organization_id,job.content_id,feature);
    if(branding){await scopedContent(c,job.actor_id,job.organization_id,job.content_id,'video_branding');if(hasLogo)await logoQuery(c);}
    if(narrations){await scopedContent(c,job.actor_id,job.organization_id,job.content_id,'voiceover');await voiceBudget(c,job,narrations);for(const e of voiceEntries)await loadVoice(e,c);}
    const cap=await requireVideoStorageCapacity(c,job.actor_id,job.organization_id,current.plan_code);
    const used=await usedPreviewStorage(c,job.organization_id,job.id);
    const total=results.reduce((n,r)=>n+r.rendered.data.length+(r.cover?.data.length||0),0);
    need(used+BigInt(total)<=cap,'STORAGE_CAPACITY');
    for(const r of results){
      await r2.put(r.storagePath,r.rendered.data);need(sha(await r2.get(r.storagePath))===r.rendered.sha256,'OUTPUT_INTEGRITY');
      await c.query(`INSERT INTO content.media_assets(id,content_id,parent_asset_id,asset_role,hosting_provider,storage_path,playback_type,playback_status,processing_status,visibility,mime_type,duration_seconds,file_size_bytes,width_px,height_px,language,retention_until)
       VALUES($1,$2,$3,'processed','r2',$4,'none','restricted','ready','private','video/mp4',$5,$6,$7,$8,$9,now()+interval '7 days')`,
       [r.outputId,job.content_id,asset,r.storagePath,r.checked.duration_seconds,r.rendered.data.length,r.checked.display_width_px,r.checked.display_height_px,r.language]);
      if(r.cover){
        await r2.put(r.coverPath,r.cover.data,'image/jpeg');need(sha(await r2.get(r.coverPath,MAX_COVER))===r.cover.sha256,'COVER_INTEGRITY');
        await c.query(`INSERT INTO content.media_assets(id,content_id,parent_asset_id,asset_role,hosting_provider,storage_path,playback_type,playback_status,processing_status,visibility,mime_type,file_size_bytes,width_px,height_px,language,retention_until)
          VALUES($1,$2,$3,'thumbnail','r2',$4,'none','restricted','ready','private','image/jpeg',$5,$6,$7,$8,now()+interval '7 days')`,
          [r.coverId,job.content_id,asset,r.coverPath,r.cover.data.length,r.cover.width,r.cover.height,r.language]);
      }
      const track=await c.query(`INSERT INTO content.caption_tracks(content_id,asset_id,language,kind,status) VALUES($1,$2,$3,'captions','draft') RETURNING id`,[job.content_id,r.outputId,r.language]);
      for(const s of r.segments)await c.query('INSERT INTO content.caption_segments(track_id,sequence,start_ms,end_ms,body) VALUES($1,$2,$3,$4,$5)',[track.rows[0].id,s.sequence,s.start_ms,s.end_ms,s.body]);
    }
  });
}
export async function runOne(db:pg.Pool){
  // No automatic reclamation: a crash after a provider request requires explicit reconciliation.
  const kinds=[...(enabled('D10_ADMIN_QUEUE_PREVIEW')?['admin_import']:[]),...(enabled('D10_SPEECH_QUEUE_PREVIEW')?['speech']:[]),...(enabled('D10_PUBLISH_QUEUE_PREVIEW')?['publish']:[])];
  if(!enabled('D10_INTEGRATION_PREVIEW')||!kinds.length)return false;
  const job=await db.query(`UPDATE private.d10_preview_jobs SET status='running',updated_at=now() WHERE id=(
    SELECT id FROM private.d10_preview_jobs WHERE status='queued' AND action=ANY($1::text[]) ORDER BY created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING *`,[kinds]);
  if(!job.rowCount)return false;
  const row=job.rows[0] as Job;
  try{
    need((process.env.D10_INTEGRATION_OPERATOR_IDS||'').split(',').map(x=>x.trim()).includes(row.actor_id),'OPERATOR');
    await work(db,row);
  }catch{
    // Keep the reservation for reconciliation. Do not retry or grant paid work blindly.
    await db.query("UPDATE private.d10_preview_jobs SET status='uncertain',updated_at=now() WHERE id=$1 AND status='running'",[row.id]);
  }
  return true;
}

