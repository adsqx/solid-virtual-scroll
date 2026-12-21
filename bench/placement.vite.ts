// Alternative placements never enter the library Vite build or default demo.
import {defineConfig,mergeConfig} from 'vite';
import base from '../vite.config';
import {fileURLToPath} from 'node:url';
export default mergeConfig(base,defineConfig({
  resolve:{alias:[{find:"./placement-policy.js",replacement:fileURLToPath(new URL("./placement-lab.ts",import.meta.url))}]},
  define:{__PLACEMENT_LAB__:'true'},build:{outDir:"bench-dist",emptyOutDir:true},
}));
