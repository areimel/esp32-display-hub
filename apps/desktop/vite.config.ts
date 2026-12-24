import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const here = import.meta.dirname;

export default defineConfig({
  root: resolve(here, "renderer"),
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": resolve(here, "../../packages/studio/src") },
    dedupe: ["react", "react-dom"],
  },
  build: {
    outDir: resolve(here, "dist-renderer"),
    emptyOutDir: true,
    // The CSP allows no data: fonts, so small font subsets must not be inlined.
    assetsInlineLimit: (file) => (/\.(woff2?|ttf|otf)$/.test(file) ? false : undefined),
    rollupOptions: { input: { index: resolve(here, "renderer/index.html"), frame: resolve(here, "renderer/frame.html"), setup: resolve(here, "renderer/setup.html") } },
  },
  server: { strictPort: true },
  test: { root: here, include: ["tests/**/*.test.ts"] },
});
