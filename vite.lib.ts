import { defineConfig } from "vite";
import solid from "vite-plugin-solid";
export default defineConfig({
  base: "./",
  plugins: [solid()],
  worker: { format: "es", rollupOptions: { output: { inlineDynamicImports: true } } },
  build: {
    target: "es2022",
    lib: { formats: ["es"], entry: { index: "src/index.ts", "src/window-controller": "src/window-controller.ts" }, fileName: (_, name) => name + ".js" },
    rollupOptions: { external: ["solid-js", "solid-js/web"] },
  },
});
