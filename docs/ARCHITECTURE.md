# Architecture

## The constraint

A HyperFrames video is a web page. To render it, HyperFrames pauses the page's GSAP timelines and seeks them to t = n / fps for every frame n. It screenshots each frame and FFmpeg encodes the result.

For speed, it splits the frames across several Chrome workers. A worker can start in the middle of the film, and the preview player lets you scrub backwards.

So the picture at time t must depend on t and nothing else. That rules out:
- state carried from one frame to the next, such as "move the arm 2° further every frame";
- `Math.random()` or `Date.now()`;
- logic that only runs inside GSAP callbacks.

The whole design follows from this rule.

## Layers

```mermaid
flowchart LR
  subgraph pure["Pure TypeScript, no DOM (tested in Node)"]
    data["Data<br/>skeleton · poses · moods · gaits"]
    ik["Two-bone IK<br/>ik.ts"]
    track["Track&lt;C&gt;<br/>keyframes + drivers"]
    choreo["RigChoreography<br/>CameraChoreography"]
    data --> choreo
    ik --> choreo
    track --> choreo
  end
  subgraph dom["Browser"]
    svg["svg-rig.ts<br/>createRig · applyRigState · applyCamera"]
    clock["timeline.ts<br/>bindToTimeline (GSAP clock)"]
  end
  hf["HyperFrames<br/>seek → screenshot → FFmpeg"]
  choreo -- "sample(t) → RigState" --> svg
  clock -- "render(t)" --> svg
  hf -- "timeline.seek(n / fps)" --> clock
```

| Layer | Files | Knows about |
| --- | --- | --- |
| Maths and data | `math.ts`, `rng.ts`, `easing.ts`, `skeleton.ts`, `poses.ts`, `moods.ts`, `gait.ts` | numbers only |
| Kinematics | `ik.ts` | skeleton data |
| Motion model | `track.ts`, `choreography.ts`, `camera.ts` | the layers above; returns plain objects |
| Drawing | `svg-rig.ts` | the DOM (`Document`, SVG elements) |
| Clock | `timeline.ts` | a minimal `TimelineLike` interface, not GSAP itself |
| Demo | `demo/scene.ts`, `demo/` | everything; HyperFrames loads it |

Only `svg-rig.ts` and `demo/scene.ts` touch the DOM. No library file imports GSAP: `bindToTimeline` receives the timeline as a parameter. As a result, 46 unit tests run in Node in about half a second, with no browser.

## The rig

The figure is drawn front-on in its own coordinate system ("rig units"):
- The hip is the origin and the feet stand on y = 130.
- The head is centred at (0, −150) with radius 42.
- y points down, as in SVG.

The skeleton is a hierarchy of SVG `<g>` groups. Each group rotates about a fixed pivot:

```
svg ─ figure ─ legL / legR (pivot 0,0) ─ shinL / shinR (pivot 0,65, in the thigh's frame)
             └ body (rotates about the hip; bob moves it up and down, the legs stay planted)
                ├─ spine, scarf
                ├─ head (pivot 0,−104)
                └─ armL / armR (pivot 0,−98) ─ foreL / foreR (pivot 0,−43, in the arm's frame)
```

A joint angle of 0° means the bone hangs straight down; positive angles rotate clockwise on screen. Bone lengths come from the original artwork: upper arm 55, forearm 57, thigh 65 and shin 65.

## Two-bone IK (`ik.ts`)

To put a hand on a target point, `solveLimb` works as follows:

1. Measure the distance d from the shoulder to the target. Clamp it to the reachable ring [|a − b| + 0.5, a + b − 0.5]. The 0.5 margin keeps `acos` away from ±1, where it becomes unstable.
2. Use the law of cosines to get the angle between the shoulder-to-target line and the upper bone:
   `cos(offset) = (a² + d² − b²) / (2·a·d)`.
