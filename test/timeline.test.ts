import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gsap } from "gsap";
import { bindToTimeline, quantizeTime, type TimelineLike } from "../src/timeline.ts";
import { assertClose } from "./helpers.ts";

describe("bindToTimeline", () => {
  it("renders t = 0 immediately and adds one linear clock tween", () => {
    const calls: unknown[][] = [];
    const fake: TimelineLike = { to: (...args) => calls.push(args) };
    const rendered: number[] = [];
    bindToTimeline(fake, 5, (t) => rendered.push(t));
    assert.deepEqual(rendered, [0]);
    assert.equal(calls.length, 1);
    const [, vars, position] = calls[0] as [object, Record<string, unknown>, number];
    assert.equal(vars.duration, 5);
    assert.equal(vars.ease, "none");
    assert.equal(position, 0);
  });

  it("with a real paused GSAP timeline, every seek renders that exact time, in any order", () => {
    const tl = gsap.timeline({ paused: true });
    let last = Number.NaN;
    bindToTimeline(tl, 14, (t) => (last = t));
    for (const t of [3.2, 1, 13.9, 0.5, 7, 7.0333, 2]) {
      tl.seek(t); // suppressEvents defaults to true here: callbacks would not fire
      assertClose(last, t, 1e-9, `render time after seek(${t})`);
      tl.seek(t + 0.01, false); // and with events, as HyperFrames' direct adapter seeks
      assertClose(last, t + 0.01, 1e-9, `render time after seek(${t + 0.01}, false)`);
    }
    tl.totalTime(5.5);
    assertClose(last, 5.5, 1e-9, "totalTime()");
    assert.equal(tl.duration(), 14);
  });

  it("quantizeTime puts any frame time on the same 1 µs grid that GSAP delivers", () => {
    // Measure what GSAP itself writes to a tweened property when a paused timeline is seeked
    // to each frame time: it is rounded to 6 decimals, not the exact i / 30.
    const raw = { value: 0 };
    const probe = gsap.timeline({ paused: true });
    probe.to(raw, { value: 100, duration: 100, ease: "none", lazy: false }, 0);
    let off = 0;
    for (let i = 0; i < 3000; i++) {
      const exact = i / 30;
      probe.seek(exact);
      if (raw.value !== exact) off++;
      assert.equal(raw.value, quantizeTime(exact), `frame ${i}`);
    }
    assert.ok(off > 1000, "GSAP should round most frame times, which is why quantizeTime exists");
    const tl = gsap.timeline({ paused: true });
    let last = Number.NaN;
    bindToTimeline(tl, 14, (t) => (last = t));
    tl.seek(17 / 30);
    assert.equal(last, quantizeTime(17 / 30));
  });

  it("rejects a non-positive duration", () => {
    assert.throws(() => bindToTimeline({ to: () => undefined }, 0, () => undefined), RangeError);
  });
});
