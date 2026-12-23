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

import { windowBudget, windowKeys } from '../src/window-stages.ts';
import { HeightIndex } from '../src/height-index.mjs';

test('window policy shares adaptive overscan, explicit budgets and sparse focus', () => {
  const tree = new HeightIndex(Array(100).fill(10));
  const {keys, lookup} = buildKeyIndex(Array.from({length: 100}, (_, i) => i), i => i);
  assert.equal(windowBudget(tree, 300, 50), 9);
  assert.equal(windowBudget(tree, 300, 50, undefined, 0), 5);
  assert.equal(windowBudget(tree, 300, 50, 40), 40);
  assert.deepEqual(windowKeys(keys, lookup, 5, 8, 0), [0,5,6,7]);
  assert.deepEqual(windowKeys(keys, lookup, 5, 8, 7), [5,6,7]);
  assert.deepEqual(windowKeys(keys, lookup, 5, 8, 10), [5,6,7,10]);
  const visited = new Set([0,5,9]);
  assert.deepEqual(windowKeys(keys, lookup, 5, 8, 0, visited), [0,5,6,7,9]);
  assert.equal(windowKeys(keys, lookup, 5, 8, 0, visited, true), undefined);
});
