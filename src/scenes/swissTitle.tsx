import { clamp, cubicBezierSlope, lerp, remap, solveCubicBezier } from '../engine/easing';
import { computeVelocityFromSampler } from '../engine/telemetry';
import type {
  CubicBezierParams,
  SceneDefinition,
  SceneEvaluation,
  SceneModule,
  SceneRenderProps,
  XRayLayerTelemetry,
} from '../engine/types';

const TOTAL_FRAMES = 120;
const FPS = 60;
const DEFAULT_BEZIER: CubicBezierParams = { x1: 0.16, y1: 1, x2: 0.3, y2: 1 };

interface RawPose {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  opacity: number;
  progress: number;
  bounds: { x: number; y: number; width: number; height: number };
  anchor: { x: number; y: number };
  maskBounds?: { x: number; y: number; width: number; height: number };
}

function sampleRawPoses(frame: number, bezier: CubicBezierParams): Record<string, RawPose> {
  const f = clamp(frame, 0, TOTAL_FRAMES);

  // 1. Headline Top ("MOTION") - Masked shutter vertical reveal
  const pTop = solveCubicBezier(remap(f, 8, 52), bezier);
  const topW = 920;
  const topH = 160;
  const topMask = { x: 220, y: 270, width: topW, height: topH };
  const topY = lerp(470, 290, pTop);
  const topX = 230;

  // 2. Headline Bottom ("ANATOMY") - Staggered horizontal + vertical shutter reveal
  const pBottom = solveCubicBezier(remap(f, 18, 66), bezier);
  const botW = 1040;
  const botH = 160;
  const botMask = { x: 220, y: 452, width: botW, height: botH };
  const botY = lerp(652, 472, pBottom);
  const botX = 230;

  // 3. Swiss Rule Line - Sweeping width reveal across 1480px span
  const pRule = solveCubicBezier(remap(f, 12, 58), bezier);
  const ruleSpan = 1480;
  const ruleW = Math.max(2, ruleSpan * clamp(pRule, 0, 1.15));
  const ruleX = 220;
  const ruleY = 668;

  // 4. Vermilion Registration Mark - Diagonal slide + rotation settle
  const pMark = solveCubicBezier(remap(f, 24, 78), bezier);
  const markW = 136;
  const markH = 136;
  const markCx = lerp(1460, 1590, pMark);
  const markCy = lerp(490, 355, pMark);
  const markRot = lerp(-90, 0, pMark);
  const markScale = lerp(0.55, 1, pMark);

  // 5. Meta Spec Tag - Masked horizontal slide
  const pMeta = solveCubicBezier(remap(f, 34, 88), bezier);
  const metaMask = { x: 220, y: 702, width: 760, height: 68 };
  const metaX = lerp(-420, 228, pMeta);
  const metaY = 716;

  return {
    'headline-top': {
      x: topX,
      y: topY,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: clamp(remap(f, 8, 16), 0, 1),
      progress: pTop,
      bounds: { x: topX, y: topY, width: 820, height: 128 },
      anchor: { x: topX + 410, y: topY + 64 },
      maskBounds: topMask,
    },
    'headline-bottom': {
      x: botX,
      y: botY,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: clamp(remap(f, 18, 26), 0, 1),
      progress: pBottom,
      bounds: { x: botX, y: botY, width: 980, height: 128 },
      anchor: { x: botX + 490, y: botY + 64 },
      maskBounds: botMask,
    },
    'rule-line': {
      x: ruleX,
      y: ruleY,
      scaleX: clamp(pRule, 0, 1.15),
      scaleY: 1,
      rotation: 0,
      opacity: clamp(remap(f, 12, 20), 0, 1),
      progress: pRule,
      bounds: { x: ruleX, y: ruleY - 2, width: ruleW, height: 4 },
      anchor: { x: ruleX + ruleW, y: ruleY },
    },
    'reg-mark': {
      x: markCx,
      y: markCy,
      scaleX: markScale,
      scaleY: markScale,
      rotation: markRot,
      opacity: clamp(remap(f, 24, 34), 0, 1),
      progress: pMark,
      bounds: {
        x: markCx - (markW * markScale) / 2,
        y: markCy - (markH * markScale) / 2,
        width: markW * markScale,
        height: markH * markScale,
      },
      anchor: { x: markCx, y: markCy },
    },
    'meta-tag': {
      x: metaX,
      y: metaY,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: clamp(remap(f, 34, 44), 0, 1),
      progress: pMeta,
      bounds: { x: metaX, y: metaY, width: 720, height: 42 },
      anchor: { x: metaX + 360, y: metaY + 21 },
      maskBounds: metaMask,
    },
  };
}

const LAYER_LABELS: Record<string, string> = {
  'headline-top': 'MASKED TITLE // A',
  'headline-bottom': 'MASKED TITLE // B',
  'rule-line': 'SWISS RULE SWEEP',
  'reg-mark': 'VERMILION RETICLE',
  'meta-tag': 'SPEC TAG // MASK',
};

