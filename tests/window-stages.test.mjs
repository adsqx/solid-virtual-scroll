import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildKeyIndex, sparseGaps } from '../src/window-stages.ts';
test('key index is stable, duplicate and sparse semantics are preserved',()=>{
 const rows=Array.from({length:100},(_,i)=>({id:i%2?i:''+i})), {keys,lookup}=buildKeyIndex(rows,r=>r.id);
 assert.deepEqual(keys,rows.map(r=>r.id));assert.deepEqual([...lookup.values()],rows.map((_,i)=>i));
 assert.throws(()=>buildKeyIndex([1,1],x=>x),/unique/);
 assert.equal(sparseGaps(keys.slice(2,50),lookup),undefined);
 assert.deepEqual([...sparseGaps([keys[1],keys[19],keys[20],keys[75]],lookup)],[[keys[19],2],[keys[75],21]]);
});
