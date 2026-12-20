/// <reference types="vite/client" />
import CheapWorker from "./estimate-cheap-worker.ts?worker&inline";

/** Lightweight worker for the coarse and Canvas estimators. */
export function createWorker(): Worker {
  return new CheapWorker({name:"solid-virtual-scroll-cheap"});
}
