/**
 * Walk and run cycles. A cycle is a list of key poses that the rig moves
 * between, one per step; the body bobs once per step.
 */
import type { Pose } from "./skeleton.ts";

export type GaitKind = "walk" | "run";

export interface GaitSpec {
  /** key poses, used in turn */
  readonly frames: readonly Pose[];
  /** default seconds per step */
  readonly step: number;
  /** body bob height in rig units */
  readonly bob: number;
  /** forward lean while moving */
  readonly lean: Pose;
}

export const GAITS: Readonly<Record<GaitKind, GaitSpec>> = {
  walk: {
    frames: [
      { legL: -24, legR: 24, shinL: -4, shinR: 30, armL: 32, armR: -32 },
      { legL: 24, legR: -24, shinL: -30, shinR: 4, armL: -12, armR: 12 },
    ],
    step: 0.3,
    bob: 6,
    lean: { body: 2, head: 0 },
  },
  run: {
    frames: [
      { legL: 46, shinL: -92, legR: -16, shinR: 6, armL: 44, foreL: -100, armR: 12, foreR: 70 },
      { legL: 16, shinL: -6, legR: -46, shinR: 92, armL: -12, foreL: -70, armR: -44, foreR: 100 },
    ],
    step: 0.16,
    bob: 9,
    lean: { body: 9, head: -4 },
  },
};

export interface GaitStep {
  readonly start: number;
  readonly duration: number;
  readonly pose: Pose;
}

/** Steps shorter than this at the end of a range are dropped. */
const MIN_STEP = 0.01;

/**
 * Splits [from, to) into consecutive steps. Start times are computed as
 * `from + k * step` rather than by repeated addition, so long cycles do not
 * accumulate floating-point drift. The last step is shortened to end at `to`.
 */
export function gaitSteps(from: number, to: number, step: number, frames: readonly Pose[]): GaitStep[] {
  if (!(step > 0)) throw new RangeError(`step must be positive, got ${step}`);
  if (frames.length === 0) throw new RangeError("a gait needs at least one frame");
  const steps: GaitStep[] = [];
  for (let k = 0; ; k++) {
    const start = from + k * step;
    if (start >= to - MIN_STEP) break;
    const pose = frames[k % frames.length];
    if (!pose) break;
    steps.push({ start, duration: Math.min(step, to - start), pose });
  }
  return steps;
}
