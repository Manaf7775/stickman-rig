/**
 * The DOM layer: builds the rig's SVG and draws a RigState onto it.
 *
 * Drawing writes SVG `transform` attributes directly, so this layer needs no
 * animation library. Numbers are rounded to 3 decimals, which keeps the
 * output stable and makes two renders of the same frame byte-identical.
 */
import type { CameraState } from "./camera.ts";
import type { RigState } from "./choreography.ts";
import { MOUTHS, type Mouth } from "./moods.ts";
import { HEAD, JOINTS, PIVOTS, VIEWBOX, type Joint } from "./skeleton.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

export interface RigStyle {
  /** body colour */
  readonly ink?: string;
  /** scarf colour: the character's identity colour */
  readonly accent?: string;
  /** eyes, brows and mouth */
  readonly features?: string;
}

export interface RigHandle {
  readonly svg: SVGSVGElement;
  readonly parts: Readonly<Record<Joint, SVGGElement>>;
  readonly eyes: readonly [SVGCircleElement, SVGCircleElement];
  readonly brows: readonly [SVGLineElement, SVGLineElement];
  readonly mouths: Readonly<Record<Mouth, SVGGraphicsElement>>;
  readonly scarfTail: SVGPathElement;
}

type Attributes = Record<string, string | number>;

function svg<K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attributes: Attributes = {},
  children: readonly Element[] = [],
): SVGElementTagNameMap[K] {
  const element = doc.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  for (const child of children) element.appendChild(child);
  return element;
}

const EYE_Y = -157;
const EYE_X = 14;
const BROW_Y = -172;
const BROW_PIVOT_X = 14.5;
const MOUTH_OPEN = { cx: 0, cy: -130 } as const;
const SCARF_PIVOT = { x: 6, y: -94 } as const;

/** Builds the rig's SVG. `id` prefixes every element id so several rigs can share a page. */
export function createRig(doc: Document, id: string, style: RigStyle = {}): RigHandle {
  const ink = style.ink ?? "#15161A";
  const accent = style.accent ?? "#FF5A1F";
  const features = style.features ?? "#F4F1EA";

  const bone = (y1: number, y2: number): SVGLineElement => svg(doc, "line", { x1: 0, y1, x2: 0, y2 });
  const group = (joint: Joint, children: readonly Element[]): SVGGElement =>
    svg(doc, "g", { id: `${id}-${joint}`, "data-joint": joint }, children);
  const hand = (): SVGCircleElement => svg(doc, "circle", { cx: 0, cy: 14, r: 8, fill: ink });
  const foot = (dx: number): SVGLineElement => svg(doc, "line", { x1: 0, y1: 130, x2: dx, y2: 130 });

  const shinL = group("shinL", [bone(65, 130), foot(-18)]);
  const shinR = group("shinR", [bone(65, 130), foot(18)]);
  const legL = group("legL", [bone(0, 65), shinL]);
  const legR = group("legR", [bone(0, 65), shinR]);
  const foreL = group("foreL", [bone(-43, 10), hand()]);
  const foreR = group("foreR", [bone(-43, 10), hand()]);
  const armL = group("armL", [bone(-98, -43), foreL]);
  const armR = group("armR", [bone(-98, -43), foreR]);

  const feature = { stroke: features, "stroke-width": 5 };
  const eyes = [
    svg(doc, "circle", { cx: -EYE_X, cy: EYE_Y, r: 6, fill: features, stroke: "none" }),
    svg(doc, "circle", { cx: EYE_X, cy: EYE_Y, r: 6, fill: features, stroke: "none" }),
  ] as const;
  const brows = [
    svg(doc, "line", { x1: -24, y1: BROW_Y, x2: -5, y2: BROW_Y, stroke: features, "stroke-width": 4.5 }),
    svg(doc, "line", { x1: 5, y1: BROW_Y, x2: 24, y2: BROW_Y, stroke: features, "stroke-width": 4.5 }),
  ] as const;
  const mouths: Record<Mouth, SVGGraphicsElement> = {
    smile: svg(doc, "path", { d: "M -15 -134 Q 0 -122 15 -134", ...feature }),
    open: svg(doc, "ellipse", { cx: MOUTH_OPEN.cx, cy: MOUTH_OPEN.cy, rx: 8, ry: 10, fill: features, stroke: "none" }),
    flat: svg(doc, "path", { d: "M -12 -131 L 12 -131", ...feature }),
    frown: svg(doc, "path", { d: "M -14 -126 Q 0 -136 14 -126", ...feature }),
  };
  const face = svg(doc, "g", { id: `${id}-face` }, [...eyes, ...brows, ...MOUTHS.map((m) => mouths[m])]);
  const head = group("head", [svg(doc, "circle", { cx: HEAD.cx, cy: HEAD.cy, r: HEAD.r, fill: ink, stroke: "none" }), face]);

  const scarfTail = svg(doc, "path", { id: `${id}-scarf-tail`, d: "M 6 -94 C 22 -92 36 -84 50 -68", stroke: accent, "stroke-width": 10 });
  const scarfKnot = svg(doc, "path", { d: "M -20 -98 L 20 -98 L 12 -78 Z", fill: accent, stroke: accent, "stroke-width": 6 });
  const body = group("body", [bone(0, -100), scarfTail, scarfKnot, armL, armR, head]);

  const figure = svg(
    doc,
    "g",
    { fill: "none", stroke: ink, "stroke-width": 12, "stroke-linecap": "round", "stroke-linejoin": "round" },
    [legL, legR, body],
  );
  const root = svg(
    doc,
    "svg",
    {
      id,
      viewBox: `${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.width} ${VIEWBOX.height}`,
      width: VIEWBOX.width,
      height: VIEWBOX.height,
      overflow: "visible",
      "data-rig": id,
    },
    [figure],
  );
  root.style.position = "absolute";
  root.style.left = "0";
  root.style.top = "0";

  return {
    svg: root,
    parts: { body, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR },
    eyes,
    brows,
    mouths,
    scarfTail,
  };
}

