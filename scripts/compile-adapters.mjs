import { cp, mkdir, writeFile } from 'node:fs/promises';

// ngc emits transitive TypeScript dependencies. Only ship the adapter entries.
// Their relative runtime imports resolve to the framework-free Vite entry.
for (const name of ['angular', 'react']) {
  const target = 'dist/adapters/' + name;
  await mkdir(target, { recursive: true });
  for (const ext of ['.js', '.d.ts']) {
    await cp('artifacts/compiled/adapters/' + name + '/index' + ext, target + '/index' + ext);
  }
  await cp('adapters/' + name + '/README.md', target + '/README.md');
}
await mkdir('dist/src', { recursive: true });
for (const name of ['window-controller', 'window-types']) {
  await writeFile('dist/src/' + name + '.d.ts', "export * from '../types/" + name + ".js';\n");
}
