/**
 * The 16-second demo film: five short sections, each showing one feature.
 *
 * `buildDemo()` is pure (it only describes motion) and is exercised by the
 * Node tests. `mountDemo()` builds the DOM and returns `render(t)`, which the
 * HyperFrames composition binds to its GSAP timeline.
 */
import { CameraChoreography } from "../camera.ts";
import { RigChoreography } from "../choreography.ts";
import { GAITS, gaitSteps } from "../gait.ts";
import { forwardLimb, limbReach, limbRoot } from "../ik.ts";
import { distance, type Vec2 } from "../math.ts";
import type { MoodName } from "../moods.ts";
import { createRng } from "../rng.ts";
import { fmt, applyCamera, applyRigState, createRig } from "../svg-rig.ts";
import { Track } from "../track.ts";

export const DEMO_SIZE = { width: 1080, height: 1080 } as const;
export const DEMO_DURATION = 16;

/** Hip position and scale of the hero when standing at home. */
export const HOME = { x: 540, y: 640, scale: 1.6 } as const;
const GROUND = HOME.y + 130 * HOME.scale;
const RUN_TO_X = 820;
const CROUCH = 30;

export const SECTIONS = [
  { id: "poses", title: "Pose library", start: 0, end: 3.4 },
  { id: "ik", title: "Two-bone IK", start: 3.4, end: 6.6 },
  { id: "gait", title: "Gait cycles", start: 6.6, end: 9.6 },
  { id: "moods", title: "Moods", start: 9.6, end: 12.0 },
  { id: "shake", title: "Seeded camera shake", start: 12.0, end: 13.4 },
] as const;

const IK_FOLLOW = { from: 3.6, to: 6.35 } as const;

/** The point the right hand chases in the IK section (rig units, torso space). */
export function ikTarget(time: number): Vec2 {
  const u = (time - IK_FOLLOW.from) / 2.75;
  return { x: 70 + 80 * Math.sin(2 * Math.PI * u), y: -95 + 60 * Math.sin(4 * Math.PI * u) };
}

const MOOD_SEQUENCE: readonly (readonly [number, MoodName])[] = [
  [9.95, "worried"],
  [10.35, "scared"],
  [10.75, "surprised"],
  [11.15, "determined"],
  [11.55, "hope"],
];

const SHAKE = { at: 12.86, duration: 0.36, seed: 7 } as const;

export interface Puff {
  readonly at: number;
  readonly x: number;
  readonly drift: number;
  readonly size: number;
}

export interface Demo {
  readonly hero: RigChoreography;
  readonly camera: CameraChoreography;
  /** opacity of the IK debug overlay */
  readonly overlay: Track<"ik">;
  readonly puffs: readonly Puff[];
  readonly readout: (time: number) => string;
}

