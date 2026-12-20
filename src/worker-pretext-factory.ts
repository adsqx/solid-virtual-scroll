/// <reference types="vite/client" />
import PretextWorker from "./estimate-worker.ts?worker&inline";

/** Bundled in a lazy module so consumers and CDN deployments need no worker URL setup. */
export function createWorker(): Worker {
  return new PretextWorker({name:"solid-virtual-scroll-pretext"});
}
