// Server only. Inject the existing server client, never a client supplied by the browser.
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function id(x){if(typeof x!=='string'||!uuid.test(x))throw Error('INVALID_ID');return x}
function label(x){return typeof x==='string'?x.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,300):null}
function current(x){return x.valid_until==null||Date.parse(x.valid_until)>Date.now()}
export function publicCards(data){
 if(!Array.isArray(data?.places)||data.count!==data.places.length||data.count>10)throw Error('INVALID_RESULT');
 return data.places.map(p=>{
   if(!label(p.name)||!Array.isArray(p.sources)||!Array.isArray(p.facts))throw Error('INVALID_CARD');
   const sources=p.sources.filter(current).map(s=>({
     sourceId:id(s.source_id),documentId:id(s.document_id),chunkId:id(s.chunk_id),
     title:label(s.source_title),observedAt:label(s.observed_at),verification:label(s.verification_status)
   }));
   const prices=p.facts.filter(f=>current(f)&&['verified','evidence_reviewed'].includes(f.verification_status)&&
     Number.isFinite(f.item_price_mxn)&&f.item_price_mxn>=0&&label(f.fact_value?.claim?.item))
     .map(f=>({item:label(f.fact_value.claim.item),mxn:f.item_price_mxn,sourceId:id(f.source_id),documentId:id(f.document_id),observedAt:label(f.observed_at)}));
   return {placeId:id(p.placeId),name:label(p.name),address:label(p.address),
     distanceM:Number.isFinite(p.distanceM)&&p.distanceM>=0?p.distanceM:null,
     compatibility:label(p.compatibility?.result),sources,prices};
 });
}
export function know04Port(client){
 return {
   async invokeKnow04(args){
     const {data,error}=await client.schema('api').rpc('know04_hybrid',args);
     if(error||!data)throw Error('KNOW04_UNAVAILABLE');
     const strict=args.p_strict_accessibility!==false&&args.p_requirements?.some(r=>r.importance==='required');
     if(data.places.length>args.p_limit)throw Error('LIMIT');
     if(strict&&(data.strictAccessibility!==true||data.places.some(p=>p.compatibility?.result!=='compatible_evidence')))throw Error('STRICT');
     return data;
   },
   mapAuthorizedResults:publicCards
 };
}
