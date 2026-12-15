# Motion Anatomy Explorer

A 100% client-side, zero-backend interactive motion-design deconstruction studio running at 60fps in the browser.

**Live Instrument:** [https://augastinklazar.github.io/motion-anatomy-explorer/](https://augastinklazar.github.io/motion-anatomy-explorer/)

![Motion Anatomy Explorer — Scene 01 X-Ray & Onion Skin](./public/og-preview.png)

## Architecture & Invariants

- **Pure-Frame Determinism (`evaluate(frame, bezierOverride)`)**: Every layer transform, opacity, clip mask, and telemetry readout derives solely from `(frame, bezierOverride)`. Zero CSS `@keyframes`, `transition`, or `setTimeout` chains exist on the `1920×1080` stage—scrubbing forward, backward, or jumping to frame `N` yields bit-identical evaluations.
- **Finite-Difference Velocity & Analytical Bezier Math**: Layer velocities `{ vx, vy, speed }` in `px/s` use central finite differences (`delta = 0.25` frames, boundary-clamped) multiplied by `fps`. Cubic-bezier progress uses Newton-Raphson with bisection fallback (preserving overshoot outside `[0, 1]`) and analytical `dy/dt` slope curves.
- **Closed-Form Harmonic Spring (`evaluateSpring`)**: Underdamped, critically damped, and overdamped spring physics evaluate analytically at any `t >= 0` with zero stateful frame integration.
- **Collision-Free X-Ray & `idPrefix`-Scoped Onion Skin**: Onion skinning evaluates deterministic ghost passes (`-12f`, `-8f`, `-4f`, `+4f`) with `idPrefix`-scoped `<clipPath>` IDs so multi-pass masks never collide. X-Ray overlays de-overlap bounding-box tags, `CLIP MASK` indicators, and `px/s` velocity badges via greedy ring offsets inside `[12, 1908] × [12, 1068]`.
- **Zero-Asset Procedural Web Audio Synth**: Synthesizes throttled scrub ticks (~12ms), keyframe pings (~45ms), and switch clicks (~18ms) via Web Audio API, unlocked strictly on the first user gesture (`pointerdown` / `keydown`) so cold loads emit zero `AudioContext` warnings.
- **Client-Side PNG & 3S WebM Export**: Serializes the live `1920×1080` SVG stage with inlined styles onto an offscreen `<canvas>`, composites a bottom-right telemetry watermark bar (`SCENE // FRAME // CB(...)`), and downloads PNG snapshots or 3.0s `MediaRecorder` WebM loops.

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `Space` | Play / Pause timeline |
| `←` / `→` | Step `-1` / `+1` frame |
| `Shift + ←` / `→` | Step `-10` / `+10` frames |
| `,` / `.` | Jump to previous / next keyframe |
| `1` / `2` / `3` | Switch between scenes (`01`–`03`) |
| `X` | Toggle X-Ray Anatomy Mode |
| `O` | Toggle Onion Skin ghost passes |
| `G` | Toggle 12-column & rule-of-thirds grid |
| `M` | Mute / unmute procedural hardware SFX |
| `R` | Reset Bezier curve to scene default |

## Local Development & Verification

```bash
npm install
npm run dev
npm test
npm run build
```

Static output in `dist/` uses relative `./` paths (`base: './'` in `vite.config.ts`) and deploys directly via GitHub Actions to GitHub Pages.
