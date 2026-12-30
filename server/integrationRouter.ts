import express, { type Request, type Response } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { createIntegrationPool } from './integrationDb.js';
import Stripe from 'stripe';
import { AwsClient } from 'aws4fetch';
import { isSuperAdminUser } from './adminRouter.js';
import { firstEnv } from './privateProviders.js';
import {createPrivateMedia} from './publish/b3-media.cjs';
import {logoKey, putVerifiedLogo, boundedResponse, LOGO_MAX} from './publish/brand-logo.cjs';
import {parseBrandCards,coverKey,jpegDimensions,MAX_COVER} from './publish/brand-cards.cjs';
import {configuredVoices,parseNarrations,voiceKey,MAX_WAV} from './publish/voice-review.cjs';
import { getSupabaseAdmin, createUserSupabaseClient } from './supabaseAdmin.js';
import { checkRateLimit } from './security.js';
import { retrieveD10, parseEditorialActivation, RagBoundaryError, RAG_MODEL, RAG_DIMENSIONS } from './ragContracts.js';
import { know04Port } from './know04.mjs';
import { metaMessages, stripePreview } from './b4.mjs';
import { planPublish, publishCopyOptions } from './publish/publish-core.cjs';

type Actor = {userId: string; email?: string | null; emailConfirmedAt?: string | null; whatsappVerified: boolean; userClient: NonNullable<ReturnType<typeof createUserSupabaseClient>>};
type Resolve = (req: Request) => Promise<Actor|null>;
type DB = Pick<Pool, 'query'|'connect'>;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const isId = (s: unknown): s is string => typeof s==='string' && uuid.test(s);
const r2Configured = () =>
  /^[a-f0-9]{32}$/.test(firstEnv('D10_R2_ACCOUNT_ID')) &&
  Boolean(firstEnv('D10_R2_ACCESS_KEY_ID')) &&
  Boolean(firstEnv('D10_R2_SECRET_ACCESS_KEY'));
