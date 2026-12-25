// Bytes each library adds for a basic list: only the symbols an application imports,
// bundled and minified by one Vite, with the framework runtime left external.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { build } from 'vite';
import { here, viteConfig } from './common.mjs';

const ours = 'solid-variable-scroll-lab';
const cases = [
  ['solid', 'this library', { [ours]: ['VirtualList'] }],
  ['solid', '@tanstack/solid-virtual', { '@tanstack/solid-virtual': ['createVirtualizer'] }],
  ['solid', 'virtua', { 'virtua/solid': ['VList'] }],
  ['solid', '@solid-primitives/virtual', { '@solid-primitives/virtual': ['VirtualList'] }, 'fixed heights only'],
  ['react', 'this library', { [ours + '/react']: ['VirtualList'] }],
  ['react', '@tanstack/react-virtual', { '@tanstack/react-virtual': ['useVirtualizer'] }],
  ['react', 'virtua', { 'virtua-latest': ['VList'] }],
  ['react', 'react-window', { 'react-window': ['List', 'useDynamicRowHeight'] }],
  ['react', 'react-virtuoso', { 'react-virtuoso': ['Virtuoso'] }],
  ['angular', 'this library', { [ours + '/angular']: ['VirtualList', 'VirtualItemDirective'] }],
  ['angular', '@tanstack/angular-virtual', { '@tanstack/angular-virtual': ['injectVirtualizer'] }],
  ['angular', 'virtua', { 'virtua-latest/angular': ['VList'] }],
  ['angular', '@angular/cdk', { '@angular/cdk/scrolling':
    ['CdkVirtualScrollViewport', 'CdkFixedSizeVirtualScroll', 'CdkVirtualForOf'] }, 'fixed heights only'],
];
// Every subpath of a framework is its runtime, and RxJS ships with Angular.
const runtime = /^(solid-js|react|react-dom|rxjs|@angular\/(core|common|platform-browser))($|\/)/;
const gzip = bytes => gzipSync(bytes, { level: 9 }).length;
const brotli = bytes => brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;

const work = here + 'out/size-entries';
await rm(work, { recursive: true, force: true });
await mkdir(work, { recursive: true });
const rows = [];
for (const [index, [framework, name, imports, note]] of cases.entries()) {
  const entry = work + '/' + index + '.js';
  await writeFile(entry, Object.entries(imports)
    .map(([from, names]) => 'export { ' + names.join(', ') + " } from '" + from + "';\n").join(''));
  const config = viteConfig(framework);
  const result = await build({
    ...config,
    build: {
      write: false, target: 'es2022', minify: 'esbuild', modulePreload: false,
      rollupOptions: { input: entry, external: id => runtime.test(id), preserveEntrySignatures: 'strict' },
    },
  });
  const chunks = [result].flat()[0].output.filter(file => file.type === 'chunk');
  // What loads up front, following static imports from the entry. The rest is on demand.
  const initial = new Set(chunks.filter(chunk => chunk.isEntry).map(chunk => chunk.fileName));
  for (const file of initial)
    for (const next of chunks.find(chunk => chunk.fileName === file)?.imports ?? []) initial.add(next);
  const sum = (list, measure) => list.reduce((total, chunk) => total + measure(Buffer.from(chunk.code)), 0);
  const first = chunks.filter(chunk => initial.has(chunk.fileName));
  const lazy = chunks.filter(chunk => !initial.has(chunk.fileName));
  rows.push({ framework, library: name, note: note ?? '', min: sum(first, b => b.length), gzip: sum(first, gzip),
    brotli: sum(first, brotli), onDemandGzip: sum(lazy, gzip) });
}
console.table(rows);
await mkdir(here + 'results', { recursive: true });
await writeFile(here + 'results/sizes.json', JSON.stringify(rows, null, 1) + '\n');
