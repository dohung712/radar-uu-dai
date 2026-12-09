import assert from 'node:assert/strict';
import {cached} from '../worker/core.mjs';
const previous=Object.getOwnPropertyDescriptor(globalThis,'caches');
try{
  Object.defineProperty(globalThis,'caches',{configurable:true,get(){throw Error('This Worker is not permitted to access the default cache.')}});
  let calls=0;const fn=async()=>({checkedAt:new Date().toISOString(),value:++calls});
  const first=await cached('hosted-cache-test',fn),second=await cached('hosted-cache-test',fn);
  assert.deepEqual(second,first);assert.equal(calls,1);
  await assert.rejects(cached('failed-source-test',async()=>{throw Error('Source failed')}),/Source failed/);
  const recovery=await cached('failed-source-test',fn);assert.equal(recovery.value,2);
  console.log('Runtime with denied Cache API: requests succeed, memory cache works, source errors are not cached');
}finally{if(previous)Object.defineProperty(globalThis,'caches',previous);else delete globalThis.caches}
