/**
 * Entry point of the browser bundle. esbuild wraps it in an IIFE that
 * exposes everything as the global `StickmanRig` (see scripts/build.mjs),
 * which HyperFrames compositions can use from plain <script> tags.
 */
export * from "./index.ts";
export * as demo from "./demo/scene.ts";
