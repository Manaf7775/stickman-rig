// Browser determinism check: renders every frame of the demo in headless Chrome
// and verifies the drawn DOM is identical whatever order frames are reached in.
//
// Usage: npm run test:browser
// Chrome: set CHROME_PATH, or it uses the browser HyperFrames downloaded, or a system Chrome.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";

const FPS = 30;
const root = fileURLToPath(new URL("..", import.meta.url));
const harness = pathToFileURL(join(root, "test", "browser", "harness.html")).href;

function findChrome() {
  for (const env of ["CHROME_PATH", "HYPERFRAMES_BROWSER_PATH"]) {
    if (process.env[env] && existsSync(process.env[env])) return process.env[env];
  }
  const names = new Set(["chrome-headless-shell.exe", "chrome-headless-shell", "chrome.exe", "chrome"]);
  const search = (dir, depth) => {
    if (depth < 0 || !existsSync(dir)) return undefined;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const stat = statSync(full);
      if (stat.isFile() && names.has(entry)) return full;
      if (stat.isDirectory()) {
        const found = search(full, depth - 1);
        if (found) return found;
      }
    }
    return undefined;
  };
  const cached = search(join(homedir(), ".cache", "hyperframes", "chrome"), 4);
  if (cached) return cached;
  return [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find((p) => existsSync(p));
}

/** Small seeded shuffle, so a failure can be reproduced. */
function shuffled(items, seed) {
  let s = seed >>> 0;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const hash = (html) => createHash("sha256").update(html).digest("hex");

const executablePath = findChrome();
if (!executablePath) {
  console.error("No Chrome found. Set CHROME_PATH to a Chrome or chrome-headless-shell executable.");
  process.exit(2);
}

const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--allow-file-access-from-files"] });
const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
};

try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(harness, { waitUntil: "load" });
  const duration = await page.evaluate(() => window.harness.duration);
  const times = Array.from({ length: Math.round(duration * FPS) }, (_, i) => i / FPS);
  const started = performance.now();

  const render = (mode, list) =>
    page.evaluate((m, ts) => ts.map((t) => window.harness[m](t)), mode, list);

  const forwardHtml = await render("direct", times);
  const forward = forwardHtml.map(hash);
  check(!forwardHtml.some((h) => h.includes("NaN")), "a frame contains NaN");
  check(new Set(forward).size > times.length * 0.8, "too few distinct frames: is the scene animating?");

  const compare = async (label, mode, order) => {
    const got = (await render(mode, order)).map(hash);
    let mismatches = 0;
    order.forEach((t, i) => {
      if (got[i] !== forward[Math.round(t * FPS)]) mismatches++;
    });
    check(mismatches === 0, `${label}: ${mismatches} of ${order.length} frames differ`);
    console.log(`${mismatches === 0 ? "PASS" : "FAIL"}  ${label}: ${order.length} frames, ${mismatches} mismatches`);
  };

  console.log(`Chrome: ${executablePath}`);
  console.log(`PASS  forward pass: ${times.length} frames at ${FPS} fps, ${new Set(forward).size} distinct, no NaN`);
  await compare("backward, direct render", "direct", [...times].reverse());
  await compare("shuffled (seed 1), direct render", "direct", shuffled(times, 1));
  await compare("shuffled (seed 2), GSAP timeline.seek", "seek", shuffled(times, 2));
  await compare("forward, GSAP timeline.seek", "seek", times);

  // A fresh page that jumps straight to one frame must match too (no hidden warm-up state).
  const cold = await browser.newPage();
  await cold.goto(harness, { waitUntil: "load" });
  const coldFrame = hash(await cold.evaluate(() => window.harness.seek(10)));
  check(coldFrame === forward[300], "cold seek to t=10 differs from the forward pass");
  console.log(`${coldFrame === forward[300] ? "PASS" : "FAIL"}  cold page, single seek to t=10`);

  check(errors.length === 0, `page errors: ${errors.join(" | ")}`);
  console.log(`${errors.length === 0 ? "PASS" : "FAIL"}  no page errors`);
  console.log(`Time: ${((performance.now() - started) / 1000).toFixed(1)} s`);
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nAll browser checks passed.");
