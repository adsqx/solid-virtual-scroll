/// <reference types="vite/client" />
import GeometryWorker from './geometry-worker.ts?worker&inline';

/** Dedicated numeric geometry worker; created only in opt-in execution mode. */
export function createWorker(): Worker {
  return new GeometryWorker({ name: 'solid-scroll-geometry' });
}
