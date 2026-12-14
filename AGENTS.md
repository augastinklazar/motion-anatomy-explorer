# AGENTS.md — Motion Anatomy Explorer

## Visual Identity
- Aesthetic: Tactile Swiss/editorial hardware instrument (Teenage Engineering + After Effects Graph Editor).
- Palette:
  - Canvas: `#09090B`
  - Surface Panels: `#111114`
  - Hairline Borders: `1px solid #222227`
  - Primary Ink: `#F4F4F5`
  - Playhead & X-Ray Telemetry: `#FF3B1D` (electric vermilion)
  - Velocity Vectors & Bezier Handles: `#00E5FF` (cyan)
  - Keyframe Diamonds & Clip Masks: `#F59E0B` (amber)
- Typography: System sans + system monospace stacks only. Apply `font-variant-numeric: tabular-nums` to all timecodes, frame numbers, coordinates, curve parameters, and `px/s` velocity readouts.

## Negative Constraints (Strict)
- NEVER use purple/blue SaaS gradients, glassmorphism blur cards, generic rounded shadow boxes, or fake placeholder analytics.
- NEVER animate any 16:9 stage layer using CSS `@keyframes`, CSS `transition`, or `setTimeout` chains. Every visual property on stage MUST derive purely from `evaluate(frame, bezierOverride)` so scrubbing forward, backward, or jumping to frame `N` is 100% deterministic and pixel-identical.
- NEVER hardcode external image, font, audio, or CDN URLs that can break offline or 404 on GitHub Pages. Use system fonts and inline SVG/Canvas geometry only.

## Static Deploy & Environment Constraints
- Stack: Vite + React + TypeScript + Tailwind CSS (`@tailwindcss/vite`) with `base: './'` in `vite.config.ts`.
- Stage Geometry: Logical `1920x1080` SVG coordinate space (`viewBox="0 0 1920 1080"`).
- Keep all project files inside `motion-anatomy-explorer/`. On Windows PowerShell 5.1, invoke `npm.cmd` and `npx.cmd`.
