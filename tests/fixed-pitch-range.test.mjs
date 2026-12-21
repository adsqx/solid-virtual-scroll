import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFixedPitchRange} from '../src/fixed-pitch-range.mjs';
// Independent arithmetic reference from public Trading Lab main, before extraction.
const old=(n,y,h,p,t,b)=>{
 if(n<=t)return [0,n];
 const page=Math.max(1,Math.ceil(h/p));
 const first=Math.max(0,Math.min(n-page,Math.floor(y/p)));
 return [Math.max(0,first-b),Math.min(n,first+page+b+1)];
};
test('uniform host compatibility at boundaries, threshold, overscan and fractional pixels',()=>{
 let compared=0;
 for(const [t,b] of [[64,7],[0,0],[4,2],[8,16],[100,1]]){
  const range=createFixedPitchRange(t,b);
  for(const n of [0,1,2,4,8,16,63,64,65,66,79,80,81,120,574,1000,10000]){
   for(const pitch of [1.25,24,63.5,65,71,76,105]){
    for(const viewport of [0,.5,1,47.5,64,65,350,620,768,844,890,1366]){
     for(const i of [-50,-1,0,1,3,7,8,16,n>>1,n-1,n,n+1,n+56]){
      for(const d of [-.01,0,.01,.5]){const y=i*pitch+d;const r=range(n,y,viewport,pitch),[s,e]=old(n,y,viewport,pitch,t,b);
       assert.equal(r.start,s);assert.equal(r.end,e);assert.ok(r.start>=0&&r.end<=n&&r.start<=r.end);compared++;
      }
     }
    }
   }
  }
 }
 assert.equal(compared,371280);
});
test('policy parameters are validated at factory creation rather than per scroll',()=>{
 for(const bad of [-1,.5,Infinity,NaN]){assert.throws(()=>createFixedPitchRange(bad,7),RangeError);assert.throws(()=>createFixedPitchRange(64,bad),RangeError);}
});
test('static 64/7 ESM is generated from the same function and stays synchronized',async()=>{
 const {execFileSync}=await import('node:child_process');
 const {rowWindow,windowThreshold}=await import('../src/fixed-pitch-preset.mjs');
 assert.equal(windowThreshold,64);
 assert.equal(rowWindow.toString(),createFixedPitchRange(64,7).toString());
 execFileSync(process.execPath,['scripts/fixed-pitch-preset.mjs','--check'],{cwd:new URL('../',import.meta.url)});
});
