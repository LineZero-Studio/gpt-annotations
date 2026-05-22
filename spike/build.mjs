import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outFile = resolve(here, "dist/harness.js");

await mkdir(dirname(outFile), { recursive: true });

await build({
  entryPoints: [resolve(here, "src/harness.ts")],
  outfile: outFile,
  bundle: true,
  format: "iife",
  target: "chrome120",
  platform: "browser",
  sourcemap: false,
  legalComments: "none",
  logLevel: "info",
  banner: {
    js: "// compress-spike harness — paste into chatgpt.com DevTools console",
  },
});

console.log(`built ${outFile}`);