/** Rounds to 3 decimals and refuses NaN/Infinity, so a bad state fails loudly. */
export function fmt(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError(`cannot draw non-finite value ${value}`);
  return Math.round(value * 1000) / 1000;
}

function scaleAbout(cx: number, cy: number, sx: number, sy: number): string {
  return `translate(${cx} ${cy}) scale(${fmt(sx)} ${fmt(sy)}) translate(${-cx} ${-cy})`;
}

/** Draws one instant of the choreography. */
export function applyRigState(rig: RigHandle, state: RigState): void {
  const { x, y, scale } = state.placement;
  const size = String(fmt(VIEWBOX.width * scale));
  if (rig.svg.getAttribute("width") !== size) {
    rig.svg.setAttribute("width", size);
    rig.svg.setAttribute("height", size);
  }
  // Put the hip (0, 0) of the viewBox at scene position (x, y).
  rig.svg.style.transform = `translate(${fmt(x + VIEWBOX.x * scale)}px, ${fmt(y + VIEWBOX.y * scale)}px)`;

  for (const joint of JOINTS) {
    const pivot = PIVOTS[joint];
    const rotate = `rotate(${fmt(state.joints[joint])} ${pivot.x} ${pivot.y})`;
    rig.parts[joint].setAttribute("transform", joint === "body" ? `translate(0 ${fmt(state.bob)}) ${rotate}` : rotate);
  }

  const [eyeL, eyeR] = rig.eyes;
  const eyeY = state.eyeScale * state.blink;
  eyeL.setAttribute("transform", scaleAbout(-EYE_X, EYE_Y, state.eyeScale, eyeY));
  eyeR.setAttribute("transform", scaleAbout(EYE_X, EYE_Y, state.eyeScale, eyeY));

  const [browL, browR] = rig.brows;
  const lift = fmt(state.brows.lift);
  browL.setAttribute("transform", `translate(0 ${lift}) rotate(${fmt(state.brows.left)} ${-BROW_PIVOT_X} ${BROW_Y})`);
  browR.setAttribute("transform", `translate(0 ${lift}) rotate(${fmt(state.brows.right)} ${BROW_PIVOT_X} ${BROW_Y})`);

  for (const mouth of MOUTHS) rig.mouths[mouth].setAttribute("opacity", String(fmt(state.mouths[mouth])));
  rig.mouths.open.setAttribute("transform", scaleAbout(MOUTH_OPEN.cx, MOUTH_OPEN.cy, state.mouthScale, state.mouthScale));

  rig.scarfTail.setAttribute("transform", `rotate(${fmt(state.scarf)} ${SCARF_PIVOT.x} ${SCARF_PIVOT.y})`);
}

/** Pan, roll and zoom an element that holds the whole scene. */
export function applyCamera(element: ElementCSSInlineStyle, camera: CameraState): void {
  element.style.transform =
    `translate(${fmt(camera.x)}px, ${fmt(camera.y)}px) rotate(${fmt(camera.rotation)}deg) scale(${fmt(camera.zoom)})`;
}
