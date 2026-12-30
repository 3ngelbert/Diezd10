// Static configuration checks only: never print values, open a connection or call a provider.
const e=process.env;
const valid=(n:string,v:(s:string)=>boolean= s=>s.trim().length>0)=>{try{return !!e[n]&&v(e[n]!)}catch{return false}};
const tls=(s:string)=>{const u=new URL(s);return ['postgres:','postgresql:'].includes(u.protocol)&&u.searchParams.get('sslmode')==='verify-full'&&!!u.username&&!!u.password};
const uuidList=(s:string)=>s.split(',').every(x=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x.trim()));
const stripeMap=(s:string)=>{const p=JSON.parse(s);return !!p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length>0&&Object.entries(p).every(([k,v])=>uuidList(k)&&typeof v==='string'&&/^price_[a-zA-Z0-9]+$/.test(v))};
type Requirements=Record<string,(s:string)=>boolean>;
const present=(...keys:string[]):Requirements=>Object.fromEntries(keys.map(k=>[k,(s:string)=>s.trim().length>0]));
const db={D10_INTEGRATION_DATABASE_URL:tls,D10_INTEGRATION_OPERATOR_IDS:uuidList};
const r2={...present('D10_R2_ACCESS_KEY_ID','D10_R2_SECRET_ACCESS_KEY'),D10_R2_ACCOUNT_ID:(s:string)=>/^[a-f0-9]{32}$/.test(s)};
const api=present('SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY');
const checks:[string,string,Requirements][]=[
 ['Gateway/RAG','D10_INTEGRATION_PREVIEW',{...db,...api}],
 ['PUB-02','D10_PUB02_PREVIEW',{...api,...r2,D10_PUB02_READONLY_DATABASE_URL:tls,D10_PUB02_OPERATOR_IDS:uuidList,D10_FFMPEG_PRIVATE_URL:s=>s==='http://diezd10_d10-ffmpeg:8000/',D10_PUB02_PRIVATE_BRIDGE_URL:s=>s==='https://diezd10_d10-pub02-proxy/d10/pub02/compress',NODE_EXTRA_CA_CERTS:s=>s==='/usr/local/share/ca-certificates/d10-pub02-root.crt',D10_PUB02_BRIDGE_TOKEN:s=>s.length>=32,...present('D10_FFMPEG_SERVER_TOKEN')}],
 ['Knowledge embeddings','D10_KNOW03_PREVIEW',{...db,...api,...present('D10_KNOW03_OPENAI_KEY')}],
 ['Admin worker','D10_ADMIN_QUEUE_PREVIEW',{...db,D10_ADMIN_PRIVATE_INVOKER_URL:s=>s==='https://diezd10-n8n.m3mwdo.easypanel.host/webhook/wf26-importar',...present('D10_ADMIN_PRIVATE_INVOKER_HEADER','D10_ADMIN_PRIVATE_INVOKER_TOKEN')}],
 ['Speech worker','D10_SPEECH_QUEUE_PREVIEW',{...db,...present('D10_OPENROUTER_KEY')}],
 ['Publish worker','D10_PUBLISH_QUEUE_PREVIEW',{...db,...r2,...present('D10_FFMPEG_SERVER_TOKEN','D10_GROQ_KEY','D10_OPENROUTER_KEY')}],
 ['Meta','D10_META_PREVIEW',{...api,...present('D10_META_VERIFY_TOKEN','D10_META_APP_SECRET'),D10_META_PHONE_ID:s=>/^\d+$/.test(s),D10_META_WABA_ID:s=>/^\d+$/.test(s)}],
 ['Meta RAG','D10_META_RAG_PREVIEW',{...db,...api}],
 ['Stripe test','D10_STRIPE_PREVIEW',{...db,...api,D10_STRIPE_TEST_SECRET_KEY:s=>/^[sr]k_test_/.test(s),D10_STRIPE_TEST_WEBHOOK_SECRET:s=>s.startsWith('whsec_'),D10_STRIPE_TEST_PRICE_MAP:stripeMap,D10_STRIPE_TEST_RETURN_ORIGIN:s=>new URL(s).origin===s&&s.startsWith('https://')}],
];
let failures=0;
for(const [name,flag,requirements] of checks){
 const missing=Object.entries(requirements).filter(([key,validator])=>!valid(key,validator)).map(([key])=>key);
 const enabled=e[flag]==='1';
 console.log(name+': '+(enabled?'enabled':'disabled')+'; '+(missing.length?'missing/invalid '+missing.join(', '):'configuration present'));
 if(enabled&&missing.length)failures++;
}
console.log('Configuration only. Network, provider credentials and deployment are not verified.');
if(failures)process.exitCode=1;
