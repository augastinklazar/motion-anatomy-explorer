import type { CubicBezierParams, SpringParams } from './types';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function remap(frame: number, startFrame: number, endFrame: number): number {
  if (endFrame <= startFrame) return frame >= endFrame ? 1 : 0;
  return clamp01((frame - startFrame) / (endFrame - startFrame));
}

function sampleBezierComponent(u: number, p1: number, p2: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u;
}

function sampleBezierDerivative(u: number, p1: number, p2: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * p1 + 6 * inv * u * (p2 - p1) + 3 * u * u * (1 - p2);
}

/**
 * Solves cubic-bezier(x1, y1, x2, y2) for y at normalized time t in [0, 1].
 * Uses Newton-Raphson on x(u) = t with bisection fallback. Preserves y overshoot.
 */
export function solveCubicBezierU(t: number, bezier: CubicBezierParams): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;

  const x1 = clamp01(bezier.x1);
  const x2 = clamp01(bezier.x2);

  if (Math.abs(x1 - bezier.y1) < 1e-6 && Math.abs(x2 - bezier.y2) < 1e-6 && Math.abs(x1 - x2) < 1e-6) {
    return t;
  }

  let u = t;
  for (let i = 0; i < 8; i++) {
    const err = sampleBezierComponent(u, x1, x2) - t;
    if (Math.abs(err) < 1e-6) return u;
    const dx = sampleBezierDerivative(u, x1, x2);
    if (Math.abs(dx) < 1e-6) break;
    u = clamp01(u - err / dx);
  }

  let lo = 0;
  let hi = 1;
  u = t;
  for (let i = 0; i < 20; i++) {
    const x = sampleBezierComponent(u, x1, x2);
    if (Math.abs(x - t) < 1e-6) return u;
    if (t > x) lo = u;
    else hi = u;
    u = 0.5 * (lo + hi);
  }
  return u;
}

export function solveCubicBezier(t: number, bezier: CubicBezierParams): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const u = solveCubicBezierU(t, bezier);
  return sampleBezierComponent(u, bezier.y1, bezier.y2);
}

export function cubicBezierSlope(t: number, bezier: CubicBezierParams): number {
  const clampedT = clamp(t, 0.0001, 0.9999);
  const u = solveCubicBezierU(clampedT, bezier);
  const dx = sampleBezierDerivative(u, clamp01(bezier.x1), clamp01(bezier.x2));
  const dy = sampleBezierDerivative(u, bezier.y1, bezier.y2);
  if (Math.abs(dx) < 1e-4) {
    return dy >= 0 ? 12 : -12;
  }
  return clamp(dy / dx, -12, 12);
}

/**
 * Closed-form damped harmonic oscillator settling from 0 to 1.
 * Deterministic for any tSeconds >= 0 without stateful frame integration.
 */
export function evaluateSpring(tSeconds: number, params: SpringParams): number {
  if (tSeconds <= 0) return 0;

  const m = Math.max(0.01, params.mass);
  const k = Math.max(0.1, params.stiffness);
  const c = Math.max(0, params.damping);

  const omega0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));

  if (zeta < 1 - 1e-4) {
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega0 * tSeconds);
    return 1 - decay * (Math.cos(omegaD * tSeconds) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * tSeconds));
  }

  if (Math.abs(zeta - 1) <= 1e-4) {
    const decay = Math.exp(-omega0 * tSeconds);
    return 1 - decay * (1 + omega0 * tSeconds);
  }

  const root = Math.sqrt(zeta * zeta - 1);
  const r1 = -omega0 * (zeta - root);
  const r2 = -omega0 * (zeta + root);
  const c1 = r2 / (r2 - r1);
  const c2 = -r1 / (r2 - r1);
  return 1 - (c1 * Math.exp(r1 * tSeconds) + c2 * Math.exp(r2 * tSeconds));
}

export interface BezierPreset {
  id: string;
  label: string;
  bezier: CubicBezierParams;
}

export const BEZIER_PRESETS: BezierPreset[] = [
  { id: 'swiss-snap', label: 'SWISS SNAP', bezier: { x1: 0.16, y1: 1, x2: 0.3, y2: 1 } },
  { id: 'expo-out', label: 'EXPO OUT', bezier: { x1: 0.19, y1: 1, x2: 0.22, y2: 1 } },
  { id: 'overshoot', label: 'OVERSHOOT', bezier: { x1: 0.34, y1: 1.32, x2: 0.64, y2: 1 } },
  { id: 'in-out', label: 'IN-OUT', bezier: { x1: 0.65, y1: 0, x2: 0.35, y2: 1 } },
  { id: 'linear', label: 'LINEAR', bezier: { x1: 0, y1: 0, x2: 1, y2: 1 } },
];
