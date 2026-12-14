import { clamp, solveCubicBezier } from './easing';
import type { CubicBezierParams, SceneDefinition } from './types';

export const STAGE_WIDTH = 1920;
export const STAGE_HEIGHT = 1080;

export interface VelocityVector {
  vx: number;
  vy: number;
  speed: number;
}

/**
 * Central finite-difference velocity in px/s using delta = 0.25 frames,
 * falling back to one-sided differences at [0, totalFrames] boundaries.
 */
export function computeVelocityFromSampler(
  samplePos: (frame: number) => { x: number; y: number },
  frame: number,
  totalFrames: number,
  fps: number,
): VelocityVector {
  const delta = 0.25;
  const f = clamp(frame, 0, totalFrames);
  const fPrev = Math.max(0, f - delta);
  const fNext = Math.min(totalFrames, f + delta);
  const dtFrames = fNext - fPrev;

  if (dtFrames <= 1e-6) {
    return { vx: 0, vy: 0, speed: 0 };
  }

  const p0 = samplePos(fPrev);
  const p1 = samplePos(fNext);
  const scale = fps / dtFrames;
  const vx = (p1.x - p0.x) * scale;
  const vy = (p1.y - p0.y) * scale;
  const speed = Math.hypot(vx, vy);

  return { vx, vy, speed };
}

export function sampleBezierPoints(
  bezier: CubicBezierParams,
  steps = 64,
): Array<{ t: number; y: number }> {
  const pts: Array<{ t: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({ t, y: solveCubicBezier(t, bezier) });
  }
  return pts;
}

export function sampleSceneVelocityProfile(
  scene: SceneDefinition,
  bezier: CubicBezierParams,
  steps = 64,
): Array<{ t: number; velocity: number }> {
  const pts: Array<{ t: number; velocity: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const evalAtT = scene.evaluate(t * scene.totalFrames, bezier);
    pts.push({ t, velocity: evalAtT.primaryVelocity });
  }
  return pts;
}

export function sampleLayerMotionPath(
  scene: SceneDefinition,
  layerId: string,
  bezier: CubicBezierParams,
  steps = 48,
): Array<{ x: number; y: number; frame: number }> {
  const pts: Array<{ x: number; y: number; frame: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const frame = (i / steps) * scene.totalFrames;
    const evaluation = scene.evaluate(frame, bezier);
    const layerTelemetry = evaluation.telemetry.find((item) => item.id === layerId);
    if (layerTelemetry) {
      pts.push({
        x: layerTelemetry.anchor.x,
        y: layerTelemetry.anchor.y,
        frame,
      });
    }
  }
  return pts;
}

export function formatTimecode(frame: number, fps: number): string {
  const safeFps = Math.max(1, Math.round(fps));
  const wholeFrame = Math.max(0, Math.round(frame));
  const ff = wholeFrame % safeFps;
  const totalSeconds = Math.floor(wholeFrame / safeFps);
  const ss = totalSeconds % 60;
  const mm = Math.floor(totalSeconds / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}
