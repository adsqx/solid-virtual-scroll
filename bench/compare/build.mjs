import { build } from 'vite';
import { compileAngular, entryOf, frameworks, here, viteConfig } from './common.mjs';

compileAngular();
for (const [framework, names] of Object.entries(frameworks)) {
  const input = Object.fromEntries(names.map(name => [name, entryOf(framework, name)]));
  await build({
    ...viteConfig(framework),
    base: './',
    build: {
      outDir: here + 'out/' + framework, emptyOutDir: true, target: 'es2022', modulePreload: false,
      rollupOptions: { input, output: { entryFileNames: '[name].js', chunkFileNames: '[name]-[hash].js' } },
    },
  });
  console.log(framework, names.join(' '));
}
