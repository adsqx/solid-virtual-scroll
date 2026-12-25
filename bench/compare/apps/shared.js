// The same records, row markup and box for every library.
const params = new URLSearchParams(location.search);
export const fixed = params.has('fixed');
export const chat = params.has('chat');
/** Size hint for APIs that require one. Real heights range from about 37 to 157 px. */
export const hint = fixed ? 40 : 60;
export const key = row => row.id;
export const box = () => document.getElementById('box');

const words = 'virtual list row height scroll window measure browser layout key anchor index text frame a the of to and'.split(' ');
export function makeRows(count, firstId = 0) {
  const rows = new Array(count);
  for (let i = 0; i < count; i++) {
    const id = firstId + i;
    // Deterministic per id, so prepended records do not change the others.
    let seed = (id * 2654435761 + 12345) >>> 0;
    const next = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0);
    const text = ['#' + id];
    for (let w = 3 + (next() >>> 8) % 60; w > 0; w--) text.push(words[(next() >>> 8) % words.length]);
    // join() makes a flat string, so heap numbers do not depend on who reads it first.
    rows[i] = { id, text: text.join(' ') };
  }
  return rows;
}

export function register(lab) {
  window.lab = lab;
  window.makeRows = makeRows;
}
