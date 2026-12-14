/**
 * Small numeric helpers shared by the IK solver and the animation model.
 *
 * Rig space follows SVG conventions: x grows to the right, y grows downwards.
 * Angles are in degrees unless a name says otherwise.
 */

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export const RAD_TO_DEG = 180 / Math.PI;
export const DEG_TO_RAD = Math.PI / 180;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Wraps an angle into the half-open window (lo, lo + 360].
 *
 * Each joint gets a window that contains its rest angle, so interpolating
 * from the rest pose never spins the long way round (10° -> 350°).
 */
export function wrapDegrees(angle: number, lo: number): number {
  const wrapped = angle - 360 * Math.floor((angle - lo) / 360);
  return wrapped === lo ? wrapped + 360 : wrapped;
}
