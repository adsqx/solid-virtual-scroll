/** Headless range geometry for an external host which already guarantees a uniform CSS pitch.
 * Count and threshold are nonnegative integers; overscan is a nonnegative integer on each side.
 * Offset is relative to the list (may be negative), viewport >= 0 and pitch must be positive.
 * Returns a half-open [start,end) range and does not render, measure or install listeners.
 * For unknown or changing row heights use VirtualScroll rather than this specialist path. */
export function createFixedPitchRange(windowThreshold, overscan) {
  if (!Number.isSafeInteger(windowThreshold) || windowThreshold < 0 ||
      !Number.isSafeInteger(overscan) || overscan < 0)
    throw new RangeError("threshold and overscan must be nonnegative integers");
  return function rowWindow(count, offset, height, pitch) {
  if (count <= windowThreshold) return { start: 0, end: count };
  const page = Math.max(1, Math.ceil(height / pitch));
  const first = Math.max(0, Math.min(count - page, Math.floor(offset / pitch)));
  return { start: Math.max(0, first - overscan), end: Math.min(count, first + page + overscan + 1) };
};
}
