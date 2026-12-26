import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';

// Use a temporary parent outside the project. Hoisted workspace dependencies
// must not make unrelated peer frameworks available to a consumer.
const manifest = JSON.parse(await readFile('package.json', 'utf8'));
const temp = await mkdtemp(join(tmpdir(), 'window-adapters-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const peers = {
  react: ['react', '@types/react'],
  angular: ['@angular/common', '@angular/core', 'rxjs'],
  solid: ['solid-js']
};
try {
  const packed = execFileSync(npm, ['pack', '--json', '--ignore-scripts', '--pack-destination', temp], { encoding:'utf8' });
  // npm prints the output of `prepare` above its own.
  const [tar] = JSON.parse(packed.slice(packed.search(/^\[$/m)));
  for (const [platform, names] of Object.entries(peers)) {
    const dir = join(temp, platform);
    await mkdir(dir);
    const dependencies = Object.fromEntries(names.map(name=>[name, manifest.devDependencies[name]]));
    dependencies[manifest.name] = 'file:../' + tar.filename;
    await writeFile(join(dir,'package.json'), JSON.stringify({ private:true, type:'module', dependencies }));
    execFileSync(npm,['install','--no-package-lock','--no-audit','--ignore-scripts','--prefer-offline','--no-fund'],{cwd:dir});
    const spec = manifest.name + (platform === 'solid' ? '' : '/' + platform);
    const code = `export { VirtualList, VirtualScroll } from '${spec}';`;
    await writeFile(join(dir,'index.ts'), code);
    execFileSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '--noEmit','--strict','--target','ES2022',
      '--module','ESNext','--moduleResolution','Bundler','index.ts'],{cwd:dir,stdio:'inherit'});
    const installed = JSON.parse(await readFile(join(dir,'node_modules/.package-lock.json'),'utf8')).packages;
    for (const other of Object.keys(manifest.peerDependencies)) {
      if (!names.includes(other)) assert.ok(!installed['node_modules/' + other], 'unexpected peer ' + other);
    }
    const result = await build({ stdin:{ contents:code, resolveDir:dir }, bundle:true, format:'esm',
      splitting:true, platform:'browser', minify:true, write:false, outdir:join(dir,'out'),
      external:names, metafile:true });
    const modules = result.metafile.outputs;
    const entry = Object.keys(modules).find(file => file.endsWith('stdin.js'));
    assert.ok(entry);
    const files = new Map(result.outputFiles.map(file => [file.path, file.contents]));
    const staticChunks = new Set();
    function visit(path) {
      if (staticChunks.has(path)) return;
      staticChunks.add(path);
      const meta = modules[path];
      assert.ok(!Object.keys(meta.inputs).some(path=>/worker-.*factory|pretext-|chat-maker/.test(path)));
      for (const dep of meta.imports) {
        if (!dep.external && dep.kind !== 'dynamic-import') visit(dep.path);
      }
    }
    visit(entry);
    const bytes = Array.from(staticChunks, path => gzipSync(files.get(resolve(path))).length);
    console.log(platform, 'initial gzip bytes', bytes.reduce((sum,n) => sum + n, 0), 'chunks', bytes.length);
  }
} finally {
  await rm(temp,{recursive:true,force:true});
}
