import { build, transform } from 'esbuild';
import { transformAsync } from '@babel/core';
import linker from '@angular/compiler-cli/linker/babel';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, extname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const read = file => readFile(new URL(file, import.meta.url), 'utf8');

// Link partial-compiled package entries as a production Angular app would.
// ngc has already compiled the benchmark's own Angular templates ahead of time.
const angular = {
  name: 'angular-linker',
  setup(builder) {
    builder.onLoad({ filter: /\.m?js$/ }, async ({path}) => {
      const file = await readFile(path, 'utf8');
      if (!file.includes('ngDeclare')) return;
      const linked = await transformAsync(file, {
        filename: path, configFile: false, babelrc: false,
        plugins: [[linker, { sourceMapping: false, linkerJitMode: false }]],
      });
      return { contents: linked.code };
    });
  },
};

// The historical jump diagnosis swaps only the adapter. An optional built
// checkout also swaps its controller, while sharing one React runtime.
const before = process.env.HOST_BASELINE;
export const revision = before
  ? execFileSync('git', ['-C', before, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  : '961d11726815bf820496d1d660790b78fad343db';
const previous = {
  name: 'previous-react',
  setup(builder) {
    builder.onResolve({ filter: /^previous-react$/ }, () => before
      ? { path: resolve(before, 'dist/adapters/react/index.js') }
      : { path: 'adapter', namespace: 'baseline' });
    builder.onLoad({ filter: /.*/, namespace: 'baseline' }, () => ({
      contents: execFileSync('git', ['show', revision + ':adapters/react/index.tsx']),
      resolveDir: resolve('dist/adapters/react'), loader: 'tsx',
    }));
  },
};

async function assets(compare) {
  const bundle = await build({
    entryPoints: {
      react: 'artifacts/host-apps/react.js', angular: 'artifacts/host-apps/angular.js',
      ...(compare ? { baseline: 'previous-react' } : {}),
    },
    ...(compare && before ? { alias: { react: resolve('node_modules/react') } } : {}),
    outdir: 'artifacts/hosts', write: false, bundle: true, minify: true,
    splitting: true, format: 'esm', target: 'es2022', plugins: [angular, previous],
    define: { 'process.env.NODE_ENV': '"production"', ngDevMode: 'false', ngJitMode: 'false' },
  });
  const files = new Map(bundle.outputFiles.map(f => ['/' + basename(f.path), f.contents]));
  // Use the very same corpus and row styles as the Solid demo and bench/peers.
  const source = await read('../../demo/main.tsx');
  const start = source.indexOf('const seed ='), end = source.indexOf('const emptyStats', start);
  if (start < 0 || end <= start) throw Error('Review the changed demo fixture');
  const code = 'export function makeRows(count,content="mixed"){' + source.slice(start, end) + ';return rows;}';
  files.set('/fixture.js', (await transform(code, { loader: 'ts', target: 'es2022' })).code);
  files.set('/style.css', await read('../../demo/style.css'));
  files.set('/lab.js', await read('lab.js'));
  files.set('/', await read('index.html'));
  return files;
}

export async function serve(port = 0, compare = false) {
  const files = await assets(compare);
  const server = createServer((req, res) => {
    const key = new URL(req.url, 'http://localhost').pathname;
    const mime = { '.js': 'text/javascript', '.css': 'text/css', '': 'text/html' };
    if (!files.has(key)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': mime[extname(key)] + '; charset=utf-8' }).end(files.get(key));
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok));
  return { server, files, url: 'http://127.0.0.1:' + server.address().port };
}

if (import.meta.main) {
  const { url } = await serve(Number(process.env.PORT ?? 4191));
  console.log('Virtual scroll comparisons  ' + url + '  (Ctrl+C to stop)');
}
