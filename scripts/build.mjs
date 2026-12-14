// Bundles src/browser.ts into an IIFE for the HyperFrames demo and copies GSAP next to it.
// Usage: npm run build
import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));
const vendor = `${root}demo/assets/vendor`;

await mkdir(vendor, { recursive: true });
await build({
  entryPoints: [`${root}src/browser.ts`],
  bundle: true,
  format: "iife",
  globalName: "StickmanRig",
  target: "es2020",
  outfile: `${vendor}/stickman-rig.js`,
  legalComments: "none",
  logLevel: "info",
});
await copyFile(`${root}node_modules/gsap/dist/gsap.min.js`, `${vendor}/gsap.min.js`);
console.log("copied gsap.min.js");