export function buildDemo(): Demo {
  const hero = new RigChoreography(HOME, "stand", "calm");
  const camera = new CameraChoreography();
  const overlay = new Track<"ik">({ ik: 0 });

  // 01 Pose library
  hero.blink(0.25);
  hero.wave(0.5, 1.95);
  hero.pose("cheer", 2.0, 0.3, "back.out(1.6)");
  hero.mood("hope", 2.0);
  hero.pose("think", 2.6, 0.35);
  hero.mood("neutral", 2.6);
  hero.blink(2.95);

  // 02 Two-bone IK: the right hand follows a moving target, solved every frame
  hero.pose({ armL: 45, foreL: -110, head: 0 }, 3.2, 0.3);
  hero.mood("determined", 3.3);
  hero.reach("R", ikTarget(IK_FOLLOW.from), 3.3, 0.3);
  hero.follow("R", ikTarget, IK_FOLLOW.from, IK_FOLLOW.to);
  hero.pose("stand", IK_FOLLOW.to, 0.3);
  overlay.to("ik", 1, 3.4, 0.25, "power2.out");
  overlay.to("ik", 0, 6.35, 0.25, "power2.in");

  // 03 Gait cycles: run out, walk back; the scarf flutters from a seed
  hero.mood("determined", 6.7);
  hero.gait("run", 6.8, 8.2);
  hero.moveTo(RUN_TO_X, HOME.y, 6.8, 1.4, "power1.inOut");
  hero.flutter(6.8, 8.4, { seed: 3 });
  hero.mood("calm", 8.35);
  hero.gait("walk", 8.4, 9.5);
  hero.moveTo(HOME.x, HOME.y, 8.4, 1.1, "sine.inOut");

  const rng = createRng(11);
  const puffs: Puff[] = gaitSteps(6.8, 8.2, GAITS.run.step, GAITS.run.frames).map((step) => ({
    at: step.start,
    x: hero.track.valueAt("x", step.start) + (rng() * 2 - 1) * 18,
    drift: -20 - rng() * 30,
    size: 14 + rng() * 14,
  }));

  // 04 Moods: zoom on the face and run through expressions
  camera.zoomTo(1.55, 9.6, 0.5);
  for (const [at, mood] of MOOD_SEQUENCE) hero.mood(mood, at);
  hero.blink(10.2);
  hero.blink(11.4);
  camera.zoomTo(1, 11.85, 0.4);

  // 05 Jump, land, shake (seeded: identical in every render)
  const crouchY = HOME.y + CROUCH * HOME.scale;
  hero.moveTo(HOME.x, crouchY, 12.05, 0.2);
  hero.reach("FL", { x: -34, y: 130 - CROUCH }, 12.05, 0.2);
  hero.reach("FR", { x: 34, y: 130 - CROUCH }, 12.05, 0.2);
  hero.pose({ armL: -25, foreL: -10, armR: 25, foreR: 10 }, 12.05, 0.2);
  hero.moveTo(HOME.x, HOME.y - 140, 12.28, 0.32, "power2.out");
  hero.pose("cheer", 12.28, 0.22);
  hero.pose({ legL: 7, shinL: -3, legR: -7, shinR: 3 }, 12.28, 0.18);
  hero.moveTo(HOME.x, crouchY, 12.6, 0.26, "power2.in");
  hero.reach("FL", { x: -34, y: 130 - CROUCH }, 12.72, 0.12);
  hero.reach("FR", { x: 34, y: 130 - CROUCH }, 12.72, 0.12);
  camera.shake(SHAKE.at, SHAKE.duration, { amplitude: 18, seed: SHAKE.seed });
  hero.mood("surprised", SHAKE.at);
  hero.mood("hope", 13.1);
  hero.moveTo(HOME.x, HOME.y, 13.15, 0.25);
  hero.pose("stand", 13.15, 0.3);
  // The wave runs past the end of the film, so the last frame still has the hand up.
  hero.wave(13.4, 16.6);

  const readout = (time: number): string => {
    if (time < 0.5) return "pose: stand";
    if (time < 2.0) return "pose: wave";
    if (time < 2.6) return "pose: cheer";
    if (time < 3.4) return "pose: think";
    if (time < 6.6) {
      const target = ikTarget(Math.min(Math.max(time, IK_FOLLOW.from), IK_FOLLOW.to));
      const d = distance(limbRoot("R"), target);
      const { max } = limbReach("R");
      return `reach ${d.toFixed(1)} / ${max.toFixed(1)}  ${d <= max ? "on target" : "out of reach: stretch"}`;
    }
    if (time < 8.35) return `run  step ${GAITS.run.step}s  bob ${GAITS.run.bob}`;
    if (time < 9.6) return `walk  step ${GAITS.walk.step}s  bob ${GAITS.walk.bob}`;
    if (time < 12.0) {
      let mood: MoodName = "calm";
      for (const [at, name] of MOOD_SEQUENCE) if (time >= at) mood = name;
      return `mood: ${mood}`;
    }
    if (time < 13.45) return `shake  seed ${SHAKE.seed}  same frames every render`;
    return "every frame = f(time)";
  };

  return { hero, camera, overlay, puffs, readout };
}