3. That gives two mirror-image elbow positions, base ± offset. Left limbs keep the one whose elbow points further left and right limbs the one further right, so elbows and knees always bend outwards. This is the same rule the original hand-tuned code used.
4. Aim the forearm at the **real** target, not the clamped one. When the target is out of reach, the arm stretches towards it rather than stopping short in an arbitrary direction.
5. Convert directions to joint rotations. A rotation r turns the "hanging" vector (0, 1) into direction r + 90°, so `upper = dir − 90°` and `lower = lowerDir − upperDir`.
6. Put each angle into a fixed 360° window with `wrapDegrees(angle, lo)`, which maps the angle into (lo, lo + 360]:
   - left arm: (−90°, 270°]
   - right arm: (−270°, 90°]
   - forearm, relative to the arm: (−180°, 180°]

   Without windows, a hand moving through the 180° seam would make a tween go the long way round, spinning the arm a full turn.

`forwardLimb` is the inverse: it turns joint angles into an elbow and hand position. The tests use it as an oracle. For 500 seeded random targets per limb, `forwardLimb(solveLimb(target))` lands within 1e-6 of every reachable target.

## Track: animation as data (`track.ts`)

`Track<C>` holds numeric channels, such as `armR`, `x` or `eyeScale`. Each channel has a list of segments sorted by start time:
- **Keyframe segment**: ease from whatever the value was at `start` to `target` by `end`, using a GSAP-compatible ease function.
- **Driver segment**: the value is `drive(t)` on [start, end] and stays at `drive(end)` afterwards. `follow` (IK every frame) and the gait's body bob use these.

The value at time t comes from the **last segment that has started by t**, found by binary search. A segment that starts while another is still running takes over from wherever that one had got to. This is the behaviour of GSAP's `overwrite: "auto"`, and how an animator expects "now do this" to behave.

To know the value at which each segment starts, the track computes every segment's start value once, in a single forward pass. It caches the results and clears the cache when segments are added. So `valueAt(t)` is O(log n) and does not depend on which times were sampled before. A test samples a track in shuffled order and compares the results with forward order, and another checks that 5,000 segments sample quickly.

The track also rejects bad input early:
- non-finite values or times throw;
- an unknown channel name throws;
- a negative duration throws.

A typo fails when the scene is described, rather than drawing NaN at frame 300.

## Choreography (`choreography.ts`, `camera.ts`)

`RigChoreography` is the character API. Each method writes segments into one `Track`:

| Method | Writes |
| --- | --- |
| `pose(name, at)` | eases all 10 joints to a named pose (12 are built in) |
| `reach(limb, target, at)` | solves IK once and eases the two joints there |
| `follow(limb, path, from, to)` | driver segments: IK solved for every sampled time, so the hand stays exactly on a moving path |
| `gait("walk" \| "run", from, to)` | alternating step poses, a lean, and a driver that bobs the body |
| `moveTo(x, y, at, duration)` | placement in scene pixels |
| `mood(name, at)` | brows, eye scale and mouth shape (cross-fades the 4 mouth shapes) |
| `blink(at)`, `wave(from, to)`, `flutter(from, to, {seed})` | small loops; flutter uses the seeded RNG |

`sample(t)` turns the track's values into a `RigState`, a plain object that `applyRigState` draws. `CameraChoreography` works the same way for x, y, rotation and zoom. Its shake is a series of seeded keyframes at 34 ms spacing that decay to zero.

Randomness always comes from `createRng(seed)`, a 32-bit linear congruential generator. It uses the Numerical Recipes constants and `Math.imul`, which keeps the arithmetic exact. The same seed gives the same shake on every machine.

## Drawing (`svg-rig.ts`)

`createRig` builds the SVG once. On every call, `applyRigState` writes **every** value it controls:
- joint transforms;
- the body bob;
- eye scale;
- brow angles;
- mouth opacities;
- scarf rotation;
- placement.

