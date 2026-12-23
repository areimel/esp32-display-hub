import { defineConfig } from "astro/config";

export default defineConfig({
  site: process.env.SITE_URL ?? "http://localhost:4321",
  base: process.env.BASE_PATH || "/",
  output: "static",
  // The dev server may also read the simulated screens, which the docs share.
  vite: { server: { fs: { allow: [".", "../docs/hardware/screens"] } } },
});
