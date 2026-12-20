import assert from 'node:assert/strict';
import test from 'node:test';
import { createGeometryPlanner } from '../src/geometry.ts';
import { HeightIndex } from '../src/engine.ts';

const tick = () => new Promise(resolve => queueMicrotask(resolve));

class FakeWorker extends EventTarget {
  messages = [];
  closed = false;
  postMessage(message) { this.messages.push(structuredClone(message)); }
  terminate() { this.closed = true; }
  requests() { return this.messages.filter(message => message.kind === 'request'); }
  respond(q, heights, mutate = reply => reply) {
    const tree = new HeightIndex(heights);
    const range = tree.range(q.scroll, q.height, q.budget);
    const offsets = Float64Array.from({ length: range[1] - range[0] + 1 }, (_, i) => tree.offset(range[0] + i));
    this.dispatchEvent(new MessageEvent('message', { data: mutate({
      ...q, kind: 'result', range, offsets, startOffset: offsets[0], computeMs: 0.1,
    }) }));
  }
}

test('geometry coalesces rapid requests and discards stale generation and viewport', async () => {
  const worker = new FakeWorker(), results = [];
  const planner = createGeometryPlanner(r => results.push(r), assert.fail, { createWorker: () => worker });
  const initial = [20, 40, 100, 8, 15, 20, 20, 11, 80];
  try {
    planner.reset(initial);
    planner.request(5, 80, 8);
    await tick();
    assert.equal(worker.requests().length, 1);
    const request = worker.requests()[0];
    planner.request(42, 87, 8);
    planner.request(74, 81, 8);
    planner.patch([[0, 60]]);
    planner.request(95, 55, 3);
    await tick();
    assert.equal(worker.requests().length, 1, 'one in flight');
    worker.respond(request, initial);
    assert.deepEqual(results, [], 'old-generation result cannot be applied');
    await tick();
    const [old, newest] = worker.requests();
    assert.equal(newest.scroll, 95);
    assert.equal(newest.generation, old.generation + 1);
    const updated = [60, ...initial.slice(1)];
    worker.respond(newest, updated, reply => ({...reply, scroll: 5}));
    assert.deepEqual(results, [], 'viewport mismatch cannot be applied');
    planner.request(102, 55, 3);
    await tick();
    worker.respond(worker.requests().at(-1), updated);
    assert.equal(results.length, 1);
    assert.equal(results[0].scroll, 102);
    assert.equal(results[0].startOffset, results[0].offsets[0]);
    assert.deepEqual(results[0].range, new HeightIndex(updated).range(102, 55, 3));
  } finally { planner.dispose(); }
  assert.equal(worker.closed, true);
});

test('geometry stops once after worker error or construction failure', async () => {
  const worker = new FakeWorker(), failures = [];
  const planner = createGeometryPlanner(assert.fail, e => failures.push(e), { createWorker: () => worker });
  planner.reset([12,36]);
  planner.request(0,12,8);
  await tick();
  worker.dispatchEvent(new Event('error'));
  worker.dispatchEvent(new Event('error'));
  planner.reset([32]);
  planner.request(0,24,8);
  await tick();
  assert.equal(worker.closed, true);
  assert.equal(failures.length, 1);
  assert.equal(worker.requests().length, 1);
  planner.dispose();

  const blocked = new Error('test CSP');
  const denied = createGeometryPlanner(assert.fail, e => failures.push(e), { createWorker: () => { throw blocked; } });
  denied.reset([5]);
  denied.request(0,10,8);
  await tick();
  assert.deepEqual(failures.slice(1), [blocked]);
  denied.dispose();
});

test('geometry lost reply times out and releases the worker', async () => {
  const worker = new FakeWorker(), fallbacks = [];
  const planner = createGeometryPlanner(assert.fail, e => fallbacks.push(e), { createWorker: () => worker, timeoutMs: 15 });
  try {
    planner.reset([4,8]);
    planner.request(0,6,2);
    await new Promise(resolve => setTimeout(resolve, 45));
    assert.equal(worker.closed, true);
    assert.match(String(fallbacks[0]), /timed out/);
  } finally { planner.dispose(); }
});
