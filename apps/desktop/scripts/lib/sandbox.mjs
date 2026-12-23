import { statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

// The npm-installed chrome-sandbox is never setuid root, so Chromium's SUID sandbox aborts.
// For dev and tests only, fall back to --no-sandbox (the packaged .deb installs it setuid).
export function sandboxArgs() {
  try {
    const helper = join(dirname(createRequire(import.meta.url).resolve("electron")), "dist", "chrome-sandbox");
    const st = statSync(helper);
    if (st.uid === 0 && (st.mode & 0o4000) !== 0) return [];
  } catch {}
  console.warn("chrome-sandbox is not setuid root; launching Electron with --no-sandbox (dev and test only)");
  return ["--no-sandbox"];
}
