/**
 * Seeded pseudo-random numbers.
 *
 * A rendered frame must be a pure function of time, so `Math.random()` is
 * never used: the same seed always produces the same sequence, in every
 * browser and in Node. The generator is a 32-bit linear congruential
 * generator with the Numerical Recipes constants. It is fast and good enough
 * for visual jitter, but it is not suitable for anything security related.
 */

export type Rng = () => number;

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** A seeded value in [min, max). */
export function randomBetween(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}
