import test from 'node:test';
import assert from 'node:assert/strict';
import {runWorkerLoop} from '../server/workerLoop.ts';
test('continuous worker waits when idle, backs off on DB errors and stops before claiming again',async()=>{
 const controller=new AbortController();let calls=0;let failures=0;const sleeps:number[]=[];
 await runWorkerLoop(async()=>{calls++;if(calls===1)return false;if(calls===2)throw Error('database');controller.abort();return true},controller.signal,async ms=>{sleeps.push(ms)},()=>{failures++});
 assert.equal(calls,3);assert.equal(failures,1);assert.deepEqual(sleeps,[3000,15000]);
});
test('shutdown during current work prevents subsequent claims',async()=>{
 const controller=new AbortController();let calls=0;
 await runWorkerLoop(async()=>{calls++;controller.abort();return true},controller.signal,async()=>{throw Error('unexpected sleep')},()=>{throw Error('unexpected failure')});
 assert.equal(calls,1);
});
