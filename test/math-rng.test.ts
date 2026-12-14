import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clamp, lerp, wrapDegrees } from "../src/math.ts";
import { createRng, randomBetween } from "../src/rng.ts";

describe("wrapDegrees", () => {
  it("maps any angle into (lo, lo + 360]", () => {
    for (const lo of [-270, -180, -90, 0]) {
      for (let angle = -1080; angle <= 1080; angle += 7.5) {
        const w = wrapDegrees(angle, lo);
        assert.ok(w > lo && w <= lo + 360, `wrap(${angle}, ${lo}) = ${w}`);
        assert.equal(((w - angle) % 360 + 360) % 360, 0, "must differ by whole turns");
      }
    }
  });

  it("treats the lower bound as exclusive", () => {
    assert.equal(wrapDegrees(-90, -90), 270);
    assert.equal(wrapDegrees(270, -90), 270);
    assert.equal(wrapDegrees(-180, -180), 180);
  });
});

describe("clamp / lerp", () => {
  it("clamps and interpolates", () => {
    assert.equal(clamp(5, 0, 1), 1);
    assert.equal(clamp(-5, 0, 1), 0);
    assert.equal(clamp(0.25, 0, 1), 0.25);
    assert.equal(lerp(10, 20, 0.5), 15);
  });
});

describe("createRng", () => {
  it("is deterministic for a seed", () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 1000; i++) assert.equal(a(), b());
  });

  it("gives different sequences for different seeds", () => {
    const a = createRng(1);
    const b = createRng(2);
    const same = Array.from({ length: 100 }, () => a() === b()).filter(Boolean).length;
    assert.ok(same < 3);
  });

  it("stays in [0, 1)", () => {
    const rng = createRng(7);
    for (let i = 0; i < 10000; i++) {
      const v = rng();
      assert.ok(v >= 0 && v < 1, `value ${v}`);
    }
  });

  it("matches the original AI Studio generator (s * 1664525 + 1013904223) >>> 0", () => {
    // The studio's motion.js used plain multiplication; Math.imul must give the same sequence.
    let s = 123456789 >>> 0;
    const reference = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    const rng = createRng(123456789);
    for (let i = 0; i < 1000; i++) assert.equal(rng(), reference());
  });

  it("randomBetween respects its range", () => {
    const rng = createRng(3);
    for (let i = 0; i < 1000; i++) {
      const v = randomBetween(rng, -5, 5);
      assert.ok(v >= -5 && v < 5);
    }
  });
});
