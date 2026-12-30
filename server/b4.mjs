import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
const check=(ok,code)=>{if(!ok)throw new Error(code)};
export function metaMessages(raw,signature,{appSecret,phoneId,wabaId}){
 check(typeof appSecret==='string'&&appSecret.trim()&&/^\d+$/.test(phoneId)&&/^\d+$/.test(wabaId),'CONFIG');
 check(Buffer.isBuffer(raw)&&typeof signature==='string'&&/^sha256=[a-f0-9]{64}$/.test(signature),'SIGNATURE');
 const expected=createHmac('sha256',appSecret).update(raw).digest();
 check(timingSafeEqual(expected,Buffer.from(signature.slice(7),'hex')),'SIGNATURE');
 const payload=JSON.parse(raw.toString('utf8'));
 check(payload.object==='whatsapp_business_account'&&Array.isArray(payload.entry),'PAYLOAD');
 const events=new Map();
 for(const entry of payload.entry){
  if(entry.id!==wabaId)continue;
  for(const change of entry.changes){
   const v=change.value;
   if(change.field!=='messages'||v?.metadata?.phone_number_id!==phoneId||v.messaging_product!=='whatsapp')continue;
   for(const m of v.messages??[]){
    if(m.type!=='text'||typeof m.text?.body!=='string'||typeof m.from!=='string'||!/^[1-9]\d{7,14}$/.test(m.from)||typeof m.id!=='string'||!m.id||events.has(m.id))continue;
    const text=m.text.body.trim(), token=text.match(/(?:^|\s)(D10[a-f0-9]{64})(?=\s|$)/);
    const sender='+'+m.from;
    // Never forward incomplete verification templates or ambiguous codes to search.
    const candidates = text.match(/D10[a-z0-9_-]{8,}/gi) ?? [];
    if (candidates.length > 1) continue;
    if(token)events.set(m.id,{kind:'auth',args:{p_sender:sender,p_event_id:m.id,p_token_hash:createHash('sha256').update(token[1],'utf8').digest('hex')}});
    else if(text&&!candidates.length&&!/código de verificación|\bD10[a-f0-9]{4,}/i.test(text)&&Array.from(text).length<=500)events.set(m.id,{kind:'query',sender,eventId:m.id,query:text});
   }
  }
 }
 return [...events.values()];
}
// Accept only verified Stripe test events. Inject the SDK client and a durable deduplicating inbox.
export async function stripePreview(raw,signature,{stripe,webhookSecret,inbox}){
 check(Buffer.isBuffer(raw)&&typeof signature==='string'&&signature&&webhookSecret?.startsWith('whsec_'),'CONFIG');
 const e=stripe.webhooks.constructEvent(raw,signature,webhookSecret);
 check(e.livemode===false&&typeof e.id==='string'&&e.id.startsWith('evt_'),'TEST_ONLY');
 if(!['checkout.session.completed','invoice.paid','invoice.payment_failed','customer.subscription.updated','customer.subscription.deleted'].includes(e.type))return 'ignored';
 const objectId=e.data?.object?.id;
 check(typeof objectId==='string'&&objectId,'PAYLOAD');
 return inbox.putOnce({provider:'stripe',external_event_id:e.id,event_type:e.type,livemode:false,signature_verified:true,payload:{objectId}});
}
