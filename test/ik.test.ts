import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LIMBS, forwardLimb, limbReach, limbRoot, solveLimb, type Limb } from "../src/ik.ts";
import { distance } from "../src/math.ts";
import { createRng } from "../src/rng.ts";
import { assertClose, assertSameAngle } from "./helpers.ts";

/** Seeded random points inside the limb's reachable ring. */
function reachableTargets(limb: Limb, count: number, seed: number) {
  const rng = createRng(seed);
  const root = limbRoot(limb);
  const { min, max } = limbReach(limb);
  return Array.from({ length: count }, () => {
    const r = min + 0.01 + (max - min - 0.02) * rng();
    const a = rng() * 2 * Math.PI;
    return { x: root.x + r * Math.cos(a), y: root.y + r * Math.sin(a) };
  });
}

describe("solveLimb", () => {
  for (const limb of LIMBS) {
    it(`${limb}: forward kinematics of the solution lands on the target (500 seeded targets)`, () => {
      for (const target of reachableTargets(limb, 500, 99)) {
        const solution = solveLimb(limb, target);
        assert.equal(solution.reachable, true);
        const { end } = forwardLimb(limb, solution.upper, solution.lower);
        assertClose(distance(end, target), 0, 1e-6, `${limb} end-effector error for (${target.x}, ${target.y})`);
      }
    });
  }

  // Out of reach, the solver keeps its 0.5-unit margin (as the original did), so the limb is
  // nearly but not perfectly straight: the end lands within ~3° of the line to the target.
  it("stretches towards a target that is out of reach", () => {
    for (const limb of LIMBS) {
      const root = limbRoot(limb);
      const target = { x: root.x + 300, y: root.y - 200 };
      const solution = solveLimb(limb, target);
      assert.equal(solution.reachable, false);
      const { end } = forwardLimb(limb, solution.upper, solution.lower);
      const aim = Math.atan2(target.y - root.y, target.x - root.x);
      const got = Math.atan2(end.y - root.y, end.x - root.x);
      assertClose(got, aim, 0.055, `${limb} direction (rad)`);
      assert.ok(distance(root, end) > limbReach(limb).max - 1, "limb should be nearly straight");
    }
  });

  it("bends elbows and knees outwards", () => {
    // Target straight below the root: the only bend is sideways, so the side is unambiguous.
    for (const limb of LIMBS) {
      const root = limbRoot(limb);
      const { joint } = (() => {
        const s = solveLimb(limb, { x: root.x, y: root.y + 80 });
        return forwardLimb(limb, s.upper, s.lower);
      })();
      const outwards = limb === "L" || limb === "FL" ? joint.x < root.x : joint.x > root.x;
      assert.ok(outwards, `${limb} joint at x=${joint.x} should bend away from x=${root.x}`);
    }
  });

  it("is mirror-symmetric between left and right limbs", () => {
    for (const [left, right] of [["L", "R"], ["FL", "FR"]] as const) {
      for (const t of reachableTargets(right, 200, 5)) {
        const r = solveLimb(right, t);
        const l = solveLimb(left, { x: -t.x, y: t.y });
        assertSameAngle(r.upper, -l.upper, 1e-6, `${right} upper`);
        assertSameAngle(r.lower, -l.lower, 1e-6, `${right} lower`);
      }
    }
  });

  it("returns angles inside each joint's window, so tweens never spin the long way", () => {
    for (const limb of LIMBS) {
      const lo = limb === "L" || limb === "FL" ? -90 : -270;
      for (const t of reachableTargets(limb, 300, 17)) {
        const s = solveLimb(limb, t);
        assert.ok(s.upper > lo && s.upper <= lo + 360, `${limb} upper ${s.upper}`);
        assert.ok(s.lower > -180 && s.lower <= 180, `${limb} lower ${s.lower}`);
      }
    }
  });

  it("reproduces the original studio solver on a reference target", () => {
    // AI Studio esc.js: ESC.solve("R", 60, -60) for the right arm.
    const s = solveLimb("R", { x: 60, y: -60 });
    const { end } = forwardLimb("R", s.upper, s.lower);
    assertClose(end.x, 60, 1e-9, "x");
    assertClose(end.y, -60, 1e-9, "y");
  });
});
