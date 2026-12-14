/**
 * Easing curves with the same names and maths as GSAP's eases.
 *
 * The animation model has to run in Node (for tests) without GSAP, so the
 * curves it uses are implemented here. `test/easing.test.ts` checks every
 * one against `gsap.parseEase()`.
 */

export type EaseFn = (progress: number) => number;

const HALF_PI = Math.PI / 2;

/** GSAP's "powerN" eases raise progress to the power N + 1. */
function powerEases(exponent: number): Record<"in" | "out" | "inOut", EaseFn> {
  return {
    in: (p) => p ** exponent,
    out: (p) => 1 - (1 - p) ** exponent,
    inOut: (p) => (p < 0.5 ? (2 * p) ** exponent / 2 : 1 - (2 * (1 - p)) ** exponent / 2),
  };
}

function backOut(overshoot: number): EaseFn {
  return (p) => {
    const q = p - 1;
    return q * q * ((overshoot + 1) * q + overshoot) + 1;
  };
}

const power1 = powerEases(2);
const power2 = powerEases(3);
const power3 = powerEases(4);

const NAMED: Readonly<Record<string, EaseFn>> = {
  none: (p) => p,
  linear: (p) => p,
  "sine.in": (p) => (p === 1 ? 1 : 1 - Math.cos(p * HALF_PI)),
  "sine.out": (p) => Math.sin(p * HALF_PI),
  "sine.inOut": (p) => -(Math.cos(Math.PI * p) - 1) / 2,
  "power1.in": power1.in,
  "power1.out": power1.out,
  "power1.inOut": power1.inOut,
  "power2.in": power2.in,
  "power2.out": power2.out,
  "power2.inOut": power2.inOut,
  "power3.in": power3.in,
  "power3.out": power3.out,
  "power3.inOut": power3.inOut,
  "back.out": backOut(1.70158),
};

/** Names accepted by `getEase`, besides the parameterised form "back.out(2)". */
export const EASE_NAMES: readonly string[] = Object.keys(NAMED);

/**
 * Looks up an ease by its GSAP name. An unknown name throws instead of
 * silently falling back to linear, so a typo fails the build, not the render.
 */
export function getEase(name: string): EaseFn {
  const named = NAMED[name];
  if (named) return named;
  const back = /^back\.out\((\d+(?:\.\d+)?)\)$/.exec(name);
  if (back?.[1]) return backOut(Number(back[1]));
  throw new Error(`Unknown ease "${name}". Known: ${EASE_NAMES.join(", ")}, back.out(n)`);
}
