/**
 * RigChoreography: the rig-aware animation API on top of a Track.
 *
 * Every method only adds segments; nothing touches the DOM. `sample(t)`
 * returns the complete state of the character at time t, which the SVG layer
 * (svg-rig.ts) draws. That split is what makes the motion testable in Node
 * and identical however a renderer seeks.
 */
import { GAITS, gaitSteps, type GaitKind } from "./gait.ts";
import { limbJoints, solveLimb, type Limb, type LimbSolution } from "./ik.ts";
import type { Vec2 } from "./math.ts";
import { MOODS, MOUTHS, getMood, type MoodName, type Mouth } from "./moods.ts";
import { fullPose, resolvePose, type PoseInput } from "./poses.ts";
import { createRng } from "./rng.ts";
import { JOINTS, type Joint } from "./skeleton.ts";
import { Track } from "./track.ts";

const FACE_CHANNELS = [
  "browLeft",
  "browRight",
  "browLift",
  "eyeScale",
  "blink",
  "mouthScale",
  "mouth.smile",
  "mouth.open",
  "mouth.flat",
  "mouth.frown",
] as const;

const BODY_CHANNELS = ["x", "y", "scale", "bob", "scarf"] as const;

export type RigChannel = Joint | (typeof FACE_CHANNELS)[number] | (typeof BODY_CHANNELS)[number];

/** Where the hip sits in scene pixels, and how many pixels one rig unit is. */
export interface Placement {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

/** Everything needed to draw the character at one instant. */
export interface RigState {
  readonly joints: Readonly<Record<Joint, number>>;
  readonly placement: Placement;
  /** vertical body offset in rig units (breathing, steps) */
  readonly bob: number;
  readonly brows: { readonly left: number; readonly right: number; readonly lift: number };
  readonly eyeScale: number;
  /** 1 = eyes open, 0.1 = closed */
  readonly blink: number;
  /** opacity of each mouth shape */
  readonly mouths: Readonly<Record<Mouth, number>>;
  readonly mouthScale: number;
  /** scarf tail rotation, degrees */
  readonly scarf: number;
}

export interface FlutterOptions {
  readonly amplitude?: number;
  readonly period?: number;
  readonly seed?: number;
}

export interface GaitOptions {
  /** seconds per step; defaults to the gait's own */
  readonly step?: number;
}

export class RigChoreography {
  readonly track: Track<RigChannel>;

  constructor(placement: Placement, pose: PoseInput = "stand", mood: MoodName = "calm") {
    const initial = { ...fullPose(pose) } as Record<RigChannel, number>;
    initial.x = placement.x;
    initial.y = placement.y;
    initial.scale = placement.scale;
    initial.bob = 0;
    initial.scarf = 0;
    initial.blink = 1;
    const face = MOODS[mood];
    initial.browLeft = face.browLeft;
    initial.browRight = face.browRight;
    initial.browLift = face.browLift;
    initial.eyeScale = face.eyeScale;
    initial.mouthScale = face.mouthScale;
    for (const mouth of MOUTHS) initial[`mouth.${mouth}` as const] = mouth === face.mouth ? 1 : 0;
    this.track = new Track<RigChannel>(initial);
  }

  /** Ease into a pose. Returns the end time. */
  pose(pose: PoseInput, at: number, duration = 0.35, ease = "power2.inOut"): number {
    for (const [joint, angle] of Object.entries(resolvePose(pose)) as [Joint, number][]) {
      this.track.to(joint, angle, at, duration, ease);
    }
    return at + duration;
  }

  /** Move a hand or foot to a fixed point (rig units) with IK. */
  reach(limb: Limb, target: Vec2, at: number, duration = 0.3, ease = "power2.inOut"): number {
    const { upper, lower } = solveLimb(limb, target);
    const [upperJoint, lowerJoint] = limbJoints(limb);
    this.track.to(upperJoint, upper, at, duration, ease);
    this.track.to(lowerJoint, lower, at, duration, ease);
    return at + duration;
  }

