/**
 * Analytic two-bone inverse kinematics for the rig's arms and legs.
 *
 * Given a target point for a hand or foot, `solveLimb` returns the two joint
 * rotations that put the end of the limb on the target. With two bones of
 * lengths a and b and a target at distance d from the shoulder (or hip), the
 * law of cosines gives the angle between the shoulder->target line and the
 * upper bone:
 *
 *     cos(offset) = (a² + d² - b²) / (2·a·d)
 *
 * There are two mirror-image solutions (elbow on either side of the line).
 * Left limbs take the one whose elbow is further left, right limbs the one
 * further right, so elbows and knees always bend outwards.
 */
import { DEG_TO_RAD, RAD_TO_DEG, clamp, wrapDegrees, type Vec2 } from "./math.ts";
import { BONES, PIVOTS, type Joint } from "./skeleton.ts";

/** L/R = hands, FL/FR = feet. */
export type Limb = "L" | "R" | "FL" | "FR";

export const LIMBS: readonly Limb[] = ["L", "R", "FL", "FR"];

interface LimbSpec {
  readonly upper: Joint;
  readonly lower: Joint;
  readonly root: Vec2;
  readonly lengths: readonly [number, number];
  /** -1 bends towards -x (viewer's left), +1 towards +x */
  readonly side: -1 | 1;
  /** lower bound of the angle window for the upper joint (see wrapDegrees) */
  readonly window: number;
}

const ARM = [BONES.upperArm, BONES.forearm] as const;
const LEG = [BONES.thigh, BONES.shin] as const;

const SPECS: Readonly<Record<Limb, LimbSpec>> = {
  L: { upper: "armL", lower: "foreL", root: PIVOTS.armL, lengths: ARM, side: -1, window: -90 },
  R: { upper: "armR", lower: "foreR", root: PIVOTS.armR, lengths: ARM, side: 1, window: -270 },
  FL: { upper: "legL", lower: "shinL", root: PIVOTS.legL, lengths: LEG, side: -1, window: -90 },
  FR: { upper: "legR", lower: "shinR", root: PIVOTS.legR, lengths: LEG, side: 1, window: -270 },
};

/**
 * Keeps targets this far inside the reachable ring, so the limb never locks
 * perfectly straight or folds completely, which would make acos unstable.
 */
const MARGIN = 0.5;

export interface LimbSolution {
  /** rotation of the upper bone (arm or thigh), degrees */
  readonly upper: number;
  /** rotation of the lower bone relative to the upper one, degrees */
  readonly lower: number;
  /** false when the target was out of reach; the limb then points at it */
  readonly reachable: boolean;
}

export function limbJoints(limb: Limb): readonly [Joint, Joint] {
  const spec = SPECS[limb];
  return [spec.upper, spec.lower];
}

export function limbRoot(limb: Limb): Vec2 {
  return SPECS[limb].root;
}

/** The distances from the root at which the limb can place its end exactly. */
export function limbReach(limb: Limb): { readonly min: number; readonly max: number } {
  const [a, b] = SPECS[limb].lengths;
  return { min: Math.abs(a - b) + MARGIN, max: a + b - MARGIN };
}

export function solveLimb(limb: Limb, target: Vec2): LimbSolution {
  const { root, lengths, side, window } = SPECS[limb];
  const [a, b] = lengths;
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const rawDistance = Math.hypot(dx, dy);
  const { min, max } = limbReach(limb);
  const d = clamp(rawDistance, min, max);

  const base = Math.atan2(dy, dx);
  const offset = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));

  // Two candidate directions for the upper bone; keep the one bending outwards.
  let upperDir = base + offset;
  const alternative = base - offset;
  if (side * Math.cos(alternative) > side * Math.cos(upperDir)) upperDir = alternative;

  const elbow = { x: root.x + a * Math.cos(upperDir), y: root.y + a * Math.sin(upperDir) };
  // Aim the lower bone at the real target: out of reach, the limb points at it.
  const lowerDir = Math.atan2(target.y - elbow.y, target.x - elbow.x);

  // A rotation r turns the "hanging down" vector (0, 1) to the direction r + 90°.
  return {
    upper: wrapDegrees(upperDir * RAD_TO_DEG - 90, window),
    lower: wrapDegrees((lowerDir - upperDir) * RAD_TO_DEG, -180),
    reachable: rawDistance >= min && rawDistance <= max,
  };
}

/** Forward kinematics: where the elbow/knee and the hand/foot end up for two joint angles. */
export function forwardLimb(limb: Limb, upper: number, lower: number): { readonly joint: Vec2; readonly end: Vec2 } {
  const { root, lengths } = SPECS[limb];
  const [a, b] = lengths;
  const upperDir = (upper + 90) * DEG_TO_RAD;
  const joint = { x: root.x + a * Math.cos(upperDir), y: root.y + a * Math.sin(upperDir) };
  const lowerDir = upperDir + lower * DEG_TO_RAD;
  return { joint, end: { x: joint.x + b * Math.cos(lowerDir), y: joint.y + b * Math.sin(lowerDir) } };
}
