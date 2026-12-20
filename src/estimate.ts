import {
  estimateCore,
  type EstimateKind,
  type EstimateReply,
  type EstimateRequest,
  type EstimateSettings,
} from "./estimate-core.js";

export type { EstimateKind, EstimateSettings } from "./estimate-core.js";
export interface EstimateStats {
  mode: "main" | "worker";
  kind: EstimateKind;
  fallback: boolean;
}
export interface EstimateOptions {
  worker: boolean;
  signal: AbortSignal;
  onStats?(stats: EstimateStats): void;
  /** Allows custom worker builds/CSP; otherwise uses the packaged module worker. */
  createWorker?(): Worker;
}

interface Slot {
  worker: Worker;
  pending: Map<number, (reply?: EstimateReply) => void>;
  timer?: ReturnType<typeof setTimeout>;
  epoch: number;
}
type WorkerKey = "pretext" | "cheap" | NonNullable<EstimateOptions["createWorker"]>;
const workers = new Map<WorkerKey, Slot>();
let next = 0;
let fontEpoch = 0;
let watching = false;

function setupFontEpoch() {
  if (watching || typeof document === "undefined" || !document.fonts) return;
  watching = true;
  const changed = () => {
    fontEpoch++;
  };
  document.fonts.addEventListener("loadingdone", changed);
  document.fonts.addEventListener("loadingerror", changed);
}

/** Keep a lazy worker warm across nearby batches; dispose it when idle or stale. */
function startWorker(
  key: WorkerKey,
  createWorker: () => Worker,
  epoch: number,
): Slot {
  const old = workers.get(key);
  if (old && old.epoch === epoch) return old;
  if (old) dropWorker(key, old);
  const worker = createWorker();
  const slot = { worker, pending: new Map(), epoch };
  workers.set(key, slot);
  worker.addEventListener("message", (event: MessageEvent<EstimateReply>) => {
    if (event.data && typeof event.data.id === "number")
      slot.pending.get(event.data.id)?.(event.data);
  });
  worker.addEventListener("error", () => dropWorker(key, slot));
  worker.addEventListener("messageerror", () => dropWorker(key, slot));
  return slot;
}
function dropWorker(key: WorkerKey, slot: Slot) {
  if (workers.get(key) !== slot) return;
  workers.delete(key);
  clearTimeout(slot.timer);
  slot.worker.terminate();
  for (const resolve of slot.pending.values()) resolve();
}

async function workerResult(req: EstimateRequest, options: EstimateOptions) {
  if (typeof Worker === "undefined" && !options.createWorker) return;
  const kind = req.settings.kind === "pretext" ? "pretext" : "cheap";
  const key: WorkerKey = options.createWorker ?? kind;
  let createWorker: () => Worker;
  try {
    createWorker = options.createWorker ?? (kind === "pretext"
      ? (await import("./worker-pretext-factory.js")).createWorker
      : (await import("./worker-cheap-factory.js")).createWorker);
  } catch {
    return;
  }
  if (options.signal.aborted) return;
  return new Promise<EstimateReply | undefined>((resolve) => {
    let slot: Slot;
    try {
      slot = startWorker(key, createWorker, req.fontEpoch);
    } catch {
      resolve(undefined);
      return;
    }
    const complete = (reply?: EstimateReply) => {
      clearTimeout(deadline);
      options.signal.removeEventListener("abort", abort);
      slot.pending.delete(req.id);
      if (workers.get(key) === slot && !slot.pending.size) {
        clearTimeout(slot.timer);
        slot.timer = setTimeout(() => dropWorker(key, slot), 5_000);
      }
      resolve(reply);
    };
    const abort = () => {
      complete();
      if (!slot.pending.size) dropWorker(key, slot);
    };
    clearTimeout(slot.timer);
    const deadline = setTimeout(() => dropWorker(key, slot), 4_000);
    options.signal.addEventListener("abort", abort, { once: true });
    slot.pending.set(req.id, complete);
    try {
      slot.worker.postMessage(req);
    } catch {
      dropWorker(key, slot);
    }
  });
}

function hasPageFont(font: string) {
  if (typeof document === "undefined" || !document.fonts) return false;
  const lower = font.toLowerCase();
  // CSS @font-face faces are not shared by the default worker. Stay on
  // main unless the caller provides a worker with its own matching faces.
  return Array.from(document.fonts).some((face) =>
    lower.includes(face.family.replace(/['"]/g, "").toLowerCase()),
  );
}

function active(signal: AbortSignal) {
  if (signal.aborted)
    throw signal.reason ?? new DOMException("Aborted", "AbortError");
}

/** Batch text-only predictions; rendered row height remains the authority. */
export async function estimateBatch(
  texts: string[],
  width: number,
  settings: EstimateSettings,
  options: EstimateOptions,
): Promise<number[]> {
  active(options.signal);
  if (!texts.length) return [];
  setupFontEpoch();
  const req = {
    id: ++next,
    texts,
    width,
    settings,
    locale:
      typeof document === "undefined"
        ? undefined
        : document.documentElement.lang || undefined,
    fontEpoch,
  };
  if (options.worker && (options.createWorker || !hasPageFont(settings.font))) {
    const reply = await workerResult(req, options);
    active(options.signal);
    if (
      reply &&
      "values" in reply &&
      reply.values.length === texts.length &&
      reply.values.every((h) => Number.isFinite(h) && h > 0) &&
      reply.kind === settings.kind
    ) {
      options.onStats?.({ mode: "worker", kind: reply.kind, fallback: false });
      return reply.values;
    }
  }
  req.fontEpoch = fontEpoch;
  const result = await estimateCore(req);
  active(options.signal);
  options.onStats?.({
    mode: "main",
    kind: result.kind,
    fallback: options.worker || result.kind !== settings.kind,
  });
  return result.values;
}
