import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HeightIndex } from '../src/engine.ts';
import { NativeWindow } from '../src/native-window.mjs';
test('external native host index matches dense reference including exact ends, measured changes, reset to uniform',()=>{
 for(const size of [0,1,16,63,574,1000]){
  const a=new NativeWindow(size,64), b=new HeightIndex(Array(size).fill(64));
  for(let pass=0;pass<4;pass++){
    for(let i=2;i<size;i+=3){const h=pass%2?64:32+(i%17)*2.5;b.set(i,h);a.set(i,h);}
    assert.equal(a.total,b.total);
    for(let i=0;i<120;i++){const y=i%2?a.offset(i%Math.max(1,size)):i*347.5;
      assert.deepEqual(a.range(y,640.5,i%3?16:80),b.range(y,640.5,i%3?16:80));assert.equal(a.at(y),b.at(y));}
    if(pass%2)assert.equal(a.uniform,true);
  }
 }
});
