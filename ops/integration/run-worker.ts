import { setTimeout as delay } from 'node:timers/promises';
import { createIntegrationPool } from '../../server/integrationDb.js';
import { runOne } from '../../server/previewWorker.js';
import { runWorkerLoop } from '../../server/workerLoop.js';

const controller=new AbortController();
for(const signal of ['SIGINT','SIGTERM'] as const) process.once(signal,()=>controller.abort());
const polling=process.env.D10_INTEGRATION_WORKER_POLL==='1';
const enabled=()=>process.env.D10_INTEGRATION_PREVIEW==='1'&&
  ['D10_ADMIN_QUEUE_PREVIEW','D10_SPEECH_QUEUE_PREVIEW','D10_PUBLISH_QUEUE_PREVIEW'].some(n=>process.env[n]==='1');
const sleep=(ms:number)=>delay(ms,undefined,{signal:controller.signal}).catch(e=>{if(!controller.signal.aborted)throw e});
if(!enabled()){
  console.log('D10 worker: standby; no jobs or provider calls');
  if(polling)while(!controller.signal.aborted)await sleep(30000);
}else{
  if(!process.env.D10_INTEGRATION_DATABASE_URL)throw new Error('D10 worker: database configuration missing');
  const db=createIntegrationPool(process.env.D10_INTEGRATION_DATABASE_URL);
  try {
    if(polling)await runWorkerLoop(()=>runOne(db),controller.signal,sleep,()=>console.error('D10 worker: operation unavailable; no automatic job replay'));
    else await runOne(db);
  } finally {await db.end()}
}