const PUFF_LIFE = 0.45;

export interface MountedDemo {
  readonly duration: number;
  render(time: number): void;
}

/** Builds the demo DOM inside `host` and returns its frame renderer. */
export function mountDemo(host: HTMLElement): MountedDemo {
  const doc = host.ownerDocument;
  const demo = buildDemo();
  const SVG_NS = "http://www.w3.org/2000/svg";
  const make = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
    const el = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  const layer = (): SVGSVGElement => {
    const el = make("svg", { width: DEMO_SIZE.width, height: DEMO_SIZE.height, viewBox: `0 0 ${DEMO_SIZE.width} ${DEMO_SIZE.height}` });
    el.setAttribute("class", "layer");
    return el;
  };

  const stage = doc.createElement("div");
  stage.className = "stage";
  stage.style.transformOrigin = `${HOME.x}px ${HOME.y - 150 * HOME.scale}px`;

  const ground = layer();
  ground.appendChild(make("line", { x1: 0, y1: GROUND + 6, x2: DEMO_SIZE.width, y2: GROUND + 6, class: "ground" }));
  const puffs = demo.puffs.map((p) => ground.appendChild(make("circle", { cx: p.x, cy: GROUND, r: 0, class: "puff", opacity: 0 })));

  const rig = createRig(doc, "hero");

  const debug = layer();
  const shoulder = limbRoot("R");
  const toScene = (p: Vec2): Vec2 => ({ x: HOME.x + p.x * HOME.scale, y: HOME.y + p.y * HOME.scale });
  const shoulderPx = toScene(shoulder);
  const ring = make("circle", { cx: shoulderPx.x, cy: shoulderPx.y, r: limbReach("R").max * HOME.scale, class: "ring" });
  const bones = make("polyline", { points: "", class: "bones" });
  const target = make("circle", { cx: 0, cy: 0, r: 13, class: "target" });
  debug.append(ring, bones, target);

  const readout = doc.createElement("div");
  readout.className = "readout";

  stage.append(ground, rig.svg, debug);
  host.append(stage, readout);

  const render = (time: number): void => {
    const state = demo.hero.sample(time);
    applyRigState(rig, state);
    applyCamera(stage, demo.camera.sample(time));

    // The overlay is redrawn on every frame, even while invisible: skipping it when hidden left
    // stale geometry from whichever frame was drawn last (caught by the browser check).
    debug.setAttribute("opacity", String(fmt(demo.overlay.valueAt("ik", time))));
    // Draw the solved bones from the angles actually rendered (forward kinematics).
    const { joint, end } = forwardLimb("R", state.joints.armR, state.joints.foreR);
    bones.setAttribute("points", [shoulder, joint, end].map(toScene).map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(" "));
    const t = toScene(ikTarget(Math.min(Math.max(time, IK_FOLLOW.from), IK_FOLLOW.to)));
    target.setAttribute("cx", String(fmt(t.x)));
    target.setAttribute("cy", String(fmt(t.y)));

    demo.puffs.forEach((p, i) => {
      const age = time - p.at;
      const circle = puffs[i];
      if (!circle) return;
      const alive = age >= 0 && age < PUFF_LIFE;
      const k = alive ? age / PUFF_LIFE : 0;
      circle.setAttribute("opacity", String(alive ? fmt(0.45 * (1 - k)) : 0));
      circle.setAttribute("r", String(fmt(alive ? p.size * (0.4 + k) : 0)));
      circle.setAttribute("cx", String(fmt(p.x + p.drift * k)));
      circle.setAttribute("cy", String(fmt(GROUND - 10 * k)));
    });

    readout.textContent = demo.readout(time);
  };

  render(0);
  return { duration: DEMO_DURATION, render };
}
