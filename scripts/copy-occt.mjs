// Copies the OpenCascade STEP reader (JS + WebAssembly) out of node_modules into /public/vendor
// so the site serves it itself. Runs automatically after `npm install`.
// Never fails the install: the 3D viewer falls back to a CDN copy if these files are missing.
import { copyFileSync, mkdirSync, existsSync } from "node:fs";

try {
  const from = "node_modules/occt-import-js/dist/";
  const to = "public/vendor/";
  mkdirSync(to, { recursive: true });
  for (const f of ["occt-import-js.js", "occt-import-js.wasm"]) {
    if (existsSync(from + f)) copyFileSync(from + f, to + f);
  }
} catch (e) {
  console.warn("copy-occt: skipped (" + e.message + ")");
}
