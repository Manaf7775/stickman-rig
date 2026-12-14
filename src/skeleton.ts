/**
 * Geometry of the stick-figure rig.
 *
 * Rig units: the hip is at (0, 0), the feet stand on y = 130 and the head
 * centre is at (0, -150). y grows downwards (SVG). A joint rotation of 0
 * means the limb hangs straight down; positive angles turn clockwise on
 * screen. "L" parts are on the viewer's left.
 */
import type { Vec2 } from "./math.ts";

export const JOINTS = [
  "body",
  "head",
  "armL",
  "foreL",
  "armR",
  "foreR",
  "legL",
  "shinL",
  "legR",
  "shinR",
] as const;

export type Joint = (typeof JOINTS)[number];

/** Joint rotations in degrees. Missing joints keep their current angle. */
export type Pose = Partial<Record<Joint, number>>;

/**
 * Rotation pivot of every joint, in the coordinates of its parent group.
 * Arms and the head hang off the body; legs hang off the hip.
 */
export const PIVOTS: Readonly<Record<Joint, Vec2>> = {
  body: { x: 0, y: 0 },
  head: { x: 0, y: -104 },
  armL: { x: 0, y: -98 },
  foreL: { x: 0, y: -43 },
  armR: { x: 0, y: -98 },
  foreR: { x: 0, y: -43 },
  legL: { x: 0, y: 0 },
  shinL: { x: 0, y: 65 },
  legR: { x: 0, y: 0 },
  shinR: { x: 0, y: 65 },
};

export const BONES = {
  upperArm: 55,
  /** elbow to the centre of the hand */
  forearm: 57,
  thigh: 65,
  shin: 65,
} as const;

export const GROUND_Y = 130;
export const HEAD = { cx: 0, cy: -150, r: 42 } as const;

/** The SVG viewBox every rig is drawn in. */
export const VIEWBOX = { x: -200, y: -230, width: 400, height: 400 } as const;
