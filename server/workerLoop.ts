// The loop never claims another job after a shutdown request. In-flight work is
// allowed to complete; ambiguous provider requests remain for reconciliation.
export async function runWorkerLoop(run:()=>Promise<boolean>, signal:AbortSignal, sleep:(ms:number)=>Promise<unknown>, onError:()=>void){
  while(!signal.aborted){
    let delay=0;
    try {if(!await run()) delay=3000}
    catch {onError();delay=15000}
    if(delay&&!signal.aborted)await sleep(delay);
  }
}
