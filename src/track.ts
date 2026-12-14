/**
 * A keyframe track: named numeric channels whose values are a pure function
 * of time.
 *
 * Each channel holds a list of segments sorted by start time:
 *   - a keyframe segment eases from "wherever the channel was at my start" to
 *     a target value;
 *   - a driver segment reads its value from a function of time (used for
 *     per-frame IK, bobbing and other procedural motion).
 *
 * `valueAt(channel, t)` finds the last segment that has started by t. A
 * segment that starts while another is still running takes over from the
 * in-flight value, like GSAP's overwrite mode. The result never depends on
 * which times were sampled before, so frames can be rendered in any order.
 */
import { getEase, type EaseFn } from "./easing.ts";

export type Driver = (time: number) => number;

interface KeyframeSegment {
  readonly kind: "keyframe";
  readonly start: number;
  readonly end: number;
  readonly target: number;
  readonly ease: EaseFn;
}

interface DriverSegment {
  readonly kind: "driver";
  readonly start: number;
  readonly end: number;
  readonly drive: Driver;
}

type Segment = KeyframeSegment | DriverSegment;

function assertFinite(value: number, what: string): void {
  if (!Number.isFinite(value)) throw new RangeError(`${what} must be a finite number, got ${value}`);
}

/** Index of the last segment whose start is <= time, or -1. Binary search. */
function lastStartedBy(list: readonly Segment[], time: number): number {
  let lo = 0;
  let hi = list.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const segment = list[mid];
    if (segment && segment.start <= time) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

export class Track<C extends string> {
  readonly #initial: Readonly<Record<C, number>>;
  readonly #segments = new Map<C, Segment[]>();
  /** per channel: the value each keyframe segment starts from (filled lazily) */
  readonly #startValues = new Map<C, number[]>();

  constructor(initial: Record<C, number>) {
    for (const [channel, value] of Object.entries<number>(initial)) assertFinite(value, `initial value of "${channel}"`);
    this.#initial = { ...initial };
  }

  get channels(): C[] {
    return Object.keys(this.#initial) as C[];
  }

  /** End time of the last segment on any channel. */
  get duration(): number {
    let end = 0;
    for (const list of this.#segments.values()) for (const segment of list) end = Math.max(end, segment.end);
    return end;
  }

  /** Ease `channel` to `value` over [at, at + duration]. Returns the end time. */
  to(channel: C, value: number, at: number, duration: number, ease: string | EaseFn = "power2.inOut"): number {
    assertFinite(value, `value for "${channel}"`);
    assertFinite(at, "start time");
    if (!(duration >= 0) || !Number.isFinite(duration)) throw new RangeError(`duration must be >= 0, got ${duration}`);
    const easeFn = typeof ease === "string" ? getEase(ease) : ease;
    this.#insert(channel, { kind: "keyframe", start: at, end: at + duration, target: value, ease: easeFn });
    return at + duration;
  }

  /** Jump to `value` at `at`. */
  set(channel: C, value: number, at: number): number {
    return this.to(channel, value, at, 0, "none");
  }

  /** Take the value from `drive(t)` for t in [from, to]; after `to` it holds drive(to). */
  drive(channel: C, from: number, to: number, drive: Driver): number {
    assertFinite(from, "start time");
    assertFinite(to, "end time");
    if (to < from) throw new RangeError(`end time ${to} is before start time ${from}`);
    this.#insert(channel, { kind: "driver", start: from, end: to, drive });
    return to;
  }

  valueAt(channel: C, time: number): number {
    const initial = this.#initial[channel];
    if (initial === undefined) throw new Error(`Unknown channel "${channel}"`);
    const list = this.#segments.get(channel);
    if (!list) return initial;
    const index = lastStartedBy(list, time);
    if (index < 0) return initial;
    return this.#evaluate(list, this.#startValuesOf(channel, list), index, time);
  }

  /** Every channel at `time`. */
  sample(time: number): Record<C, number> {
    const values = {} as Record<C, number>;
    for (const channel of this.channels) values[channel] = this.valueAt(channel, time);
    return values;
  }

  #insert(channel: C, segment: Segment): void {
    if (!Object.hasOwn(this.#initial, channel)) throw new Error(`Unknown channel "${channel}"`);
    const list = this.#segments.get(channel) ?? [];
    // Keep the list sorted by start; equal starts keep insertion order, so the later call wins.
    let index = list.length;
    while (index > 0 && (list[index - 1]?.start ?? -Infinity) > segment.start) index--;
    list.splice(index, 0, segment);
    this.#segments.set(channel, list);
    this.#startValues.delete(channel);
  }

  /** Start value of every segment, computed once in a single forward pass. */
  #startValuesOf(channel: C, list: readonly Segment[]): number[] {
    const cached = this.#startValues.get(channel);
    if (cached) return cached;
    const values: number[] = [];
    for (let i = 0; i < list.length; i++) {
      const segment = list[i];
      if (!segment) break;
      values.push(i === 0 ? this.#initial[channel] : this.#evaluate(list, values, i - 1, segment.start));
    }
    this.#startValues.set(channel, values);
    return values;
  }

  #evaluate(list: readonly Segment[], startValues: readonly number[], index: number, time: number): number {
    const segment = list[index];
    if (!segment) throw new Error(`No segment at index ${index}`);
    if (segment.kind === "driver") return segment.drive(Math.min(time, segment.end));
    if (time >= segment.end) return segment.target;
    const from = startValues[index] ?? segment.target;
    const progress = (time - segment.start) / (segment.end - segment.start);
    return from + (segment.target - from) * segment.ease(progress);
  }
}
