import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import linker from '@angular/compiler-cli/linker/babel';
import { transformAsync } from '@babel/core';
import solid from 'vite-plugin-solid';

export const here = fileURLToPath(new URL('.', import.meta.url));
export const root = resolve(here, '../..');
export const frameworks = {
  solid: ['native', 'ours', 'tanstack', 'virtua', 'primitives'],
  react: ['native', 'ours', 'tanstack', 'virtua', 'virtuoso', 'window'],
  angular: ['native', 'ours', 'tanstack', 'virtua', 'cdk'],
};
/** Libraries without variable row heights take part only in the fixed-height runs. */
export const fixedOnly = new Set(['primitives', 'cdk']);

/** Partial Angular libraries (ours, CDK, virtua) are linked like in an application build. */
const angularLinker = {
  name: 'angular-linker',
  async transform(code, id) {
    if (!/\.m?js/.test(id) || !code.includes('ɵɵngDeclare')) return;
    const out = await transformAsync(code, {
      filename: id.split('?')[0], babelrc: false, configFile: false, compact: false,
      plugins: [[linker, { sourceMapping: false, linkerJitMode: false }]],
    });
    return { code: out.code, map: null };
  },
};

/** The library under test is the built package in ../../dist, never the sources. */
export function viteConfig(framework) {
  return {
    root: here,
    configFile: false,
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"production"', ngDevMode: 'false', ngJitMode: 'false' },
    plugins: framework === 'solid' ? [solid()] : framework === 'angular' ? [angularLinker] : [],
    resolve: {
      alias: [
        { find: /^solid-variable-scroll-lab$/, replacement: resolve(root, 'dist/index.js') },
        { find: /^solid-variable-scroll-lab\/react$/, replacement: resolve(root, 'dist/adapters/react/index.js') },
        { find: /^solid-variable-scroll-lab\/angular$/, replacement: resolve(root, 'dist/adapters/angular/index.js') },
        { find: /^solid-variable-scroll-lab\/height-index$/, replacement: resolve(root, 'src/height-index.mjs') },
      ],
      // One copy of each framework, the one installed here.
      dedupe: ['solid-js', 'react', 'react-dom', '@angular/core', '@angular/common', '@angular/platform-browser', 'rxjs'],
    },
  };
}

export const entryOf = (framework, name) => framework === 'angular'
  ? resolve(here, 'out/ngc/angular', name + '.js')
  : resolve(here, 'apps', framework, name + (framework === 'solid' ? '.tsx' : '.js'));

export function compileAngular() {
  execFileSync(resolve(here, 'node_modules/.bin/ngc'), ['-p', resolve(here, 'tsconfig.angular.json')], { cwd: here, stdio: 'inherit' });
  execFileSync(process.execPath, ['-e', "require('fs').copyFileSync('apps/shared.js','out/ngc/shared.js')"], { cwd: here });
}
