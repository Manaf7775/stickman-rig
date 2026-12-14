/**
 * The only place that touches GSAP.
 *
 * HyperFrames renders a video by seeking a paused GSAP timeline to each
 * frame's time. `bindToTimeline` adds one linear tween that acts as a clock.
 *
 * The clock is an accessor property, not an onUpdate callback: GSAP's
 * `seek(t)` suppresses callbacks by default, and HyperFrames seeks both with
 * and without `suppressEvents`. Writing a tweened property always happens,
 * so the setter below runs on every render, whichever way the timeline is
 * moved. Because the scene is a pure function of t, the frame is correct
 * whatever was rendered before it.
 *
 * GSAP is passed in (as the timeline) rather than imported, so the library
 * has no runtime dependency on it and tests can use a fake timeline.
 */

/** The part of a GSAP timeline this library uses. */
export interface TimelineLike {
  to(target: object, vars: Record<string, unknown>, position?: number): unknown;
}

/**
 * Rounds a time to whole microseconds.
 *
 * GSAP writes tweened numbers rounded to 6 decimals (its plain-property
 * renderer does Math.round(value * 1e6) / 1e6), so seeking to frame 17 at
 * 30 fps hands the clock 0.566667 rather than 17 / 30 = 0.5666666…7. That is
 * invisible, but a scene drawn at the exact time and the same scene drawn via
 * GSAP can then differ by 0.001 px, which breaks byte-identical output.
 * Every path that renders a frame should therefore use this 1 µs grid (far
 * below one frame). The clock setter applies it as well, so the guarantee
 * does not rest on a GSAP implementation detail.
 */
export function quantizeTime(time: number): number {
  return Math.round(time * 1e6) / 1e6;
}

export function bindToTimeline(timeline: TimelineLike, duration: number, render: (time: number) => void): void {
  if (!(duration > 0)) throw new RangeError(`duration must be positive, got ${duration}`);
  let current = 0;
  const clock = {
    get time(): number {
      return current;
    },
    set time(value: number) {
      current = value;
      render(quantizeTime(value));
    },
  };
  render(0);
  // lazy: false makes GSAP write the first value immediately instead of at the end of the tick.
  timeline.to(clock, { time: duration, duration, ease: "none", lazy: false }, 0);
}
