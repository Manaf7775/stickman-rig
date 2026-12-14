/**
 * A 2D camera (pan, zoom, roll) with seeded shake, as a Track.
 */
import { createRng } from "./rng.ts";
import { Track } from "./track.ts";

export type CameraChannel = "x" | "y" | "rotation" | "zoom";

export interface CameraState {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly zoom: number;
}

export interface ShakeOptions {
  /** peak offset in pixels */
  readonly amplitude?: number;
  /** peak roll in degrees */
  readonly rotation?: number;
  readonly seed?: number;
  /** fade the shake out over its duration */
  readonly decay?: boolean;
}

/** One shake keyframe every 34 ms (about two video frames at 60 fps). */
const SHAKE_STEP = 0.034;

export class CameraChoreography {
  readonly track = new Track<CameraChannel>({ x: 0, y: 0, rotation: 0, zoom: 1 });

  zoomTo(zoom: number, at: number, duration: number, ease = "power2.inOut"): number {
    return this.track.to("zoom", zoom, at, duration, ease);
  }

  /**
   * Handheld or impact shake. The offsets come from a seeded generator and
   * are fixed when the shake is added, so every render shakes identically.
   */
  shake(at: number, duration: number, options: ShakeOptions = {}): number {
    const { amplitude = 14, rotation = 0.5, seed = 1, decay = true } = options;
    const rng = createRng(seed);
    const steps = Math.max(2, Math.round(duration / SHAKE_STEP));
    for (let i = 0; i < steps; i++) {
      const falloff = decay ? 1 - i / steps : 1;
      const t = at + i * SHAKE_STEP;
      this.track.to("x", (rng() * 2 - 1) * amplitude * falloff, t, SHAKE_STEP, "none");
      this.track.to("y", (rng() * 2 - 1) * amplitude * falloff, t, SHAKE_STEP, "none");
      this.track.to("rotation", (rng() * 2 - 1) * rotation * falloff, t, SHAKE_STEP, "none");
    }
    const end = at + steps * SHAKE_STEP;
    for (const channel of ["x", "y", "rotation"] as const) this.track.to(channel, 0, end, 0.06, "power1.out");
    return end + 0.06;
  }

  sample(time: number): CameraState {
    return this.track.sample(time);
  }
}
