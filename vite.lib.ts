import { defineConfig } from "vite";
import solid from "vite-plugin-solid";
export default defineConfig({
  base: "./",
  plugins: [solid()],
  worker: { format: "es", rollupOptions: { output: { inlineDynamicImports: true } } },
  build: {
    target: "es2022",
    lib: { formats: ["es"], entry: "src/index.ts", fileName: () => "index.js" },
    rollupOptions: { external: ["solid-js", "solid-js/web"] },
  },
});
