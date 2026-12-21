/** Pure index range for an already uniform fixed-pitch host. Does not select a renderer. */
export declare function createFixedPitchRange(windowThreshold: number, overscan: number):
  (count: number, offset: number, height: number, pitch: number) => { start: number; end: number };
