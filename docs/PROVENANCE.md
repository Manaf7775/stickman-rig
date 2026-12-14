# Provenance: who wrote what

I want this to be unambiguous, because this repository is a portfolio piece: **the code here was written by an AI coding assistant (Claude Code, Anthropic) working under my direction.** I did not type the TypeScript myself.

My part was the product: the character and the series it comes from, the requirements, the decisions about what to keep, and reviewing and testing the result. The sections below separate the three sources.

## 1. AI-generated (Claude Code)

| Part | Files | Generated |
| --- | --- | --- |
| Original character system (the starting point, **not in this repo**) | the `STICK`, `ESC` and `SM` scripts and the Python scene generator in my private studio project | 3–7 Dec 2026, by Claude Code sessions in my local video studio while producing *Stickman Escape* episodes 1–2 |
| This TypeScript library | `src/**` | 14 Dec 2026, by Claude Code (model: Claude Opus 5.5), a refactor of the above into a standalone typed library |
| Tests | `test/**` | same session |
| Build and browser check | `scripts/**`, `tsconfig.json`, `package.json` | same session |
| Demo film | `src/demo/scene.ts`, `demo/**` | same session |
| Documentation | `README.md`, `docs/*.md` | same session, edited for accuracy against the actual test results |
| Rendered media | `docs/demo.mp4`, `docs/demo.gif`, `docs/poster.png` | rendered locally from this repo with HyperFrames and FFmpeg |

What the assistant did in that session, in order:
1. Read the original scripts.
2. Proposed the pure-function-of-time architecture.
3. Wrote the library and tests.
4. Ran them, then found and fixed the bugs listed in [TEST_REPORT.md](TEST_REPORT.md#bugs-found-by-the-tests).
5. Rendered the demo.

Every number in the test report comes from a command that was actually run, not from the assistant's description.

## 2. Third-party software (not written by me or the assistant)

| Software | Version | Licence | How it is used |
| --- | --- | --- | --- |
| [GSAP](https://gsap.com) | 3.15.1 | GSAP Standard "no charge" licence | runtime timeline; installed from npm and copied into the gitignored `demo/assets/vendor/` at build time, not committed |
| [HyperFrames](https://github.com/heygen-com/hyperframes) | 0.10.4 | Apache-2.0 | dev tool: lint, preview, snapshot and render of `demo/` |
| [TypeScript](https://www.typescriptlang.org) | 7.0.2 | Apache-2.0 | type checking (`tsc --noEmit`) |
| [esbuild](https://esbuild.github.io) | 0.28.2 | MIT | bundles `src/` for the browser |
| [puppeteer-core](https://pptr.dev) | 25.19.0 | Apache-2.0 | drives headless Chrome for the browser check |
| [@types/node](https://www.npmjs.com/package/@types/node) | 24.x | MIT | Node type definitions |
| Node.js test runner and type stripping | Node 24 | MIT | runs the `.ts` tests directly |
| Chrome headless shell | 152 | Chromium licences | downloaded by HyperFrames; used for the check and the render |
| FFmpeg | 9.0.2 | GPL (gyan.dev full build) | encodes the render; a system install, not redistributed |
| Inter, JetBrains Mono | — | SIL OFL 1.1 | fonts in the demo video, supplied by HyperFrames |

Some ideas follow public sources and are re-implemented here, not copied:
- the easing curves match GSAP's definitions, and the tests compare them with `gsap.parseEase`;
- the random number generator uses the well-known Numerical Recipes LCG constants;
- the two-bone IK is the textbook law-of-cosines solution.

## 3. My own contributions

- **The character and the series.** *Stickman Escape* is my interactive reel series: the concept, the episodes and the look of the character (black ink figure, orange scarf).
- **The decision to extract this.** I chose this as my strongest JavaScript work and asked for it to be turned into a standalone, tested and documented library.
- **The requirements:**
  - keep it reproducible;
  - test it and document the real results;
  - separate AI-written code from third-party code and my own work;
  - remove anything private;
  - publish nothing without my approval.
- **Review and acceptance.** I review the code and the test results before publishing. My review notes go in the log below.

The commits in this repository are made from my GitHub account. Each one carries a `Co-Authored-By: Claude` trailer so the AI involvement is visible in the history as well.

## Review log

Each review pass I make, and each change I write by hand, is recorded here, newest first.

No entries yet. At first publication, the code had been checked only through the automated checks recorded in the [test report](TEST_REPORT.md).
