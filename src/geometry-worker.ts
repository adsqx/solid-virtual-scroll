import { HeightIndex } from './engine.js';
import type { GeometryCommand, GeometryReply } from './geometry.js';

const channel = self as unknown as {
  onmessage: ((event: MessageEvent<GeometryCommand>) => void) | null;
  postMessage(message: GeometryReply, transfer?: Transferable[]): void;
};
let tree = new HeightIndex([]);
let generation = 0;
channel.onmessage = ({ data }) => {
  if (data.kind === 'reset') {
    tree = new HeightIndex(data.heights);
    generation = data.generation;
    return;
  }
  if (data.kind === 'patch') {
    for (const [index, height] of data.changes) tree.set(index, height);
    generation = data.generation;
    return;
  }
  if (data.generation !== generation) {
    channel.postMessage({ kind: 'stale', id: data.id, generation });
    return;
  }
  const { scroll, height, budget, id } = data;
  const began = performance.now();
  const range = tree.range(scroll, height, budget);
  const offsets = new Float64Array(range[1] - range[0] + 1);
  // All positions use the same prefix operation as the main reference so
  // fractional sizes produce identical values, including the final boundary.
  for (let i = 0; i < offsets.length; i++) offsets[i] = tree.offset(range[0] + i);
  channel.postMessage({
    kind: 'result', id, generation, range, scroll, height, budget,
    startOffset: offsets[0]!, offsets, computeMs: performance.now() - began,
  }, [offsets.buffer]);
};
