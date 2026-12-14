---
trigger: model_decision
description: "Apply whenever authoring or modifying motion math, timeline scrubbing, easing curves, X-Ray overlays, or procedural stage scenes."
---

# Motion Engine Invariants

## 1. Pure-Frame Evaluation
- `evaluate(frame, bezierOverride)` MUST be a pure, side-effect-free function of `frame` and `bezierOverride`.
- NEVER read `Date.now()`, `performance.now()`, `Math.random()`, or mutable closure state inside `evaluate()`.
- Scrubbing from `0 -> N`, `totalFrames -> N`, or jumping directly to `N` must yield deep-equal `SceneEvaluation` output.

## 2. Analytical & Finite-Difference Velocity Math
- Curve graph slope uses the analytical cubic-bezier derivative `dy/dt = (dy/du) / (dx/du)` with safe clamping near vertical tangents.
- Stage layer velocity `{ vx, vy, speed }` in `px/s` MUST be computed via central finite difference (`delta = 0.25` frames, forward/backward clamped at `0` and `totalFrames`) multiplied by `fps`.
- Closed-form damped harmonic oscillators (`evaluateSpring`) are required for spring curves; never use frame-by-frame stateful Euler/Verlet integration.

## 3. Reduced Motion Policy
- Inspect `window.matchMedia('(prefers-reduced-motion: reduce)').matches` on mount.
- When reduced motion is preferred, pause autoplay on initial load at the scene's `showcaseFrame` while keeping manual frame scrubbing, stepping (`ArrowLeft`/`ArrowRight`), X-Ray (`X`), Onion Skin (`O`), and bezier dragging fully operational.

## 4. GPU-Friendly SVG Composition
- Render stage scenes inside a `1920x1080` logical SVG `viewBox`.
- Animate only GPU-friendly attributes (`transform`, `opacity`, SVG `<clipPath>` geometry) directly from `SceneEvaluation` values.
- Prefix every SVG `<clipPath>` / `<defs>` ID with an `idPrefix` prop (e.g. `main`, `onion-m12`) so Onion Skin ghost passes never collide with main stage clip IDs.
