import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HeightIndex } from '../src/engine.ts';

test('empty, invalid heights, fractional rows and exact boundary', () => {
  const empty = new HeightIndex([]);
  assert.deepEqual(empty.range(100, 100, 40), [0, 0]);
  assert.equal(empty.total, 0);
  assert.equal(empty.at(0), 0);
  const x = new HeightIndex([10, 4.5, 0, NaN, -4, Infinity, .25]);
  assert.equal(x.total, 18.75);
  assert.equal(x.at(10), 1);
  assert.equal(x.at(14.5), 2);
  assert.equal(x.at(Infinity), 6);
  assert.equal(x.at(-10), 0);
  assert.equal(x.height(2), 1);
  assert.equal(x.offset(Infinity), x.total);
  assert.deepEqual(x.range(10, 4.5, 0), [1, 2]);
  assert.deepEqual(x.range(10, 4.501, 0), [1, 3]);
  assert.deepEqual(x.range(18.75, 0, 0), [6, 7]);
});

test('budget is a soft maximum and never clips visible pixels', () => {
  const x = new HeightIndex(Array(100).fill(10));
  assert.deepEqual(x.range(0, 100, 8), [0, 10]);
  assert.deepEqual(x.range(500, 60, 16), [45, 61]);
  assert.deepEqual(x.range(990, 60, 16), [84, 100]);
  assert.deepEqual(x.range(20, 0, 0), [2, 3]);
  assert.deepEqual(x.range(600, Infinity, 8), [60, 100]);
});

test('deterministic differential tests of mutations and viewport intervals', () => {
  let seed = 12;
  const rand = (max) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % max;
  };
  for (const n of [1, 2, 3, 5, 16, 80, 107, 512]) {
    const heights = Array.from({ length: n }, () => (1 + rand(2048)) / 4);
    const x = new HeightIndex(heights);
    for (let t = 0; t < 500; t++) {
      const row = rand(n);
      const h = (1 + rand(2048)) / 4;
      heights[row] = h;
      x.set(row, h);
      const prefixes = [0];
      for (const h of heights) prefixes.push(prefixes.at(-1) + h);
      const total = prefixes.at(-1);
      const top = rand(total * 4 + 1) / 4;
      const viewport = rand(10000) / 4;
      const budget = rand(90);
      const first = Math.min(n - 1, prefixes.findLastIndex(p => p <= top));
      const afterVisible = Math.max(first + 1, prefixes.findIndex(p => p >= Math.min(total, top + viewport)));
      assert.equal(x.total, total);
      assert.equal(x.offset(row), prefixes[row]);
      assert.equal(x.at(top), first);
      const [a, b] = x.range(top, viewport, budget);
      assert(a >= 0 && a <= first && b >= afterVisible && b <= n);
      assert.equal(b - a, Math.min(n, Math.max(budget, afterVisible - first)));
    }
  }
});
