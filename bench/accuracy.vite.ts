import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    outDir: 'bench/.accuracy-dist',
    rollupOptions: { input: fileURLToPath(new URL('./accuracy.html', import.meta.url)) }
  }
});
