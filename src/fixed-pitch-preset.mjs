// Generated from fixed-pitch-range.mjs by node scripts/fixed-pitch-preset.mjs.
export const windowThreshold = 64;
const overscan = 7;
export function rowWindow(count, offset, height, pitch) {
  if (count <= windowThreshold) return { start: 0, end: count };
  const page = Math.max(1, Math.ceil(height / pitch));
  const first = Math.max(0, Math.min(count - page, Math.floor(offset / pitch)));
  return { start: Math.max(0, first - overscan), end: Math.min(count, first + page + overscan + 1) };
}
