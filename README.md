# stickman-rig

A typed, deterministic SVG stick-figure rig for frame-accurate video. It has two-bone inverse kinematics, pose and mood libraries, walk and run cycles and seeded camera shake. It is written in TypeScript, driven by a GSAP timeline and rendered to MP4 with [HyperFrames](https://github.com/heygen-com/hyperframes).

![16-second demo: poses, two-bone IK, gait cycles, moods, seeded camera shake](docs/demo.gif)

[Full-quality demo video (MP4, 16 s, 1080×1080)](docs/demo.mp4)

> **AI-assisted.** The code in this repository was generated with Claude Code (Anthropic) under my direction. [docs/PROVENANCE.md](docs/PROVENANCE.md) lists what was AI-generated, what is third-party and what my own part was.

## Why this exists

I make short animated videos in a local "AI video studio" where every video is a web page rendered frame by frame. The renderer pauses a GSAP timeline, seeks it to t = 0, 1/30, 2/30, … and screenshots each frame, often in several browser processes at once. That only works if **every frame is a pure function of time**: no `Math.random()`, no state left behind by the previous frame.

This project takes the stick-figure character system from my *Stickman Escape* reels and turns it into a standalone library built around that rule. The original was project-specific: global scripts, a Python code generator and no tests.

## Features

- **Two-bone IK** for hands and feet. It is analytic (law of cosines) and bends elbows and knees outwards. Out of reach, the limb stretches towards the target.
- **Keyframe track model**: numeric channels, GSAP-compatible easing, procedural "driver" segments, and O(log n) sampling via binary search with cached start values.
- **Character API**: 12 poses, 11 moods (mouth, brows, eyes), blinking, walk and run cycles with body bob, waving, seeded scarf flutter, and a camera with zoom and seeded shake.
- **No hidden state**: `sample(t)` is pure, so the motion is unit-tested in Node without a browser, and a frame is identical whatever order frames are rendered in.
- **GSAP only as a clock**: one tween drives everything through a property setter, so it keeps working when GSAP suppresses callbacks during `seek()`.
- **Strict TypeScript** (TS 7: `strict`, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`). Node runs the sources directly and esbuild bundles them for the browser.

## Quick start

Requirements:
- Node.js 22.18 or later, which runs TypeScript files natively.
- For the browser check: Chrome, or the Chrome that HyperFrames downloads on first use. Set `CHROME_PATH` to override.
- For rendering only: FFmpeg on `PATH`.

```bash
git clone https://github.com/Manaf7775/stickman-rig.git
cd stickman-rig
npm install
npm test               # 46 unit tests in Node, no browser needed
npm run typecheck      # tsc --noEmit, strict
npm run test:browser   # every frame of the demo in headless Chrome, in 4 seek orders
npm run check          # HyperFrames lint of the demo composition
npm run render         # renders docs/demo.mp4
```

npm 11 may warn that esbuild's install script was not run. You can ignore this: esbuild's platform binary arrives as an optional dependency, and the build works without approving any scripts.

| Script | What it does |
| --- | --- |
| `npm run build` | Bundles `src/browser.ts` to `demo/assets/vendor/stickman-rig.js` (global `StickmanRig`) and copies GSAP next to it |
| `npm test` | Node's built-in test runner on `test/*.test.ts` |
| `npm run test:browser` | Builds, then `scripts/browser-check.mjs`: 480 frames forwards, backwards, shuffled, via `timeline.seek`, and from a cold page |
| `npm run preview` | Opens the HyperFrames preview of `demo/` |
| `npm run snapshot` | PNG frames at key moments (`demo/.hyperframes/artifacts/snapshots`) |
| `npm run render` | MP4 render of the demo |
| `npm run verify` | typecheck + unit tests + browser check + HyperFrames check |

## Using the API

The package is not published to npm. Import from `src/` (ES modules) or load the IIFE bundle, which exposes the global `StickmanRig`.

```ts
import { RigChoreography, CameraChoreography, applyCamera, applyRigState, bindToTimeline, createRig } from "./src/index.ts";

// 1. Describe the motion (pure, no DOM)
const hero = new RigChoreography({ x: 540, y: 640, scale: 1.6 }); // hip position in px, px per rig unit
hero.wave(0.5, 2);                                                 // raise the hand, wave the forearm
hero.reach("R", { x: 70, y: -40 }, 2.2);                           // IK to a fixed point
hero.follow("R", (t) => ({ x: 60 + 40 * Math.sin(t), y: -90 }), 3, 6); // IK solved every frame
hero.gait("run", 6, 8);
hero.moveTo(820, 640, 6, 2);
hero.mood("scared", 8.2);
const camera = new CameraChoreography();
camera.shake(8.3, 0.4, { seed: 7 });

// 2. Draw it: one clock tween on a paused GSAP timeline calls render(t)
const rig = createRig(document, "hero", { accent: "#FF5A1F" });
stage.append(rig.svg);
bindToTimeline(gsap.timeline({ paused: true }), 10, (t) => {
  applyRigState(rig, hero.sample(t));
  applyCamera(stage, camera.sample(t));
});
```

Rig units: the hip is at (0, 0) and the feet are at y = 130; y grows downwards as in SVG. A joint angle of 0 means the limb hangs straight down, and positive angles turn clockwise.

## Project structure

```
src/
  math.ts, rng.ts, easing.ts   numeric helpers, seeded LCG, GSAP-compatible easing
  skeleton.ts                  joints, pivots, bone lengths
  ik.ts                        two-bone IK and forward kinematics
  poses.ts, moods.ts, gait.ts  data: poses, facial expressions, walk/run cycles
  track.ts                     keyframe/driver channels sampled as a pure function of time
  choreography.ts, camera.ts   character and camera APIs on top of Track
  svg-rig.ts                   DOM layer: builds the SVG, draws a RigState
  timeline.ts                  GSAP clock binding (the only GSAP-aware code)
  demo/scene.ts                the 16 s demo film (pure description + DOM mount)
  index.ts, browser.ts         public API, browser bundle entry
test/                          46 unit tests (node:test) + browser harness
scripts/                       build (esbuild) and browser determinism check (puppeteer-core)
demo/                          HyperFrames project: index.html + compositions/
docs/                          architecture, test report, provenance, demo video
```

## How it works

```
choreography (pure)  ──sample(t)──▶  RigState  ──applyRigState──▶  SVG DOM
        ▲                                                           ▲
   pose / reach / follow / gait / mood …        GSAP clock tween ── setter(t)
                                                        ▲
                                     HyperFrames seeks frame n → t = n / fps
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) covers the design: the layers, the IK maths, the track semantics, the determinism rules, the trade-offs, and how this differs from the original studio code.

## Testing

[docs/TEST_REPORT.md](docs/TEST_REPORT.md) has the full results. Summary from the last run:

| Check | Result |
| --- | --- |
| Type check (`tsc --noEmit`, strict) | 0 errors |
| Unit tests (Node 24, `node:test`) | 46 / 46 pass |
| Browser check (headless Chrome 152, 480 frames) | identical DOM in 4 seek orders and on a cold page; no NaN; no page errors |
| HyperFrames check | passed: 0 errors; 1 warning accepted (the demo is silent on purpose) |
| Render | 16.0 s, 1080×1080, 30 fps, 480 frames, H.264, 1.3 MB, rendered in 14.5 s |
| Render determinism | two full renders: 480 / 480 captured frames byte-identical |

During development the tests caught three real bugs, all invisible when you just play the animation in a browser:
- GSAP skipping callbacks while seeking.
- A debug overlay that kept stale DOM from the previous frame.
- GSAP rounding tweened values to 6 decimals.

The [test report](docs/TEST_REPORT.md#bugs-found-by-the-tests) describes each one.

## Origin and credits

This was extracted from the *Stickman Escape* interactive reel series, produced in my local AI video studio (HyperFrames and GSAP on Windows, using only free tools). Third-party software:
- [GSAP](https://gsap.com) 3.15 under its Standard "no charge" licence. It is installed from npm, not redistributed here.
- [HyperFrames](https://github.com/heygen-com/hyperframes) 0.10.4 (Apache-2.0).
- TypeScript (Apache-2.0), esbuild (MIT) and puppeteer-core (Apache-2.0).
- The demo render uses the fonts Inter and JetBrains Mono (SIL OFL 1.1), bundled with HyperFrames.

## Licence

[MIT](LICENSE) for the code in this repository.