It never skips a value because it "has not changed". Skipping would make the DOM depend on what was drawn before, which is the bug described in the [test report](TEST_REPORT.md#bugs-found-by-the-tests).

Numbers go through `fmt()`, which rounds to 3 decimals and throws on NaN or Infinity. Byte-identical frames need a stable text form for each number.

## The clock (`timeline.ts`)

```ts
const clock = { get time() { return current; }, set time(v) { current = v; render(quantizeTime(v)); } };
timeline.to(clock, { time: duration, duration, ease: "none", lazy: false }, 0);
```

One linear tween animates `clock.time` from 0 to the film's length. Two details matter, and the tests caught both:

1. **A setter, not `onUpdate`.** `timeline.seek(t)` suppresses callbacks by default, and HyperFrames seeks both with and without `suppressEvents`. A tweened property is always written, so the setter runs however the timeline is moved. `lazy: false` makes the first render happen immediately.
2. **Quantised time.** GSAP writes tweened numbers rounded to 6 decimals, so frame 17 at 30 fps reaches the clock as 0.566667, not 17/30 = 0.56666…. A frame drawn through GSAP and the same frame drawn at the exact time then differed by 0.001 px in a few coordinates, which broke byte-identical output. `quantizeTime` puts every render path on the same 1 µs grid, far below one frame. A unit test measures GSAP's rounding directly.

## The demo (`src/demo/scene.ts`, `demo/`)

The 16-second film is itself built on the library:
- `buildDemo()` describes it with pure function calls and returns `{ hero, camera, overlay, readout }`.
- `mountDemo()` creates the DOM, including the IK debug overlay (target ring, bone polyline, joint readout).
- `demo/compositions/stage.html` binds it to a GSAP timeline that HyperFrames controls.
- `demo/compositions/hud.html` is plain HyperFrames and GSAP. It holds the section titles, the timings of which come from the exported `SECTIONS` table, so labels and motion stay in sync.

The same `buildDemo()` runs in three places:
- the Node tests (every frame finite, the hand on the IK target);
- the browser check;
- the HyperFrames render.

## Testing strategy

| Level | Tool | What it proves |
| --- | --- | --- |
| Unit | `node:test`, TypeScript run natively by Node | maths, IK round trip, easing against `gsap.parseEase`, track semantics, choreography outputs, clock binding with real GSAP |
| Browser | `scripts/browser-check.mjs` (puppeteer-core) | every frame's DOM is identical forwards, backwards, shuffled, via `timeline.seek`, and on a fresh page |
| Composition | `hyperframes check` | the render contract: timelines registered, no layout overflow, text contrast, minimum type size, readable durations |
| Output | `hyperframes render` twice | captured frames byte-identical across two full parallel renders |

## How this differs from the original

The rig comes from the *Stickman Escape* episodes. There it was three global scripts (`STICK`, `ESC`, `SM`) and a 1,300-line Python generator that wrote the SVG markup into each scene's HTML. That code worked for its films, but:
- **It had no tests.** The IK, poses and moods could only be checked by rendering a video and watching it.
- **Motion was written as GSAP tweens.** It was spread across scene files, so it could not be inspected without a browser. Here the motion is data, and `sample(t)` is plain TypeScript.
- **Some helpers used `onUpdate` callbacks.** This version never relies on callbacks.
- **It was untyped JavaScript with string-keyed poses.** Here pose and mood names are typed unions, and bad input throws.

The rewrite keeps:
- the bone lengths and pivots;
- the pose angles;
- the outward-bend rule;
- the 0.5 reach margin;
- the angle windows;
- the 34 ms shake step;
- the visual design.

It drops the walking "run" pose, which the gait module replaces. It also leaves out everything specific to the episodes, such as caves, trucks and props.

## Known limitations

- **Front-facing only.** There is no profile view or depth ordering, and limbs cannot pass behind the body.
- **IK in torso space.** Hand targets are in rig units relative to the hip with the torso upright. If the body leans (the run cycle leans it 9°), a `follow` target is off by that rotation. Fixing it would need the torso angle fed into `solveLimb`.
- **Not quite straight at full reach.** Because of the 0.5 margin, a fully stretched arm keeps a slight bend: about 11° at the elbow, with the upper arm about 5.5° off the line to the target. The hand can sit up to about 3° off that line. The test allows 0.055 rad and explains why.
- **No spline paths.** Keyframes ease between two values. Paths are possible through `follow` and a function of t, but there is no path editor.
- **One character per `RigChoreography`.** That is fine for this film, but a crowd would want shared pose data.