const ffmpegReady = () => firstEnv('D10_FFMPEG_SERVER_TOKEN').length >= 32;
const groqKey = () => firstEnv('D10_GROQ_KEY', 'GROQ_API_KEY');
const openRouterKey = () => firstEnv('D10_OPENROUTER_KEY', 'OPENROUTER_API_KEY');
const openAiEmbedKey = () => firstEnv('D10_KNOW03_OPENAI_KEY', 'OPENAI_API_KEY');
const stripeTestSecret = () => firstEnv('D10_STRIPE_TEST_SECRET_KEY', 'STRIPE_SECRET_KEY');
const stripeWebhookSecret = () => firstEnv('D10_STRIPE_TEST_WEBHOOK_SECRET', 'STRIPE_WEBHOOK_SECRET');
const brandReady = () => r2Configured() && ffmpegReady();
const cardsReady = () => brandReady();
const voiceReady = () => r2Configured() && ffmpegReady() && Boolean(openRouterKey()) && (configuredVoices().es.length > 0 || configuredVoices().en.length > 0);
const speechReady = () => Boolean(openRouterKey());
const publishReady = () => r2Configured() && ffmpegReady() && Boolean(groqKey() && openRouterKey());
const pub02Ready = () => process.env.D10_PUB02_PREVIEW === '1' || (Boolean(firstEnv('D10_PUB02_READONLY_DATABASE_URL')) && r2Configured() && ffmpegReady());
const ok = (res: Response, data: unknown, status=200) => res.status(status).json({ok:true,data});
const reject = (res: Response, status: number, code: string) => res.status(status).json({ok:false,error:{code,message: ({
  DISABLED:'Integración privada no configurada en el servidor.', DENIED:'Acceso no autorizado.', INVALID_INPUT:'Solicitud inválida.',
  UNAVAILABLE:'Servicio privado no disponible.', RATE_LIMITED:'Intenta más tarde.', CONFLICT:'La operación requiere revisión.'
} as Record<string,string>)[code] || 'No se pudo completar la solicitud.'}});
class Boundary extends Error { constructor(readonly status: number, readonly code: string){super(code)} }
function need(value: unknown, status=400, code='INVALID_INPUT'): asserts value {if(!value)throw new Boundary(status,code)}
const only = (body: unknown, keys: string[]) => {
  need(body && typeof body==='object' && !Array.isArray(body));
  need(Object.keys(body).every(k=>keys.includes(k)));
  return body as Record<string,any>;
};
const text = (x:unknown,limit:number) => {need(typeof x==='string' && x.trim().length>0 && x.trim().length<=limit && !/\p{Cc}/u.test(x));return x.trim()};
const exact = (a:unknown,b:string) => typeof a==='string' && b.length>=32 && timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
let pool: Pool|undefined;
function getDb(): Pool {
  const dsn = firstEnv('D10_INTEGRATION_DATABASE_URL');
  need(dsn,503,'UNAVAILABLE');
  // A dedicated least-privilege database credential, kept exclusively on the server.
  pool ||= createIntegrationPool(dsn);
  return pool;
}
async function tx<T>(db:DB, fn:(client:PoolClient)=>Promise<T>):Promise<T>{
  const c=await db.connect();
  try {await c.query('BEGIN'); const result=await fn(c);await c.query('COMMIT');return result}
  catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}
  finally{c.release()}
}
async function requireActor(resolve:Resolve, req:Request) {
  const a=await resolve(req);need(a,403,'DENIED');
  need(checkRateLimit('integration:'+a.userId,60,60000),429,'RATE_LIMITED');
  return a;
}
async function requireSuperAdminActor(resolve:Resolve, req:Request) {
  const a=await requireActor(resolve,req);
  const superadmin = await isSuperAdminUser({
    userId: a.userId,
    email: a.email ?? null,
    emailConfirmedAt: a.emailConfirmedAt ?? null,
  });
  need(superadmin,403,'DENIED');
  return a;
}
// Same trusted profile and retrieval contract for web and WhatsApp. No caller-provided filters.
export async function readRagFilters(db:Pick<DB,'query'>, actorId:string) {
  const {rows}=await db.query(`
    WITH authorized_actor AS (
      SELECT DISTINCT actor_id FROM private.d10_preview_scope WHERE actor_id=$1 AND enabled
    )
    SELECT a.actor_id, ep.id AS profile_id, r.criterion_id,r.importance,r.comparison,r.desired_value,c.value_type,c.active,
      coalesce((SELECT granted FROM private.user_consents u WHERE u.user_id=$1 AND u.purpose='personalization'
        ORDER BY recorded_at DESC,id DESC LIMIT 1),false) AS consent
    FROM authorized_actor a LEFT JOIN private.experience_profiles ep ON ep.user_id=a.actor_id
      LEFT JOIN private.user_requirements r ON r.profile_id=ep.id
      LEFT JOIN accessibility.criteria c ON c.id=r.criterion_id ORDER BY ep.id LIMIT 52`,[actorId]);
  // A missing authorized scope must not be confused with a user who has no profile.
  need(rows.length>0 && rows.every(r=>r.actor_id===actorId),403,'DENIED');
  const profiles=new Set(rows.map(r=>r.profile_id).filter(Boolean));
  // Multiple profiles need a trusted selection mechanism. Never silently drop a required criterion.
  need(profiles.size<=1 && rows.length<=50,409,'CONFLICT');
  const requirements=rows.filter(r=>r.criterion_id!=null);
  if(requirements.length) need(rows.every(r=>r.consent===true),403,'DENIED');
  for(const r of requirements) {
    need(r.active===true && ['boolean','number','text','enum'].includes(r.value_type),409,'CONFLICT');
    need((r.value_type==='boolean'&&typeof r.desired_value==='boolean')||
      (r.value_type==='number'&&typeof r.desired_value==='number')||
      (['text','enum'].includes(r.value_type)&&typeof r.desired_value==='string'),409,'CONFLICT');
  }
  return {requirements:requirements.map(({criterion_id,importance,comparison,desired_value})=>({criterion_id,importance,comparison,desired_value})),strictAccessibility:true};
}
export async function readUserRagFilters(db:Pick<DB,'query'>, actorId:string) {
  const {rows}=await db.query(`
    SELECT $1::uuid AS actor_id, ep.id AS profile_id, r.criterion_id,r.importance,r.comparison,r.desired_value,c.value_type,c.active,
      coalesce((SELECT granted FROM private.user_consents u WHERE u.user_id=$1 AND u.purpose='personalization'
        ORDER BY recorded_at DESC,id DESC LIMIT 1),false) AS consent
    FROM (SELECT $1::uuid AS actor_id) a LEFT JOIN private.experience_profiles ep ON ep.user_id=a.actor_id
      LEFT JOIN private.user_requirements r ON r.profile_id=ep.id
      LEFT JOIN accessibility.criteria c ON c.id=r.criterion_id ORDER BY ep.id LIMIT 52`,[actorId]);
  const profiles=new Set(rows.map(r=>r.profile_id).filter(Boolean));
  need(profiles.size<=1 && rows.length<=50,409,'CONFLICT');
  const requirements=rows.filter(r=>r.criterion_id!=null);
  if(requirements.length) need(rows.every(r=>r.consent===true),403,'DENIED');
  for(const r of requirements) {
    need(r.active===true && ['boolean','number','text','enum'].includes(r.value_type),409,'CONFLICT');
    need((r.value_type==='boolean'&&typeof r.desired_value==='boolean')||
      (r.value_type==='number'&&typeof r.desired_value==='number')||
      (['text','enum'].includes(r.value_type)&&typeof r.desired_value==='string'),409,'CONFLICT');
  }
  return {requirements:requirements.map(({criterion_id,importance,comparison,desired_value})=>({criterion_id,importance,comparison,desired_value})),strictAccessibility:true};
}
export async function discover(db:Pick<DB,'query'>, actorId:string, channel:'web'|'whatsapp', body:unknown, client=getSupabaseAdmin()){
  need(client,503,'UNAVAILABLE');
  return retrieveD10({
    ...know04Port(client),
    async resolveIdentity(){return {actorId,channel}},
    async authorizeQuery(identity){
      if(!isId(identity.actorId))return null;
      const allowSemantic = Boolean(openAiEmbedKey());
      try {
        return {filters:await readRagFilters(db,actorId),limit:channel==='whatsapp'?3:8,allowSemantic};
      } catch (e) {
        if (channel==='web' && e instanceof Boundary && e.status===403 && e.code==='DENIED') {
          return {filters:await readUserRagFilters(db,actorId),limit:8,allowSemantic};
        }
        throw e;
      }
    },
    ...(openAiEmbedKey()?{embedQuery:async(q:string)=> (await embedBatch([q]))[0]}:{}),
  },null,body);
}
async function rpc(name:string,args:Record<string,unknown>){
  const admin=getSupabaseAdmin();need(admin,503,'UNAVAILABLE');
  const r=await admin.rpc(name,args);need(!r.error,502,'UNAVAILABLE');return r.data;
}
function stripeClient(){
  const key=stripeTestSecret();
  need(key.startsWith('sk_test_')||key.startsWith('rk_test_'),503,'UNAVAILABLE');
  return new Stripe(key,{maxNetworkRetries:0,timeout:8000});
}
export const insertStripeEvent = async (receive:typeof rpc,e:any) => {
  const outcome=await receive('d10_preview_stripe_receive',{p_event_id:e.external_event_id,p_event_type:e.event_type,p_object_id:e.payload.objectId});
  need(outcome==='stored'||outcome==='duplicate',502,'UNAVAILABLE');
  return outcome;
};
// Webhooks must be mounted before express.json; signature is over the original bytes.
export function createProviderWebhookRouter() {
  const router=express.Router();
  router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next()});
  router.get('/meta',(req,res)=>{
    const verifyToken = firstEnv('D10_META_VERIFY_TOKEN');
    if(!verifyToken || !firstEnv('D10_META_APP_SECRET')){reject(res,404,'DISABLED');return}
    if(req.query['hub.mode']!=='subscribe'||!exact(req.query['hub.verify_token'],verifyToken)||
       typeof req.query['hub.challenge']!=='string'||!/^[0-9]{1,100}$/.test(req.query['hub.challenge'])){reject(res,403,'DENIED');return}
    res.type('text/plain').send(req.query['hub.challenge']);
  });
  const raw=express.raw({type:'application/json',limit:'512kb',inflate:false});
  router.post('/meta',raw,async(req,res)=>{
    try {
      const appSecret = firstEnv('D10_META_APP_SECRET');
      need(appSecret && firstEnv('D10_META_PHONE_ID') && firstEnv('D10_META_WABA_ID'),404,'DISABLED');
      let events;
      try{events=metaMessages(req.body,req.get('X-Hub-Signature-256'),{appSecret,phoneId:process.env.D10_META_PHONE_ID,wabaId:process.env.D10_META_WABA_ID})}
      catch{throw new Boundary(403,'DENIED')}
      for(const event of events){
        if(event.kind==='auth') {
          // Existing confirmation RPC atomically deduplicates by inbound event and token,
          // matches the normalized phone and enforces expiry. No outgoing message.
          await rpc('confirm_whatsapp_challenge',event.args);
        } else if(firstEnv('D10_INTEGRATION_DATABASE_URL')) {
          const actorId=await rpc('resolve_verified_phone',{p_phone:event.sender});
          if(!isId(actorId))continue;
          const db=getDb();
          if(!checkRateLimit('meta-rag:'+actorId,30,60000))throw new Boundary(429,'RATE_LIMITED');
          const cards=await discover(db,actorId,'whatsapp',{query:event.query});
          await rpc('d10_preview_meta_receive',{p_event_hash:hash(event.eventId),p_result_count:cards.length});
        }
      }
      res.status(200).send('EVENT_RECEIVED');
    }catch(e){handleError(res,e)}
  });
  router.post('/stripe',raw,async(req,res)=>{
    try {
      const webhookSecret = stripeWebhookSecret();
      need(stripeTestSecret() && webhookSecret,404,'DISABLED');
      const stripe=stripeClient();
      let outcome;
      try {
        outcome=await stripePreview(req.body,req.get('Stripe-Signature'),{
          stripe,webhookSecret,
          inbox:{putOnce:(e:any)=>insertStripeEvent(rpc,e)}
        });
      } catch(e) {
        if(e instanceof Stripe.errors.StripeSignatureVerificationError || (e instanceof Error && ['TEST_ONLY','PAYLOAD','CONFIG'].includes(e.message)))throw new Boundary(400,'INVALID_INPUT');
        throw e;
      }
      ok(res,{received:true,status:outcome});
    }catch(e){handleError(res,e)}
  });
  router.use((err:unknown,_req:Request,res:Response,_next:express.NextFunction)=>{reject(res,400,'INVALID_INPUT')});
  return router;
}
function handleError(res:Response,error:unknown){
  if(error instanceof Boundary){reject(res,error.status,error.code);return}
  if(error instanceof RagBoundaryError){reject(res,error.code==='DENIED'?403:error.code==='INVALID_INPUT'?400:502,error.code);return}
  reject(res,503,'UNAVAILABLE');
}
const route = (fn:(req:Request,res:Response)=>Promise<unknown>) => async(req:Request,res:Response)=>{try{await fn(req,res)}catch(e){handleError(res,e)}};
async function businessSnapshot(actor:Actor){
  const views={organizations:'my_organizations',subscriptions:'my_subscription',usage:'my_usage',jobs:'my_processing_jobs',content:'my_content',media:'my_media',scripts:'my_scripts',plans:'public_plans'} as const;
  const out:Record<string,unknown>={};
  for(const [name,view] of Object.entries(views)){
    const r=await actor.userClient.from(view).select('*').limit(100);
    need(!r.error,503,'UNAVAILABLE');out[name]=r.data||[];
  }
  return out;
}
async function member(db:Pick<DB,'query'>,actorId:string,orgId:string,roles:string[]){
  const r=await db.query(`SELECT o.id,o.tenant_kind FROM core.organizations o JOIN core.organization_members m ON m.organization_id=o.id
    WHERE o.id=$1 AND m.user_id=$2 AND m.status='active' AND o.status='active' AND m.role=ANY($3::text[])`,[orgId,actorId,roles]);
  need(r.rowCount===1,403,'DENIED');return r.rows[0];
}
export async function scopedContent(db:Pick<DB,'query'>, actorId:string, orgId:string, contentId:string, feature:string) {
  await member(db,actorId,orgId,['owner','admin','editor']);
  const q=await db.query(`SELECT c.id,c.place_id,c.title,c.description,p.code AS plan_code
    FROM content.content_items c JOIN core.organizations o ON o.id=c.organization_id
    JOIN commerce.plans p ON p.id=coalesce((SELECT s.plan_id FROM commerce.subscriptions s
      WHERE s.organization_id=o.id AND s.provider='stripe' AND s.status='active' AND now()>=s.period_start AND now()<s.period_end),
      (SELECT id FROM commerce.plans WHERE code=CASE WHEN o.tenant_kind='personal' THEN 'personal_free' ELSE 'free' END))
    WHERE c.id=$1 AND c.organization_id=$2 AND c.status='draft' AND c.visibility='private' AND c.rights_status='authorized'
      AND p.available AND EXISTS(SELECT 1 FROM commerce.entitlements e WHERE e.plan_id=p.id AND e.feature_code=$3 AND e.enabled)
      AND coalesce((SELECT cp.granted FROM content.content_permissions cp WHERE cp.content_id=c.id AND cp.purpose='processing'
          ORDER BY recorded_at DESC,id DESC LIMIT 1),false)`,[contentId,orgId,feature]);
  need(q.rowCount===1,403,'DENIED');return q.rows[0];
}
// Private preview capacity is explicit per authorized actor/organization.
// A configured plan limit can restrict, but never expand, the preview allocation.
export async function requireVideoStorageCapacity(db:Pick<DB,'query'>,actorId:string,orgId:string,plan:string):Promise<bigint>{
  const q=await db.query(`SELECT s.video_storage_limit_bytes AS preview_quantity,
    l.quantity AS plan_quantity, l.plan_id IS NOT NULL AS plan_limit_present
    FROM private.d10_preview_scope s
    JOIN commerce.plans p ON p.code=$3 AND p.available
    LEFT JOIN commerce.plan_limits l ON l.plan_id=p.id AND l.resource_code='video_storage_bytes'
    WHERE s.actor_id=$1 AND s.organization_id=$2 AND s.enabled`,[actorId,orgId,plan]);
  const row=q.rows[0], raw=String(row?.preview_quantity);
  need(q.rowCount===1&&/^\d+$/.test(raw)&&BigInt(raw)>0n,503,'UNAVAILABLE');
  const preview=BigInt(raw);
  if(row.plan_limit_present===false)return preview;
  const planRaw=String(row.plan_quantity);
  need(row.plan_limit_present===true&&/^\d+$/.test(planRaw)&&BigInt(planRaw)>0n,503,'UNAVAILABLE');
  const limit=BigInt(planRaw);
  return limit<preview?limit:preview;
}
export function parseSpeechBrief(body:unknown){
  const b=only(body,['organizationId','contentId','requestId','language','idea','objective','audience','tone','durationLimit']);
  need(isId(b.organizationId)&&isId(b.contentId)&&isId(b.requestId));
  const optional=(value:unknown,max:number)=>{
    if(value==null)return '';
    need(typeof value==='string'&&value.length<=max);
    const clean=value.replace(/[\r\n\t]+/g,' ').trim();
    need(!/\p{Cc}/u.test(clean));return clean;
  };
  const objective=optional(b.objective,300),idea=optional(b.idea,2000)||objective;
  need(idea.length>0);
  const language=b.language??'es',durationLimit=b.durationLimit??60;
  need(['es','en'].includes(language)&&Number.isInteger(durationLimit)&&durationLimit>=1&&durationLimit<=120);
  return {organizationId:b.organizationId,contentId:b.contentId,payload:{requestId:b.requestId,language,idea,objective,audience:optional(b.audience,300),tone:optional(b.tone,300),durationLimit}};
}
function adminInput(body:unknown) {
  const b=only(body,['requestId','youtubeUrl','city']);need(isId(b.requestId));
  let url:URL;try{url=new URL(text(b.youtubeUrl,500))}catch{throw new Boundary(400,'INVALID_INPUT')}
  need(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&['www.youtube.com','youtube.com','m.youtube.com','youtu.be'].includes(url.hostname));
  const id=url.hostname==='youtu.be'?url.pathname.slice(1):url.pathname.startsWith('/shorts/')?url.pathname.slice(8):url.searchParams.get('v');
  need(typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id));
  return {requestId:b.requestId,youtubeId:id,youtubeUrl:'https://www.youtube.com/shorts/'+id,city:text(b.city,120)};
}
async function addJob(db:DB,actorId:string,kind:'admin_import'|'speech'|'publish',payload:any,organizationId:string|null,contentId:string|null,amounts?:Record<string,number>){
  const key=hash(JSON.stringify([kind,payload,organizationId,contentId]));
  if(amounts&&organizationId&&contentId){
    // Service-only transaction reuses the established global quota and org locks.
    // The restricted database login never reads other organizations' usage records.
    const rpcArgs={p_actor:actorId,p_org:organizationId,p_content:contentId,p_request:payload.requestId,p_hash:key,p_payload:payload};
    const result=await rpc(kind==='publish'&&payload.narrations?'d10_preview_enqueue_reviewed_voice':kind==='publish'&&payload.brandCards?'d10_preview_enqueue_brand_cards':kind==='publish'&&payload.logoAssetId?'d10_preview_enqueue_logo':'d10_preview_enqueue_metered',payload.narrations?rpcArgs:{...rpcArgs,p_action:kind});
    need(isId(result?.jobId)&&['queued','running','review_required','failed','uncertain'].includes(result?.status),502,'UNAVAILABLE');
    return {jobId:result.jobId,status:result.status};
  }
  need(kind==='admin_import'&&organizationId===null&&contentId===null&&!amounts,400,'INVALID_INPUT');
  return tx(db,async c=>{
    const insert=await c.query(`INSERT INTO private.d10_preview_jobs(actor_id,organization_id,content_id,action,request_id,request_hash,payload)
      VALUES($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT(actor_id,request_id) DO NOTHING RETURNING id,status,request_hash`,
      [actorId,organizationId,contentId,kind,payload.requestId,key,JSON.stringify(payload)]);
    if(!insert.rowCount){
      const old=await c.query('SELECT id,status,request_hash FROM private.d10_preview_jobs WHERE actor_id=$1 AND request_id=$2',[actorId,payload.requestId]);
      need(old.rows[0]?.request_hash===key,409,'CONFLICT');return {jobId:old.rows[0].id,status:old.rows[0].status};
    }
    const job=insert.rows[0];
    return {jobId:job.id,status:job.status};
  });
}
async function embedBatch(input:string[]){
  const key=openAiEmbedKey();
  need(key,503,'DISABLED');
  const reply=await fetch('https://api.openai.com/v1/embeddings',{method:'POST',redirect:'error',signal:AbortSignal.timeout(18000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:RAG_MODEL,dimensions:RAG_DIMENSIONS,input})});
  need(reply.ok,502,'UNAVAILABLE');
  const data=await reply.json();need(data.model===RAG_MODEL&&Array.isArray(data.data)&&data.data.length===input.length,502,'UNAVAILABLE');
  const byIndex=new Map(data.data.map((v:any)=>[v.index,v.embedding]));
  return input.map((_,i)=>{const v=byIndex.get(i);need(Array.isArray(v)&&v.length===RAG_DIMENSIONS&&v.every(x=>typeof x==='number'&&Number.isFinite(x))&&v.some(x=>x!==0),502,'UNAVAILABLE');return v});
}
export function createIntegrationRouter(resolve:Resolve){
  const router=express.Router();
  router.get('/capabilities',route(async(req,res)=>{
    const a=await resolve(req);
    const dbConfigured=Boolean(firstEnv('D10_INTEGRATION_DATABASE_URL'));
    const enabled=Boolean(a);
    const isAdmin=a?await isSuperAdminUser({userId:a.userId,email:a.email??null,emailConfirmedAt:a.emailConfirmedAt??null}):false;
    ok(res,{
      contractVersion:1,
      privatePreview:enabled && dbConfigured,
      rag:enabled && dbConfigured,
      business:enabled,
      knowledge:enabled && isAdmin && Boolean(openAiEmbedKey()),
      stripeTest:enabled && (stripeTestSecret().startsWith('sk_test_') || stripeTestSecret().startsWith('rk_test_')),
      adminImport:enabled && isAdmin,
      speechQueue:enabled && dbConfigured && speechReady(),
      publishQueue:enabled && dbConfigured && publishReady(),
      brandLogo:enabled && dbConfigured && brandReady(),
      brandCards:enabled && dbConfigured && cardsReady(),
      voiceQueue:enabled && dbConfigured && voiceReady(),
      voices:enabled && voiceReady()?configuredVoices():{es:[],en:[]},
      pub02Upload:enabled && pub02Ready(),
    });
  }));
  router.post('/discover',route(async(req,res)=>{
    const a=await requireActor(resolve,req);
    const cards=await discover(getDb(),a.userId,'web',req.body);
    ok(res,{cards,mode:openAiEmbedKey()?'hybrid':'lexical'});
  }));
  router.get('/business',route(async(req,res)=>{const a=await requireActor(resolve,req);ok(res,await businessSnapshot(a));}));
  router.post('/admin/imports',route(async(req,res)=>{
    const a=await requireSuperAdminActor(resolve,req);
    ok(res,await addJob(getDb(),a.userId,'admin_import',adminInput(req.body),null,null),202);
  }));
  router.post('/speech/jobs',route(async(req,res)=>{
    const a=await requireActor(resolve,req);need(speechReady(),503,'DISABLED');
    const {organizationId,contentId,payload}=parseSpeechBrief(req.body);
    const db=getDb(),scope=await scopedContent(db,a.userId,organizationId,contentId,'d10_speech');
    need(payload.durationLimit<=(['free','personal_free'].includes(scope.plan_code)?60:120),400,'INVALID_INPUT');
    ok(res,await addJob(db,a.userId,'speech',payload,organizationId,contentId,{scripts:1}),202);
  }));
  router.post('/branding/:organizationId/:contentId/:uploadId/logo',express.raw({type:'application/octet-stream',limit:LOGO_MAX,inflate:false}),route(async(req,res)=>{
    const a=await requireActor(resolve,req);need(brandReady(),503,'DISABLED');
    const {organizationId,contentId,uploadId}=req.params;
    need(isId(organizationId)&&isId(contentId)&&isId(uploadId)&&req.query.rights==='1'&&Buffer.isBuffer(req.body)&&req.body.length>0&&req.body.length<=LOGO_MAX);
    const db=getDb(), scope=await scopedContent(db,a.userId,organizationId,contentId,'video_branding');
    need(!['free','personal_free'].includes(scope.plan_code),403,'DENIED');
    await scopedContent(db,a.userId,organizationId,contentId,'video_processing');
    await requireVideoStorageCapacity(db,a.userId,organizationId,scope.plan_code);
    const data:Buffer=req.body;
    const media=createPrivateMedia({token:firstEnv('D10_FFMPEG_SERVER_TOKEN')});
    const meta=await media.inspectLogo(data);
    const args={p_actor:a.userId,p_org:organizationId,p_content:contentId,p_upload:uploadId,p_sha:meta.sha256,p_bytes:meta.bytes,p_width:meta.width,p_height:meta.height};
    const key=logoKey(organizationId,contentId,uploadId,meta.sha256);
    const reserved=await rpc('d10_preview_brand_reserve',args);
    need(reserved?.assetId===uploadId&&reserved?.storagePath===key,502,'UNAVAILABLE');
    const account=process.env.D10_R2_ACCOUNT_ID!;
    const r2=new AwsClient({accessKeyId:process.env.D10_R2_ACCESS_KEY_ID!,secretAccessKey:process.env.D10_R2_SECRET_ACCESS_KEY!,region:'auto',service:'s3',retries:0});
    const url=new URL('https://'+account+'.r2.cloudflarestorage.com/'+key);
    const storage={
      get:async(k:string,max:number)=>{need(k===key);return boundedResponse(await r2.fetch(url,{redirect:'error',signal:AbortSignal.timeout(40000)}),max)},
      put:async(k:string,bytes:Buffer)=>{need(k===key);const r=await r2.fetch(url,{method:'PUT',aws:{allHeaders:true},headers:{'If-None-Match':'*','Content-Type':'image/png'},body:new Uint8Array(bytes),redirect:'error',signal:AbortSignal.timeout(40000)});need(r.ok||r.status===412,502,'UNAVAILABLE');await r.body?.cancel();}
    };
    await putVerifiedLogo(storage,{org:organizationId,content:contentId,asset:uploadId,sha256:meta.sha256,key,bytes:meta.bytes},data);
    const finished=await rpc('d10_preview_brand_complete',args);
    need(finished?.assetId===uploadId&&finished?.status==='ready',502,'UNAVAILABLE');
    ok(res,{assetId:uploadId,sha256:meta.sha256,status:'ready'});
  }));
  router.post('/publish/jobs',route(async(req,res)=>{
    const a=await requireActor(resolve,req);need(publishReady(),503,'DISABLED');
    const b=only(req.body,['organizationId','contentId','originalAssetId','requestId','variants','commercial','voiceSource','logoAssetId','logoSha256','brandCards','brandTextConfirmed','narrations','narrationConfirmed']);
    need(isId(b.organizationId)&&isId(b.contentId)&&isId(b.originalAssetId)&&isId(b.requestId));
    const db=getDb(), scope=await scopedContent(db,a.userId,b.organizationId,b.contentId,'video_processing');
    const media=await db.query(`SELECT duration_seconds FROM content.media_assets WHERE id=$1 AND content_id=$2 AND asset_role='original' AND hosting_provider='r2' AND deleted_at IS NULL AND visibility='private'`,[b.originalAssetId,b.contentId]);
    need(media.rowCount===1,403,'DENIED');
    const hasLogo=b.logoAssetId!==undefined||b.logoSha256!==undefined;
    need(Array.isArray(b.variants)&&b.variants.length>=1&&b.variants.length<=2&&b.variants.every((v:any)=>
      v && Object.keys(v).every(k=>['language','subtitles','voiceover','logo','cover','endScreen','burnIn','audioMode'].includes(k))&&v.subtitles===true&&typeof v.voiceover==='boolean'&&v.logo===hasLogo&&typeof v.cover==='boolean'&&typeof v.endScreen==='boolean'&&v.burnIn===true&&(v.voiceover?['replace','duck'].includes(v.audioMode):v.audioMode==='original')));
    let brandCards;
    try{brandCards=parseBrandCards(b.variants,b.brandCards,b.brandTextConfirmed);}catch{throw new Boundary(400,'INVALID_INPUT')}
    if(hasLogo||brandCards){
      need(brandCards?cardsReady():brandReady(),503,'DISABLED');
      if(hasLogo)need(isId(b.logoAssetId)&&typeof b.logoSha256==='string'&&/^[a-f0-9]{64}$/.test(b.logoSha256));
      await scopedContent(db,a.userId,b.organizationId,b.contentId,'video_branding');
      need(!['free','personal_free'].includes(scope.plan_code),403,'DENIED');
      need(!b.variants.some((v:any)=>v.endScreen)||Number(media.rows[0].duration_seconds)>=3,400,'INVALID_INPUT');
    }
    const voiceRequested=b.variants.some((v:any)=>v.voiceover);
    let narrations;
    if(voiceRequested){
      need(voiceReady(),503,'DISABLED');
      await scopedContent(db,a.userId,b.organizationId,b.contentId,'voiceover');
      need(!['free','personal_free'].includes(scope.plan_code),403,'DENIED');
    }
    try{narrations=parseNarrations({variants:b.variants,raw:b.narrations,confirmed:b.narrationConfirmed,voiceSource:b.voiceSource,voices:configuredVoices(),ms:Math.round(Number(media.rows[0].duration_seconds)*1000),requestId:b.requestId,organizationId:b.organizationId});}
    catch{throw new Boundary(400,'INVALID_INPUT')}
    need(b.commercial!=null);
    const commercial=publishCopyOptions(b.commercial);
    planPublish({plan:scope.plan_code,durationSeconds:Number(media.rows[0].duration_seconds),hasAudio:true,variants:b.variants,commercial,voiceSource:narrations?'custom':null});
    await requireVideoStorageCapacity(db,a.userId,b.organizationId,scope.plan_code);
    const payload={requestId:b.requestId,originalAssetId:b.originalAssetId,variants:b.variants,...(hasLogo?{logoAssetId:b.logoAssetId,logoSha256:b.logoSha256}:{}),...(brandCards?{brandCards,brandTextConfirmed:true}:{}),...(narrations?{narrations,narrationConfirmed:true,voiceSource:'custom'}:{}),...(Object.values(commercial).some(Boolean)?{commercial}:{})};
    ok(res,await addJob(db,a.userId,'publish',payload,b.organizationId,b.contentId,{processed_pieces:b.variants.length}),202);
  }));
  router.get('/jobs/:id',route(async(req,res)=>{
    const a=await requireActor(resolve,req);need(isId(req.params.id));
    const q=await getDb().query('SELECT id,organization_id,content_id,action,status,result FROM private.d10_preview_jobs WHERE id=$1 AND actor_id=$2',[req.params.id,a.userId]);
    need(q.rowCount===1,404,'DENIED');const job=q.rows[0];
    if(job.organization_id)await member(getDb(),a.userId,job.organization_id,['owner','admin','editor']);
    if(job.result?.phase==='voice_alignment_review')await scopedContent(getDb(),a.userId,job.organization_id,job.content_id,'voiceover');
    ok(res,{jobId:job.id,action:job.action,status:job.status,result:job.status==='review_required'?job.result:null});
  }));
  router.post('/jobs/:id/approve-narration',route(async(req,res)=>{
    const a=await requireActor(resolve,req);need(voiceReady(),503,'DISABLED');
    const jobId=req.params.id,b=only(req.body,['reviewHash','confirmed']);
    need(isId(jobId)&&typeof b.reviewHash==='string'&&/^[a-f0-9]{64}$/.test(b.reviewHash)&&b.confirmed===true);
    const result=await rpc('d10_preview_approve_voice_review',{p_actor:a.userId,p_job:jobId,p_review_hash:b.reviewHash});
    need(result?.jobId===jobId&&['queued','running','review_required'].includes(result?.status),409,'CONFLICT');
    ok(res,result,202);
  }));
  router.get('/jobs/:id/voices/:assetId',route(async(req,res)=>{
    const a=await requireActor(resolve,req);need(voiceReady(),503,'DISABLED');
    const jobId=req.params.id,assetId=req.params.assetId;need(isId(jobId)&&isId(assetId));
    const meta=await rpc('d10_preview_read_voice_review',{p_actor:a.userId,p_job:jobId,p_asset:assetId});
    need(meta&&isId(meta.organizationId)&&isId(meta.contentId)&&meta.assetId===assetId&&typeof meta.sha256==='string'&&/^[a-f0-9]{64}$/.test(meta.sha256)&&Number.isSafeInteger(meta.bytes)&&meta.bytes>44&&meta.bytes<=MAX_WAV,404,'DENIED');
    const key=voiceKey(meta.organizationId,meta.contentId,assetId);need(meta.storagePath===key,404,'DENIED');
    const r2=new AwsClient({accessKeyId:process.env.D10_R2_ACCESS_KEY_ID!,secretAccessKey:process.env.D10_R2_SECRET_ACCESS_KEY!,region:'auto',service:'s3',retries:0});
    const data=await boundedResponse(await r2.fetch(new URL('https://'+process.env.D10_R2_ACCOUNT_ID+'.r2.cloudflarestorage.com/'+key),{redirect:'error',signal:AbortSignal.timeout(25000)}),MAX_WAV);
    need(data.length===meta.bytes&&createHash('sha256').update(data).digest('hex')===meta.sha256&&data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WAVE',502,'UNAVAILABLE');
    res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.type('audio/wav').send(data);
  }));
  router.get('/jobs/:id/covers/:assetId',route(async(req,res)=>{
    const a=await requireActor(resolve,req);need(cardsReady(),503,'DISABLED');
    const jobId=req.params.id,assetId=req.params.assetId;need(isId(jobId)&&isId(assetId));
    const meta=await rpc('d10_preview_read_cover',{p_actor:a.userId,p_job:jobId,p_asset:assetId});
    need(meta&&isId(meta.organizationId)&&isId(meta.contentId)&&meta.assetId===assetId&&typeof meta.sha256==='string'&&/^[a-f0-9]{64}$/.test(meta.sha256)&&Number.isSafeInteger(meta.bytes)&&meta.bytes>0&&meta.bytes<=MAX_COVER,404,'DENIED');
    const key=coverKey(meta.organizationId,meta.contentId,assetId);need(meta.storagePath===key,404,'DENIED');
    const r2=new AwsClient({accessKeyId:process.env.D10_R2_ACCESS_KEY_ID!,secretAccessKey:process.env.D10_R2_SECRET_ACCESS_KEY!,region:'auto',service:'s3',retries:0});
    const data=await boundedResponse(await r2.fetch(new URL('https://'+process.env.D10_R2_ACCOUNT_ID+'.r2.cloudflarestorage.com/'+key),{redirect:'error',signal:AbortSignal.timeout(25000)}),MAX_COVER);
    need(data.length===meta.bytes&&createHash('sha256').update(data).digest('hex')===meta.sha256,502,'UNAVAILABLE');
    jpegDimensions(data);
    res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.type('image/jpeg').send(data);
  }));
  router.post('/knowledge/prepare',route(async(req,res)=>{
    await requireSuperAdminActor(resolve,req);
    need(openAiEmbedKey(),503,'DISABLED');
    const b=only(req.body,['sourceId','title','chunks']);need(isId(b.sourceId));
    const title=text(b.title,300);need(Array.isArray(b.chunks)&&b.chunks.length>=1&&b.chunks.length<=300);
    const j=await rpc('know03_prepare',{p_source:b.sourceId,p_title:title,p_chunks:b.chunks});
    need(j&&typeof j.status==='string'&&isId(j.documentId),502,'UNAVAILABLE');
    if(j.status!=='claimed'){need(['ready_draft','busy','already_active'].includes(j.status),502,'UNAVAILABLE');ok(res,{status:j.status,documentId:j.documentId,contentHash:j.contentHash});return}
    need(isId(j.leaseId)&&j.model===RAG_MODEL&&j.dimensions===RAG_DIMENSIONS&&Array.isArray(j.batch)&&j.batch.length>0&&j.batch.length<=16,502,'UNAVAILABLE');
    need(j.batch.every((c:any)=>isId(c.chunkId)&&typeof c.body==='string'&&Buffer.byteLength(c.body)<=1800),502,'UNAVAILABLE');
    const vectors=await embedBatch(j.batch.map((c:any)=>c.body));
    const stored=await rpc('know03_store',{p_source:b.sourceId,p_document:j.documentId,p_lease:j.leaseId,p_vectors:j.batch.map((c:any,i:number)=>({chunkId:c.chunkId,embedding:vectors[i]}))});
    need(stored?.status==='stored_draft'&&stored.documentId===j.documentId,502,'UNAVAILABLE');
    ok(res,{status:stored.status,documentId:j.documentId,contentHash:j.contentHash,stored:stored.stored});
  }));
  router.post('/knowledge/activate',route(async(req,res)=>{
    await requireSuperAdminActor(resolve,req);
    const b=parseEditorialActivation(req.body);
    await tx(getDb(),async c=>{
      await c.query('SELECT api.know03_check_source($1)',[b.sourceId]);
      const rows=await c.query(`SELECT id,status,content_hash FROM knowledge.documents WHERE source_id=$1 ORDER BY version DESC LIMIT 1 FOR UPDATE`,[b.sourceId]);
      const d=rows.rows[0];need(d?.id===b.documentId&&d.content_hash===b.contentHash&&['draft','active'].includes(d.status),409,'CONFLICT');
      const count=await c.query(`SELECT count(*)::int AS total,count(*) FILTER(WHERE embedding IS NOT NULL AND embedding_model=$2)::int AS ready FROM knowledge.chunks WHERE document_id=$1`,[b.documentId,RAG_MODEL]);
      need(count.rows[0].total>0&&count.rows[0].ready===count.rows[0].total,409,'CONFLICT');
      if(d.status==='active')return;
      await c.query(`UPDATE knowledge.documents SET status='superseded' WHERE source_id=$1 AND status='active'`,[b.sourceId]);
      await c.query(`UPDATE knowledge.documents SET status='active' WHERE id=$1 AND status='draft'`,[b.documentId]);
    });
    ok(res,{status:'active',documentId:b.documentId});
  }));
  router.post('/billing/checkout',route(async(req,res)=>{
    const a=await requireActor(resolve,req);need(stripeTestSecret(),503,'DISABLED');
    const b=only(req.body,['organizationId','planCode','requestId']);need(isId(b.organizationId)&&isId(b.requestId));
    const plan=text(b.planCode,40);const db=getDb();const org=await member(db,a.userId,b.organizationId,['owner','billing']);
    if(org.tenant_kind==='personal'){need(plan==='personal_premium',409,'CONFLICT');}else{need(org.tenant_kind==='business',409,'CONFLICT');}
    const existing=await db.query("SELECT 1 FROM commerce.subscriptions WHERE organization_id=$1 AND provider='stripe' AND status NOT IN ('canceled','expired')",[b.organizationId]);
    need(!existing.rowCount,409,'CONFLICT');
    const price=await db.query(`SELECT pp.id,pp.amount_minor,pp.currency,pp.interval_unit FROM commerce.plans p JOIN commerce.plan_prices pp ON pp.plan_id=p.id
      WHERE p.code=$1 AND p.available AND pp.amount_minor>0 AND pp.effective_from<=now() AND (pp.effective_until IS NULL OR pp.effective_until>now())`,[plan]);
    need(price.rowCount===1,409,'CONFLICT');
    const row=price.rows[0],map=JSON.parse(process.env.D10_STRIPE_TEST_PRICE_MAP||'{}');
    const priceId=Object.hasOwn(map,row.id)?map[row.id]:null;need(typeof priceId==='string'&&/^price_[A-Za-z0-9]+$/.test(priceId),503,'UNAVAILABLE');
    const stripe=stripeClient();const actual=await stripe.prices.retrieve(priceId);
    need(actual.livemode===false&&actual.active&&actual.unit_amount===Number(row.amount_minor)&&actual.currency.toUpperCase()===row.currency.toUpperCase()&&actual.recurring?.interval===row.interval_unit&&actual.recurring?.interval_count===1,409,'CONFLICT');
    const rawOrigin=firstEnv('D10_STRIPE_TEST_RETURN_ORIGIN','APP_URL')||'https://diezd10.com';
    const origin=new URL(rawOrigin);need(origin.protocol==='https:'&&origin.origin===origin.href.replace(/\/$/,'')&&!origin.username&&!origin.password,503,'UNAVAILABLE');
    const session=await stripe.checkout.sessions.create({mode:'subscription',line_items:[{price:priceId,quantity:1}],
      success_url:origin.origin+'/?billing=test-success',cancel_url:origin.origin+'/?billing=test-cancel',
      client_reference_id:b.organizationId,metadata:{organization_id:b.organizationId,price_id:row.id},subscription_data:{metadata:{organization_id:b.organizationId,price_id:row.id}}},
      {idempotencyKey:'d10-test:'+hash(JSON.stringify([a.userId,b.organizationId,b.requestId,row.id]))});
    need(session.livemode===false&&session.url&&new URL(session.url).protocol==='https:',502,'UNAVAILABLE');
    ok(res,{url:session.url,test:true,status:'checkout_created'});
  }));
  return router;
}

