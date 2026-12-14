/**
 * Named poses, ported from the AI Studio stickman rig. A pose only lists the
 * joints it cares about; the rest keep their current angle.
 */
import { JOINTS, type Joint, type Pose } from "./skeleton.ts";

export const POSES = {
  stand: { body: 0, head: 0, armL: 12, foreL: 4, armR: -12, foreR: -4, legL: 7, shinL: -3, legR: -7, shinR: 3 },
  wave: { armL: 12, foreL: 4, armR: -140, foreR: -25, head: -6 },
  point: { armR: -92, foreR: 0, armL: 14, foreL: 4, head: -4, body: -3 },
  pointLeft: { armL: 92, foreL: 0, armR: -14, foreR: -4, head: 4, body: 3 },
  think: { armR: -35, foreR: -135, armL: 30, foreL: 70, head: 9 },
  cheer: { armL: 128, foreL: 24, armR: -128, foreR: -24, head: 0, body: 0 },
  shrug: { armL: 55, foreL: -95, armR: -55, foreR: 95, head: -7 },
  sad: { armL: 4, foreL: 0, armR: -4, foreR: 0, head: 16, body: 5 },
  surprised: { armL: 70, foreL: 60, armR: -70, foreR: -60, head: -5, body: -2 },
  present: { armR: -60, foreR: -35, armL: 14, foreL: 4, body: -2 },
  hips: { armL: 45, foreL: -110, armR: -45, foreR: 110 },
  sit: { legL: 85, shinL: -85, legR: 75, shinR: -78, body: 0 },
} as const satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

export type PoseInput = PoseName | Pose;

export function isPoseName(value: string): value is PoseName {
  return Object.hasOwn(POSES, value);
}

export function resolvePose(input: PoseInput): Pose {
  if (typeof input !== "string") return input;
  if (!isPoseName(input)) throw new Error(`Unknown pose "${String(input)}"`);
  return POSES[input];
}

/** A complete pose: every joint has an angle (missing ones come from `stand`). */
export function fullPose(input: PoseInput): Record<Joint, number> {
  const pose = resolvePose(input);
  const result = {} as Record<Joint, number>;
  for (const joint of JOINTS) result[joint] = pose[joint] ?? POSES.stand[joint];
  return result;
}
