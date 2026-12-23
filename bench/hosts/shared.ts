export type Row = { id: number; text: string };
export type Implementation = 'native' | 'window' | 'tanstack' | 'virtua';
export const estimate = 128;
export const overscan = 2;
export const key = (row: Row) => row.id;
export const buffered = new URLSearchParams(location.search).has('buffered');
