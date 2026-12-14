import assert from "node:assert/strict";

/** Asserts |actual - expected| <= tolerance with a readable message. */
export function assertClose(actual: number, expected: number, tolerance: number, what = "value"): void {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${what}: expected ${expected} ± ${tolerance}, got ${actual} (off by ${Math.abs(actual - expected)})`,
  );
}

/** Same angle modulo 360°. */
export function assertSameAngle(actual: number, expected: number, tolerance: number, what = "angle"): void {
  const diff = (((actual - expected) % 360) + 540) % 360 - 180;
  assert.ok(Math.abs(diff) <= tolerance, `${what}: ${actual}° vs ${expected}° differ by ${diff}°`);
}

/** Frame times of a clip at a given frame rate. */
export function frameTimes(duration: number, fps: number): number[] {
  const count = Math.round(duration * fps);
  return Array.from({ length: count }, (_, i) => i / fps);
}