function evaluate(frame: number, bezierOverride?: CubicBezierParams): SceneEvaluation {
  const bezier = bezierOverride ?? DEFAULT_BEZIER;
  const f = clamp(frame, 0, TOTAL_FRAMES);
  const poses = sampleRawPoses(f, bezier);

  const layers: SceneEvaluation['layers'] = {};
  const telemetry: XRayLayerTelemetry[] = [];

  for (const id of Object.keys(poses)) {
    const pose = poses[id];
    layers[id] = {
      x: pose.x,
      y: pose.y,
      scaleX: pose.scaleX,
      scaleY: pose.scaleY,
      rotation: pose.rotation,
      opacity: pose.opacity,
      progress: pose.progress,
    };

    const velocity = computeVelocityFromSampler(
      (sampleFrame) => sampleRawPoses(sampleFrame, bezier)[id].anchor,
      f,
      TOTAL_FRAMES,
      FPS,
    );

    telemetry.push({
      id,
      label: LAYER_LABELS[id] ?? id,
      bounds: pose.bounds,
      anchor: pose.anchor,
      velocity,
      maskBounds: pose.maskBounds,
      activeCurveId: 'primary-bezier',
    });
  }

  const normalizedT = f / TOTAL_FRAMES;
  const primaryProgress = solveCubicBezier(normalizedT, bezier);
  const primaryVelocity = Math.abs(cubicBezierSlope(normalizedT, bezier));

  return {
    layers,
    telemetry,
    primaryProgress,
    primaryVelocity,
  };
}

export const swissTitleDefinition: SceneDefinition = {
  id: 'swiss-title',
  title: '01 // SWISS MASK REVEAL',
  subtitle: 'ClipPath Shutter & Kinetic Typography',
  totalFrames: TOTAL_FRAMES,
  fps: FPS,
  defaultBezier: DEFAULT_BEZIER,
  keyframes: [0, 8, 18, 52, 66, 88, 120],
  evaluate,
};

function SwissTitleStage({ evaluation, idPrefix, ghostTint }: SceneRenderProps) {
  const top = evaluation.layers['headline-top'];
  const bottom = evaluation.layers['headline-bottom'];
  const rule = evaluation.layers['rule-line'];
  const mark = evaluation.layers['reg-mark'];
  const meta = evaluation.layers['meta-tag'];

  const ink = ghostTint ?? '#F4F4F5';
  const accent = ghostTint ?? '#FF3B1D';
  const muted = ghostTint ?? '#A1A1AA';

  return (
    <g>
      <defs>
        <clipPath id={`${idPrefix}-clip-top`}>
          <rect x={220} y={270} width={920} height={160} />
        </clipPath>
        <clipPath id={`${idPrefix}-clip-bottom`}>
          <rect x={220} y={452} width={1040} height={160} />
        </clipPath>
        <clipPath id={`${idPrefix}-clip-meta`}>
          <rect x={220} y={702} width={760} height={68} />
        </clipPath>
      </defs>

      {/* Static stage registration backdrop */}
      {!ghostTint && (
        <g opacity={0.45}>
          <text
            x={220}
            y={236}
            fill="#71717A"
            fontSize={22}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
            letterSpacing="0.18em"
          >
            SEQ-01 / CLIPPATH SHUTTER DECONSTRUCTION
          </text>
          <line x1={220} y1={256} x2={1700} y2={256} stroke="#222227" strokeWidth={1.5} />
          <text
            x={1700}
            y={236}
            textAnchor="end"
            fill="#71717A"
            fontSize={20}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          >
            1920 × 1080 // 60FPS
          </text>
        </g>
      )}

      {/* Headline Top inside clip shutter */}
      <g clipPath={`url(#${idPrefix}-clip-top)`}>
        <g transform={`translate(${top.x}, ${top.y})`} opacity={top.opacity}>
          <text
            x={0}
            y={108}
            fill={ink}
            fontSize={132}
            fontWeight={800}
            letterSpacing="-0.03em"
            fontFamily="-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
          >
            MOTION
          </text>
        </g>
      </g>

      {/* Headline Bottom inside clip shutter */}
      <g clipPath={`url(#${idPrefix}-clip-bottom)`}>
        <g transform={`translate(${bottom.x}, ${bottom.y})`} opacity={bottom.opacity}>
          <text
            x={0}
            y={108}
            fill={ink}
            fontSize={132}
            fontWeight={800}
            letterSpacing="-0.03em"
            fontFamily="-apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif"
          >
            ANATOMY
          </text>
        </g>
      </g>

      {/* Sweeping hairline rule */}
      <g transform={`translate(${rule.x}, ${rule.y}) scale(${rule.scaleX}, 1)`} opacity={rule.opacity}>
        <rect x={0} y={-2} width={1480} height={4} fill={ink} />
      </g>

      {/* Vermilion registration reticle */}
      <g
        transform={`translate(${mark.x}, ${mark.y}) rotate(${mark.rotation}) scale(${mark.scaleX}, ${mark.scaleY})`}
        opacity={mark.opacity}
      >
        <rect x={-68} y={-68} width={136} height={136} fill={accent} />
        <rect x={-52} y={-52} width={104} height={104} fill="none" stroke="#09090B" strokeWidth={3} />
        <line x1={-32} y1={0} x2={32} y2={0} stroke="#09090B" strokeWidth={4} />
        <line x1={0} y1={-32} x2={0} y2={32} stroke="#09090B" strokeWidth={4} />
        <circle cx={0} cy={0} r={10} fill="#09090B" />
      </g>

      {/* Masked technical specification tag */}
      <g clipPath={`url(#${idPrefix}-clip-meta)`}>
        <g transform={`translate(${meta.x}, ${meta.y})`} opacity={meta.opacity}>
          <rect x={0} y={0} width={720} height={42} fill="none" stroke={muted} strokeWidth={1.5} />
          <rect x={0} y={0} width={18} height={42} fill={accent} />
          <text
            x={36}
            y={28}
            fill={ink}
            fontSize={22}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
            letterSpacing="0.14em"
          >
            DETERMINISTIC FRAME EVALUATOR // VER 1.0
          </text>
        </g>
      </g>
    </g>
  );
}

export const swissTitleScene: SceneModule = {
  definition: swissTitleDefinition,
  showcaseFrame: 34,
  Stage: SwissTitleStage,
};
