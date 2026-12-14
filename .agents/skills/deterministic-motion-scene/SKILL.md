---
name: deterministic-motion-scene
description: "Step-by-step recipe for authoring drop-in deterministic SceneDefinition modules in 1920x1080 SVG space for Motion Anatomy Explorer."
---

# Deterministic Motion Scene Authoring

Follow this checklist when adding a new procedural motion scene to `src/scenes/`:

## 1. Create Scene Module (`src/scenes/<sceneName>.tsx`)
- Import `SceneDefinition`, `SceneEvaluation`, `SceneModule`, `SceneRenderProps`, `XRayLayerTelemetry` from `../engine/types`.
- Import math helpers (`clamp01`, `lerp`, `remap`, `solveCubicBezier`, `evaluateSpring`) from `../engine/easing` and `computeVelocityFromSampler` from `../engine/telemetry`.
- Use logical `1920x1080` stage coordinates throughout.

## 2. Implement Pure Layer Sampler & `evaluate(frame, bezierOverride)`
- Clamp `frame` to `[0, totalFrames]`.
- Extract a pure `sampleLayerPose(f, bezier)` helper returning each layer's `{ x, y, scaleX, scaleY, rotation, opacity, progress, bounds, anchor, maskBounds? }`.
- Compute every layer's `{ vx, vy, speed }` in `px/s` via `computeVelocityFromSampler` using `delta = 0.25` frames.
- Return `{ layers, telemetry, primaryProgress, primaryVelocity }` where `primaryProgress` tracks the scene's hero eased curve (`0..1`) and `primaryVelocity` is normalized `[0..1+]` instantaneous speed.
- Never use CSS `@keyframes`, CSS `transition`, `setTimeout`, `Date.now()`, or `Math.random()`.

## 3. Implement Pure SVG `Stage` Component
- Accept `{ evaluation, idPrefix, ghostTint? }: SceneRenderProps`.
- Render inside a `<g>` using `transform`, `opacity`, and `<clipPath id={`${idPrefix}-...`}>`.
- Use `idPrefix` on every `<clipPath>`, `<mask>`, or `<linearGradient>` ID so Onion Skin ghosts never collide.

## 4. Register & Verify
- Export a `SceneModule` (`{ definition, showcaseFrame, Stage }`) and append it to `SCENES` in `src/scenes/index.ts`.
- Run `npx.cmd tsc --noEmit` and `npm.cmd test` to verify scrub determinism (forward, backward, and random jumps produce identical `SceneEvaluation` snapshots).
