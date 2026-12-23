import type { RowKey } from './window-stages.js';
export type { RowKey };
export interface WindowOptions<T> {
  items: readonly T[];
  itemKey: (item: T) => RowKey;
  mode?: 'auto' | 'window' | 'append';
  budget?: number;
  overscan?: number;
  nativeThreshold?: number;
  estimate?: number;
  geometryWorker?: boolean;
  /** Experimental. Consume the full mounted range before refilling. Ignored with geometryWorker. */
  buffered?: boolean;
}
export interface WindowRow<T> { item: T; key: RowKey; index: number; gapBefore: number }
export interface WindowFrame<T> {
  rows: readonly WindowRow<T>[];
  after: number;
  total: number;
}
export interface WindowController<T> {
  update(options: WindowOptions<T>): void;
  observe(key: RowKey, element: HTMLElement | null): void;
  scrollToIndex(index: number): void;
  destroy(): void;
}
