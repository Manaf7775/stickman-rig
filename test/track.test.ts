import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createRng } from "../src/rng.ts";
import { Track } from "../src/track.ts";
import { assertClose } from "./helpers.ts";

describe("Track", () => {
  it("returns the initial value before any segment", () => {
    const track = new Track({ a: 5 });
    track.to("a", 10, 1, 1, "none");
    assert.equal(track.valueAt("a", 0), 5);
    assert.equal(track.valueAt("a", -3), 5);
  });

  it("interpolates with the ease and holds the target afterwards", () => {
    const track = new Track({ a: 0 });
    track.to("a", 10, 1, 2, "none");
    assert.equal(track.valueAt("a", 1), 0);
    assert.equal(track.valueAt("a", 2), 5);
    assert.equal(track.valueAt("a", 3), 10);
    assert.equal(track.valueAt("a", 99), 10);
  });

  it("chains keyframes: each starts where the previous one ended", () => {
    const track = new Track({ a: 0 });
    track.to("a", 10, 0, 1, "none");
    track.to("a", 20, 2, 1, "none");
    assert.equal(track.valueAt("a", 1.5), 10);
    assert.equal(track.valueAt("a", 2.5), 15);
  });

  it("an overlapping keyframe takes over from the in-flight value", () => {
    const track = new Track({ a: 0 });
    track.to("a", 100, 0, 2, "none"); // at t=1 it is at 50
    track.to("a", 0, 1, 1, "none"); // starts from 50
    assert.equal(track.valueAt("a", 1), 50);
    assert.equal(track.valueAt("a", 1.5), 25);
    assert.equal(track.valueAt("a", 2), 0);
  });

  it("with equal start times, the later call wins", () => {
    const track = new Track({ a: 0 });
    track.to("a", 10, 1, 0, "none");
    track.to("a", 20, 1, 0, "none");
    assert.equal(track.valueAt("a", 1), 20);
  });

  it("keyframes may be added out of time order", () => {
    const ordered = new Track({ a: 0 });
    ordered.to("a", 1, 0, 1, "none");
    ordered.to("a", 2, 2, 1, "none");
    const shuffled = new Track({ a: 0 });
    shuffled.to("a", 2, 2, 1, "none");
    shuffled.to("a", 1, 0, 1, "none");
    for (let t = 0; t <= 3; t += 0.125) assert.equal(shuffled.valueAt("a", t), ordered.valueAt("a", t));
  });

  it("driver segments read their value from a function of time", () => {
    const track = new Track({ a: 0 });
    track.drive("a", 1, 2, (t) => t * 10);
    track.to("a", 0, 3, 1, "none");
    assert.equal(track.valueAt("a", 1.5), 15);
    assert.equal(track.valueAt("a", 2.5), 20, "holds drive(end) after the driver ends");
    assert.equal(track.valueAt("a", 3.5), 10, "next keyframe starts from the driver's value");
  });

  it("sampling is independent of the order in which times are sampled", () => {
    const build = () => {
      const track = new Track({ a: 0, b: 1 });
      const rng = createRng(1);
      for (let i = 0; i < 200; i++) {
        track.to("a", rng() * 100, rng() * 10, rng(), "power2.inOut");
        track.to("b", rng() * 100, rng() * 10, rng(), "sine.inOut");
      }
      track.drive("b", 4, 6, (t) => Math.sin(t) * 50);
      return track;
    };
    const times = Array.from({ length: 300 }, (_, i) => i / 30);
    const forward = build();
    const expected = times.map((t) => forward.sample(t));
    const shuffled = build();
    const rng = createRng(2);
    const order = [...times.keys()].sort(() => rng() - 0.5);
    for (const i of order) assert.deepEqual(shuffled.sample(times[i] ?? 0), expected[i]);
  });

  it("validates its input", () => {
    const track = new Track({ a: 0 });
    assert.throws(() => track.to("a", Number.NaN, 0, 1), RangeError);
    assert.throws(() => track.to("a", 1, 0, -1), RangeError);
    assert.throws(() => track.drive("a", 2, 1, () => 0), RangeError);
    assert.throws(() => (track as Track<string>).to("nope", 1, 0, 1), /Unknown channel/);
    assert.throws(() => new Track({ a: Number.POSITIVE_INFINITY }), RangeError);
  });

  it("reports its duration and stays fast with many segments", () => {
    const track = new Track({ a: 0 });
    for (let i = 0; i < 5000; i++) track.to("a", i, i * 0.01, 0.01, "none");
    assertClose(track.duration, 50, 1e-9);
    const started = performance.now();
    for (let f = 0; f < 1500; f++) track.valueAt("a", f / 30);
    assert.ok(performance.now() - started < 250, "1500 samples over 5000 segments should take well under 250 ms");
  });
});
