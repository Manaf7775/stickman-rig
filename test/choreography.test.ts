import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CameraChoreography } from "../src/camera.ts";
import { RigChoreography } from "../src/choreography.ts";
import { GAITS, gaitSteps } from "../src/gait.ts";
import { forwardLimb } from "../src/ik.ts";
import { distance } from "../src/math.ts";
import { MOUTHS } from "../src/moods.ts";
import { POSES } from "../src/poses.ts";
import { JOINTS } from "../src/skeleton.ts";
import { DEMO_DURATION, buildDemo, ikTarget } from "../src/demo/scene.ts";
import { assertClose, frameTimes } from "./helpers.ts";

const HOME = { x: 0, y: 0, scale: 1 };

describe("gaitSteps", () => {
  it("covers the range with alternating frames and no drift", () => {
    const steps = gaitSteps(1, 2.5, 0.16, GAITS.run.frames);
    assert.equal(steps.length, 10);
    steps.forEach((s, k) => {
      assert.equal(s.start, 1 + k * 0.16, "start = from + k * step exactly");
      assert.equal(s.pose, GAITS.run.frames[k % 2]);
    });
    const last = steps.at(-1);
    assert.ok(last);
    assertClose(last.start + last.duration, 2.5, 1e-12, "last step ends at `to`");
  });

  it("rejects a non-positive step", () => {
    assert.throws(() => gaitSteps(0, 1, 0, GAITS.walk.frames), RangeError);
  });
});

describe("RigChoreography", () => {
  it("reaches a pose at the end of its tween", () => {
    const hero = new RigChoreography(HOME);
    hero.pose("cheer", 1, 0.5);
    const state = hero.sample(1.5);
    for (const [joint, angle] of Object.entries(POSES.cheer)) {
      assert.equal(state.joints[joint as keyof typeof state.joints], angle);
    }
  });

  it("reach() puts the hand on the target", () => {
    const hero = new RigChoreography(HOME);
    const target = { x: 70, y: -40 };
    hero.reach("R", target, 0, 0.3);
    const { joints } = hero.sample(0.3);
    const { end } = forwardLimb("R", joints.armR, joints.foreR);
    assertClose(distance(end, target), 0, 1e-6, "hand error");
  });

  it("follow() keeps the hand on a moving target on every frame", () => {
    const hero = new RigChoreography(HOME);
    const path = (t: number) => ({ x: 40 + 30 * Math.cos(t * 3), y: -80 + 30 * Math.sin(t * 3) });
    hero.follow("R", path, 0, 2);
    for (const t of frameTimes(2, 60)) {
      const { joints } = hero.sample(t);
      const { end } = forwardLimb("R", joints.armR, joints.foreR);
      assertClose(distance(end, path(t)), 0, 1e-6, `hand error at t=${t}`);
    }
  });

  it("mood() ends with exactly one visible mouth", () => {
    const hero = new RigChoreography(HOME, "stand", "calm");
    hero.mood("scared", 0);
    const { mouths, eyeScale } = hero.sample(1);
    assert.deepEqual(MOUTHS.filter((m) => mouths[m] === 1), ["open"]);
    assert.equal(MOUTHS.filter((m) => mouths[m] === 0).length, 3);
    assert.equal(eyeScale, 1.3);
  });

  it("blink() closes and reopens the eyes", () => {
    const hero = new RigChoreography(HOME);
    hero.blink(1);
    assert.equal(hero.sample(1.06).blink, 0.1);
    assert.equal(hero.sample(1.2).blink, 1);
  });

  it("flutter() is reproducible from its seed", () => {
    const a = new RigChoreography(HOME);
    const b = new RigChoreography(HOME);
    const c = new RigChoreography(HOME);
    a.flutter(0, 2, { seed: 3 });
    b.flutter(0, 2, { seed: 3 });
    c.flutter(0, 2, { seed: 4 });
    const times = frameTimes(2, 30);
    assert.deepEqual(times.map((t) => a.sample(t).scarf), times.map((t) => b.sample(t).scarf));
    assert.notDeepEqual(times.map((t) => a.sample(t).scarf), times.map((t) => c.sample(t).scarf));
  });

  it("camera shake settles back to rest", () => {
    const camera = new CameraChoreography();
    const end = camera.shake(1, 0.4, { seed: 7 });
    assert.notDeepEqual(camera.sample(1.1), { x: 0, y: 0, rotation: 0, zoom: 1 });
    assert.deepEqual(camera.sample(end), { x: 0, y: 0, rotation: 0, zoom: 1 });
  });
});

describe("demo choreography", () => {
  const demo = buildDemo();
  const times = frameTimes(DEMO_DURATION, 30);

  it("produces finite values on every frame at 30 fps", () => {
    for (const t of times) {
      const s = demo.hero.sample(t);
      const numbers = [
        ...JOINTS.map((j) => s.joints[j]),
        s.placement.x, s.placement.y, s.placement.scale, s.bob, s.scarf, s.blink, s.eyeScale, s.mouthScale,
        s.brows.left, s.brows.right, s.brows.lift, ...MOUTHS.map((m) => s.mouths[m]),
        ...Object.values(demo.camera.sample(t)),
      ];
      for (const n of numbers) assert.ok(Number.isFinite(n), `non-finite value at t=${t}`);
    }
  });

  it("is identical when frames are sampled backwards", () => {
    const forward = times.map((t) => JSON.stringify([demo.hero.sample(t), demo.camera.sample(t), demo.readout(t)]));
    const fresh = buildDemo();
    const backward = [...times].reverse().map((t) => JSON.stringify([fresh.hero.sample(t), fresh.camera.sample(t), fresh.readout(t)]));
    assert.deepEqual(backward.reverse(), forward);
  });

  it("keeps the hand on the IK target whenever it is in reach", () => {
    let checked = 0;
    for (const t of times.filter((t) => t >= 3.6 && t <= 6.35)) {
      const target = ikTarget(t);
      const { joints } = demo.hero.sample(t);
      const { end } = forwardLimb("R", joints.armR, joints.foreR);
      if (distance({ x: 0, y: -98 }, target) <= 111.5) {
        assertClose(distance(end, target), 0, 1e-6, `IK error at t=${t}`);
        checked++;
      }
    }
    assert.ok(checked > 40, `expected many reachable frames, got ${checked}`);
  });
});
