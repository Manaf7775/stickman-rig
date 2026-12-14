/** Public API of stickman-rig. */
export { CameraChoreography, type CameraChannel, type CameraState, type ShakeOptions } from "./camera.ts";
export {
  RigChoreography,
  type FlutterOptions,
  type GaitOptions,
  type Placement,
  type RigChannel,
  type RigState,
} from "./choreography.ts";
export { EASE_NAMES, getEase, type EaseFn } from "./easing.ts";
export { GAITS, gaitSteps, type GaitKind, type GaitSpec, type GaitStep } from "./gait.ts";
export { LIMBS, forwardLimb, limbJoints, limbReach, limbRoot, solveLimb, type Limb, type LimbSolution } from "./ik.ts";
export { clamp, distance, lerp, wrapDegrees, type Vec2 } from "./math.ts";
export { MOODS, MOUTHS, getMood, type Mood, type MoodName, type Mouth } from "./moods.ts";
export { POSES, fullPose, isPoseName, resolvePose, type PoseInput, type PoseName } from "./poses.ts";
export { createRng, randomBetween, type Rng } from "./rng.ts";
export { BONES, GROUND_Y, HEAD, JOINTS, PIVOTS, VIEWBOX, type Joint, type Pose } from "./skeleton.ts";
export { applyCamera, applyRigState, createRig, fmt, type RigHandle, type RigStyle } from "./svg-rig.ts";
export { bindToTimeline, quantizeTime, type TimelineLike } from "./timeline.ts";
export { Track, type Driver } from "./track.ts";
