/** Pure numeric geometry protocol. This module never starts a worker at import. */
export interface GeometryQuery { scroll: number; height: number; budget: number }
export interface GeometryResult extends GeometryQuery {
  generation: number;
  range: [number, number];
  startOffset: number;
  computeMs: number;
  /** Absolute prefix offsets for mounted range, including its trailing boundary. */
  offsets: Float64Array;
}

export type GeometryCommand =
  | { kind: 'reset'; generation: number; heights: number[] }
  | { kind: 'patch'; generation: number; changes: Array<[number, number]> }
  | ({ kind: 'request'; id: number; generation: number } & GeometryQuery);

export type GeometryReply =
  | ({ kind: 'result'; id: number } & GeometryResult)
  | { kind: 'stale'; id: number; generation: number };

export interface GeometryPlanner {
  reset(heights: number[]): void;
  patch(changes: Array<[number, number]>): void;
  request(scroll: number, height: number, budget: number): void;
  dispose(): void;
}
export interface GeometryPlannerOptions {
  createWorker?(): Worker;
  timeoutMs?: number;
}

const eq = (a: GeometryQuery, b: GeometryQuery) =>
  a.scroll === b.scroll && a.height === b.height && a.budget === b.budget;

/**
 * An optional speculative range planner. The consumer must retain its main-thread
 * fallback and only apply the reply if the viewport still matches all inputs.
 */
export function createGeometryPlanner(
  onResult: (result: GeometryResult) => void,
  onFallback: (error: unknown) => void,
  options: GeometryPlannerOptions = {},
): GeometryPlanner {
  let worker: Worker | undefined;
  let pending: GeometryCommand[] = [];

  let disposed = false;
  let generation = 0;
  let nextId = 0;
  let length = 0;
  let latest: GeometryQuery | undefined;
  let queued = false;
  let active: Extract<GeometryCommand, { kind: 'request' }> | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  let queuedTask = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearTimeout(deadline);
    active = undefined;
    pending = [];
    worker?.removeEventListener('message', receive);
    worker?.removeEventListener('error', failed);
    worker?.removeEventListener('messageerror', failed);
    worker?.terminate();
    worker = undefined;
  }
  function fail(error: unknown) {
    if (disposed) return;
    dispose();
    onFallback(error);
  }
  function failed(event: Event) { fail(event); }
  function post(message: GeometryCommand) {
    if (disposed) return;
    if (!worker) {
      // A newer reset supersedes all previous pre-initialization mutations.
      if (message.kind === 'reset') pending.length = 0;
      pending.push(message);
      return;
    }
    try { worker.postMessage(message); }
    catch (error) { fail(error); }
  }
  function schedule() {
    if (disposed || !worker || queuedTask || active || !queued || !latest || !generation) return;
    queuedTask = true;
    queueMicrotask(() => {
      queuedTask = false;
      if (disposed || !worker || active || !queued || !latest) return;
      queued = false;
      active = { kind: 'request', id: ++nextId, generation, ...latest };
      deadline = setTimeout(() => fail(new Error('Geometry Worker timed out')), options.timeoutMs ?? 2500);
      post(active);
    });
  }
  function valid(result: GeometryResult) {
    if (!Number.isFinite(result.computeMs) || result.computeMs < 0 || !Array.isArray(result.range) || !(result.offsets instanceof Float64Array)) return false;
    const [first, end] = result.range;
    if (!Number.isInteger(first) || !Number.isInteger(end) || first < 0 || end < first || end > length ||
      (length > 0 && first === end) || result.offsets.length !== end - first + 1 ||
      result.startOffset !== result.offsets[0] || !Number.isFinite(result.startOffset) || result.startOffset < 0) return false;
    for (let i = 1; i < result.offsets.length; i++) {
      if (!Number.isFinite(result.offsets[i]) || result.offsets[i]! < result.offsets[i - 1]!) return false;
    }
    return true;
  }
  function receive(event: MessageEvent<GeometryReply>) {
    const reply = event.data;
    const expected = active;
    if (disposed || !expected || !reply || reply.id !== expected.id) return;
    clearTimeout(deadline);
    active = undefined;
    if (reply.kind === 'result' && reply.generation === generation && expected.generation === generation &&
      latest && eq(expected, latest) && eq(reply, latest)) {
      if (!valid(reply)) {
        fail(new Error('Invalid Geometry Worker result'));
        return;
      }
      onResult(reply);
    }
    schedule();
  }
  // A separate factory keeps creating the Blob/worker entirely off the default path,
  // and lets package consumers deploy under nested routes without locating an asset.
  (async () => {
    const factory = options.createWorker ?? (await import('./worker-geometry-factory.js')).createWorker;
    if (disposed) return;
    worker = factory();
    worker.addEventListener('message', receive);
    worker.addEventListener('error', failed);
    worker.addEventListener('messageerror', failed);
    const commands = pending;
    pending = [];
    for (const command of commands) post(command);
    schedule();
  })().catch(fail);
  return {
    reset(heights) {
      if (disposed) return;
      length = heights.length;
      post({ kind: 'reset', generation: ++generation, heights });
      if (latest) queued = true;
      schedule();
    },
    patch(changes) {
      if (disposed || !generation || !changes.length) return;
      post({ kind: 'patch', generation: ++generation, changes });
      if (latest) queued = true;
      schedule();
    },
    request(scroll, height, budget) {
      if (disposed || !Number.isFinite(scroll) || !Number.isFinite(height) || !Number.isFinite(budget)) return;
      const newQuery = { scroll, height, budget };
      if (latest && eq(latest, newQuery)) return;
      latest = newQuery;
      queued = true;
      schedule();
    },
    dispose,
  };
}
