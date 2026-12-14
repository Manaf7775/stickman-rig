# Test report

Every result below comes from a command that was actually run on 14 Dec 2026. Nothing is estimated.

Two full runs were made:
- On a fresh export of the repository: `npm ci`, then `npm run verify`. All stages passed.
- In place, after one code comment and one unit test were corrected (see bug 3): `npm run verify` again. All stages passed.

## Environment

| Item | Version |
| --- | --- |
| OS | Windows 11 Pro 10.0.26300 |
| CPU / GPU | AMD Ryzen 7 9800X3D / AMD Radeon RX 9070 XT (the HyperFrames render used Chrome's software GPU path) |
| Node.js / npm | 24.22.3 / 11.19.1 |
| TypeScript | 7.0.2 |
| esbuild | 0.28.2 |
| GSAP | 3.15.1 |
| HyperFrames | 0.10.4 |
| puppeteer-core | 25.19.0 |
| Browser for `test:browser` | chrome-headless-shell 152.0.7977.30, found in the HyperFrames browser cache |
| Browser for `hyperframes check` | chrome-headless-shell 158.0.8127.88, managed by HyperFrames |
| FFmpeg | 9.0.2 (gyan.dev full build) |

## Results

### Clean install

The staged files were exported to an empty folder with `git checkout-index`, without `node_modules` or build output. Then:

| Command | Result |
| --- | --- |
| `npm ci` | 80 packages installed in 5.5 s (from a warm local npm cache) |
| `npm run verify` | all four stages passed in 12.5 s |

npm 11 printed one warning: esbuild's `postinstall` script was not run, because `allowScripts` does not cover it. The build works without it, since npm installs esbuild's platform binary as an optional dependency. No install scripts were approved.

### Type check: `npm run typecheck`

`tsc --noEmit` exits 0 with no diagnostics. Compiler settings: strict, `noUncheckedIndexedAccess`, `noImplicitOverride`, `verbatimModuleSyntax` and `erasableSyntaxOnly`.

### Unit tests: `npm test`

Node's built-in runner runs the TypeScript files directly.

```
ℹ tests 46
ℹ suites 10
ℹ pass 46
ℹ fail 0
ℹ duration_ms 567
```

| Suite | Tests | What is covered |
| --- | --- | --- |
| `solveLimb` | 9 | IK round trip for 4 limbs × 500 seeded random targets, within 1e-6; out-of-reach stretching; outward bend; left/right mirror symmetry; angle windows; a reference target from the original studio solver |
| `wrapDegrees`, `clamp / lerp` | 3 | angle wrapping, including the exclusive lower bound |
| `createRng` | 5 | determinism; different seeds give different sequences; range [0, 1); same output as the original generator; `randomBetween` |
| `easing` | 3 | all 15 named eases match `gsap.parseEase` at 101 points each; endpoints are 0 and 1; unknown names throw instead of falling back to linear |
| `Track` | 10 | interpolation; chaining; overlap takeover; equal start times; out-of-order insertion; drivers; sampling-order independence; input validation; 5,000 segments sampled quickly |
| `gaitSteps` | 2 | step frames alternate with no timing drift; a non-positive step is rejected |
| `RigChoreography` | 7 | pose, reach, follow (hand on a moving target on every frame), mood (exactly one visible mouth), blink, seeded flutter, camera shake settling to rest |
| `demo choreography` | 3 | every value finite on all 480 frames; backward sampling identical to forward; hand on the IK target whenever reachable |
| `bindToTimeline` | 4 | a fake timeline, and a **real paused GSAP timeline** moved with `seek(t)`, `seek(t, false)` and `totalTime(t)` to times out of order; GSAP's real value rounding measured over 3,000 frame times; a zero duration rejected |

### Browser determinism check: `npm run test:browser`

The demo is loaded in headless Chrome. Every frame's drawn DOM (the stage `innerHTML`) is hashed with SHA-256 and compared across five ways of reaching that frame:

```
PASS  forward pass: 480 frames at 30 fps, 401 distinct, no NaN
PASS  backward, direct render: 480 frames, 0 mismatches
PASS  shuffled (seed 1), direct render: 480 frames, 0 mismatches
PASS  shuffled (seed 2), GSAP timeline.seek: 480 frames, 0 mismatches
PASS  forward, GSAP timeline.seek: 480 frames, 0 mismatches
PASS  cold page, single seek to t=10
PASS  no page errors
All browser checks passed.
```

The whole command takes about 2.7 s, including the build and Chrome start-up. 401 of the 480 frames are distinct. The other 79 repeat an earlier frame, which is expected: the figure holds still at those moments.

### Composition check: `npm run check`

`hyperframes check demo` passed:
- **Layout:** 0 issues.
- **Motion:** 0 errors, 0 warnings.
- **Contrast:** 20 of 20 text checks pass WCAG AA.
- **Craft:** 1 warning, `film_silent`. The demo deliberately has no audio track, because it is a technical demonstration.

`hyperframes check` leaves a "warm check" helper (Node plus headless Chrome) running for five minutes, to speed up the next check. This is HyperFrames behaviour, not a leak in this project.

### Render: `npm run render`

| Property | Value |
| --- | --- |
| Output | `docs/demo.mp4` |
| Video | H.264 High, 1080×1080, yuv420p, 30 fps, 480 frames, 16.000 s, no audio |
| Size | 1,386,743 bytes |
| Render time | 14.5 s for the 16 s film |

`docs/demo.gif` (480 px wide, 12 fps) and `docs/poster.png` (the frame at 4.4 s) were made from this MP4 with FFmpeg.

The snapshots at 1, 4.4, 5.3, 7.4, 10.6, 12.45, 12.95 and 15 s were inspected visually: the IK overlay, gait, moods, camera shake and end card all look right.

### Render determinism

| Test | Result |
| --- | --- |
| Two full renders to PNG sequences, frames captured by parallel workers | **480 of 480 PNGs byte-identical** (about 12.3–12.8 s per render) |
| Two full renders to MP4 | 467 of 480 decoded frames identical. The 13 that differ (frames 33–45) are at PSNR ≈ 69 dB and SSIM (Y) 1.000000: rounding noise from the H.264 encoder, not from the scene |

So the scene is deterministic down to the pixel. Byte-identical MP4 files would also need the encoder pinned to a single thread, which was not attempted.

## Bugs found by the tests

None of these is visible when you play the animation in a browser. Each one would only have shown up as wrong or flickering frames in a parallel render.

1. **GSAP skipped the clock while seeking.**
   - *Caught by:* the `bindToTimeline` test with a real GSAP timeline in Node.
   - *Symptom:* the first version updated the scene from an `onUpdate` callback, and `timeline.seek(t)` rendered nothing.
   - *Cause:* `seek()` suppresses callbacks by default. HyperFrames uses both `seek(t)` and `seek(t, false)`.
   - *Fix:* the clock became a tweened accessor property, whose setter always runs, with `lazy: false`.
   - *Regression tests:* the test now covers all three ways of moving the timeline.
2. **The debug overlay kept stale DOM.**
   - *Caught by:* the browser check, with 103–347 mismatched frames when going backwards or shuffled (on the earlier 14 s cut of the demo).
   - *Cause:* the IK overlay (bones, target ring) was only redrawn `if (ik > 0)`. A frame after the IK section still showed whatever the last IK frame had drawn.
   - *Fix:* redraw on every frame. When the overlay is hidden it is drawn at opacity 0. A comment in `scene.ts` explains why.
3. **GSAP rounds tweened values to 6 decimals.**
   - *Caught by:* the browser check, with 91 frames mismatched between `timeline.seek` and the direct render (on the 14 s cut).
   - *Cause:* GSAP's renderer rounds tweened numbers to 6 decimals, so the clock received `0.566667` for frame 17 while the direct path drew the exact 17/30. That moved some coordinates by 0.001 px.
   - *Fix:* `quantizeTime` (1 µs) on the direct path, and defensively in the clock setter too.
   - *Regression test:* a unit test seeks a real GSAP timeline to 3,000 frame times and checks that GSAP's value equals `quantizeTime(t)` each time.
   - *Correction:* the first write-up blamed GSAP's 7-decimal *time* rounding. Checking it showed that the 6-decimal *value* rounding was the cause. The GSAP source (`_renderPlain`), the unit test above and the re-run below all confirm this.

The tests also changed two things that were not code bugs:
- **IK test tolerance.** The out-of-reach test first used a 0.02 rad tolerance and measured 0.038 rad. The cause is the deliberate 0.5-unit reach margin, which the original also had. The tolerance became 0.055 rad, with a comment explaining it; the behaviour was kept.
- **HyperFrames check findings.** The check flagged three problems, all fixed before the final render:
  - orange numbers at 2.76:1 contrast, now `#c93f0a`;
  - 24 px brand text, now 28 px;
  - an end card on screen for only 0.54 s. The film went from 14 s to 16 s.

## Mutation checks: do the tests really catch these bugs?

On the final code, each fault below was put back by hand, the relevant check was run, and the file was restored from git.

| Fault reintroduced | Result |
| --- | --- |
| IK overlay drawn only while visible (bug 2) | browser check **fails** 5 of 7 checks: 103 / 382 / 379 / 103 mismatched frames and the cold-page seek |
| `quantizeTime` removed from the harness's direct render (bug 3) | browser check **fails** both GSAP-seek comparisons with 103 mismatched frames each |
| `quantizeTime` removed from the clock setter only | **still passes**, because GSAP already delivers values on the 1 µs grid. The setter's quantisation is a defensive guarantee, not the fix itself |
| outward-bend comparison in `solveLimb` flipped | unit tests **fail**: 45 pass, 1 fails ("bends elbows and knees outwards") |

## Not tested

- **Other systems.** Linux and macOS have not been tested. The CI workflow (`.github/workflows/ci.yml`: typecheck, unit tests and browser check on Ubuntu with Node 24) has **not run yet**, because the repository has not been pushed.
- **Older Node versions.** Only Node 24.22.3 was used. The `>=22.18` engines field is based on when Node turned on TypeScript type stripping by default, not on a test run.
- **Real user interaction.** `npm run preview` was not used interactively during this session.
