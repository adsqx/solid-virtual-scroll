export * from "./VirtualList.js";
export { HeightIndex } from "./engine.js";
export type { EstimateKind } from "./estimate.js";
// Both component names refer to the same implementation; no wrapper or extra reactive root.
export { VirtualList as VirtualScroll } from "./VirtualList.js";
export type { VirtualListProps as VirtualScrollProps } from "./VirtualList.js";
