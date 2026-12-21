/** Index of estimated or measured heights in pixels. All row ranges are half-open. */
export declare class HeightIndex {
    readonly length: number;
    private readonly sizes;
    private readonly tree;
    private readonly topBit;
    private sum;
    constructor(heights: readonly number[]);
    get total(): number;
    offset(index: number): number;
    height(index: number): number;
    set(index: number, height: number): void;
    /** Row containing y, clamped to the first/last row; returns 0 for an empty index. */
    at(y: number): number;
    /** Return visible rows plus balanced overscan up to a soft mounted-row budget. */
    range(scroll: number, viewport: number, budget: number): [number, number];
    private prefixBound;
}
