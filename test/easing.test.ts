import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gsap } from "gsap";
import { EASE_NAMES, getEase } from "../src/easing.ts";
import { assertClose } from "./helpers.ts";

describe("easing", () => {
  it("every ease starts at 0 and ends at 1", () => {
    for (const name of EASE_NAMES) {
      const ease = getEase(name);
      assertClose(ease(0), 0, 1e-12, `${name}(0)`);
      assertClose(ease(1), 1, 1e-12, `${name}(1)`);
    }
  });

  it("matches gsap.parseEase for every supported name", () => {
    for (const name of [...EASE_NAMES, "back.out(2)", "back.out(1.6)"]) {
      const ours = getEase(name);
      const theirs = gsap.parseEase(name);
      for (let i = 0; i <= 100; i++) {
        const p = i / 100;
        assertClose(ours(p), theirs(p), 1e-9, `${name}(${p})`);
      }
    }
  });

  it("rejects unknown names instead of falling back to linear", () => {
    assert.throws(() => getEase("power9.out"), /Unknown ease/);
    assert.throws(() => getEase("bounce"), /Unknown ease/);
  });
});