  /**
   * Keep a hand or foot on a moving point: IK is solved for every sampled
   * time, so the limb follows the path exactly instead of between keyframes.
   */
  follow(limb: Limb, path: (time: number) => Vec2, from: number, to: number): number {
    let cachedTime = Number.NaN;
    let cached: LimbSolution | undefined;
    const solve = (time: number): LimbSolution => {
      if (time !== cachedTime || !cached) {
        cached = solveLimb(limb, path(time));
        cachedTime = time;
      }
      return cached;
    };
    const [upperJoint, lowerJoint] = limbJoints(limb);
    this.track.drive(upperJoint, from, to, (t) => solve(t).upper);
    this.track.drive(lowerJoint, from, to, (t) => solve(t).lower);
    return to;
  }

  /** Move the whole figure (scene pixels). */
  moveTo(x: number, y: number, at: number, duration: number, ease = "power2.inOut"): number {
    this.track.to("x", x, at, duration, ease);
    this.track.to("y", y, at, duration, ease);
    return at + duration;
  }

  /** Walk or run in place between `from` and `to`; move the figure with moveTo. */
  gait(kind: GaitKind, from: number, to: number, options: GaitOptions = {}): number {
    const spec = GAITS[kind];
    const step = options.step ?? spec.step;
    this.pose(spec.lean, from, 0.12);
    for (const s of gaitSteps(from, to, step, spec.frames)) this.pose(s.pose, s.start, s.duration, "sine.inOut");
    // One bob per step: |sin| peaks mid-step and touches 0 when a foot lands.
    this.track.drive("bob", from, to, (t) => -spec.bob * Math.abs(Math.sin((Math.PI * (t - from)) / step)));
    this.track.set("bob", 0, to);
    this.pose("stand", to, 0.2);
    return to + 0.2;
  }

  /** Raise the right hand and wave the forearm between `from` and `to`. */
  wave(from: number, to: number, speed = 0.22): number {
    this.pose("wave", from, 0.25);
    for (let k = 0; from + 0.25 + (k + 1) * speed < to - 0.25; k++) {
      this.track.to("foreR", k % 2 ? -25 : 22, from + 0.25 + k * speed, speed, "sine.inOut");
    }
    return this.pose("stand", to - 0.25, 0.25);
  }

  /** Crossfade to a mood: mouth shape, brows and eye size. */
  mood(name: MoodName, at: number, duration = 0.18): number {
    const mood = getMood(name);
    this.track.to("browLeft", mood.browLeft, at, duration, "power2.out");
    this.track.to("browRight", mood.browRight, at + 0.03, duration, "power2.out");
    this.track.to("browLift", mood.browLift, at, duration, "power2.out");
    this.track.to("eyeScale", mood.eyeScale, at, duration, "back.out(2)");
    this.track.to("mouthScale", mood.mouthScale, at, duration, "power2.out");
    for (const mouth of MOUTHS) {
      const visible = mouth === mood.mouth;
      this.track.to(`mouth.${mouth}` as const, visible ? 1 : 0, at + (visible ? 0.04 : 0), 0.08, "none");
    }
    return at + duration;
  }

  blink(at: number): number {
    this.track.to("blink", 0.1, at, 0.05, "none");
    return this.track.to("blink", 1, at + 0.09, 0.08, "none");
  }

  /** Seeded scarf flutter: the same seed always gives the same motion. */
  flutter(from: number, to: number, options: FlutterOptions = {}): number {
    const { amplitude = 22, period = 0.16, seed = 3 } = options;
    const rng = createRng(seed);
    for (let k = 0; from + k * period < to - 0.01; k++) {
      const start = from + k * period;
      const angle = (k % 2 ? 1 : -1) * amplitude * (0.6 + 0.4 * rng()) - 6;
      this.track.to("scarf", angle, start, Math.min(period, to - start), "sine.inOut");
    }
    return this.track.to("scarf", 0, to, 0.3, "sine.out");
  }

  get duration(): number {
    return this.track.duration;
  }

  sample(time: number): RigState {
    const v = this.track.sample(time);
    const joints = {} as Record<Joint, number>;
    for (const joint of JOINTS) joints[joint] = v[joint];
    const mouths = {} as Record<Mouth, number>;
    for (const mouth of MOUTHS) mouths[mouth] = v[`mouth.${mouth}` as const];
    return {
      joints,
      placement: { x: v.x, y: v.y, scale: v.scale },
      bob: v.bob,
      brows: { left: v.browLeft, right: v.browRight, lift: v.browLift },
      eyeScale: v.eyeScale,
      blink: v.blink,
      mouths,
      mouthScale: v.mouthScale,
      scarf: v.scarf,
    };
  }
}
