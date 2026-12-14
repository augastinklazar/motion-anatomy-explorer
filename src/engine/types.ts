import type { ComponentType } from 'react';

export interface CubicBezierParams {
  x1: number; y1: number; x2: number; y2: number;
}

export interface SpringParams {
  stiffness: number; damping: number; mass: number;
}

export interface XRayLayerTelemetry {
  id: string;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
  anchor: { x: number; y: number };
  velocity: { vx: number; vy: number; speed: number }; // px per second
  maskBounds?: { x: number; y: number; width: number; height: number };
  activeCurveId?: string;
}

export interface SceneEvaluation {
  layers: Record<string, {
    x: number; y: number;
    scaleX: number; scaleY: number;
    rotation: number; opacity: number;
    progress: number;
  }>;
  telemetry: XRayLayerTelemetry[];
  primaryProgress: number; // 0..1 for the synced curve graph dot
  primaryVelocity: number; // normalized instantaneous speed
}

export interface SceneDefinition {
  id: string;
  title: string;
  subtitle: string;
  totalFrames: number;
  fps: number;
  defaultBezier: CubicBezierParams;
  keyframes: number[];
  evaluate: (frame: number, bezierOverride?: CubicBezierParams) => SceneEvaluation;
}

export type LayerTransformState = SceneEvaluation['layers'][string];

export interface SceneRenderProps {
  evaluation: SceneEvaluation;
  idPrefix: string;
  ghostTint?: string;
}

export interface SceneModule {
  definition: SceneDefinition;
  showcaseFrame: number;
  Stage: ComponentType<SceneRenderProps>;
}
