import {
  clamp,
  cubicBezierSlope,
  evaluateSpring,
  lerp,
  remap,
  solveCubicBezier,
} from '../engine/easing';
import { computeVelocityFromSampler } from '../engine/telemetry';
import type {
  CubicBezierParams,
  SceneDefinition,
  SceneEvaluation,
  SceneModule,
  SceneRenderProps,
  SpringParams,
  XRayLayerTelemetry,
} from '../engine/types';

const TOTAL_FRAMES = 180;
const FPS = 60;
const DEFAULT_BEZIER: CubicBezierParams = { x1: 0.65, y1: 0, x2: 0.35, y2: 1 };
const RETICLE_SPRING: SpringParams = { stiffness: 220, damping: 14, mass: 1 };

const PIVOT_X = 960;
const PIVOT_Y = 540;
const ORBIT_RADIUS = 330;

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

  // Smooth forward and return orbital sweep across frames 10..135
  const pOrbit = solveCubicBezier(remap(f, 10, 130), bezier);
  const angleDeg = lerp(-150, 30, pOrbit);
  const angleRad = (angleDeg * Math.PI) / 180;

  // Orbital Node carriage at arm tip
  const nodeX = PIVOT_X + Math.cos(angleRad) * ORBIT_RADIUS;
  const nodeY = PIVOT_Y + Math.sin(angleRad) * ORBIT_RADIUS;
  const nodeSize = 96;

  // Counterweight sliding horizontally along bottom rail
  const pCounter = solveCubicBezier(remap(f, 10, 130), bezier);
  const cwX = lerp(1360, 560, pCounter);
  const cwY = 890;

  // Spring-settled target reticle locking onto final orbital landing coordinate
  const targetAngleRad = (30 * Math.PI) / 180;
  const targetX = PIVOT_X + Math.cos(targetAngleRad) * ORBIT_RADIUS;
  const targetY = PIVOT_Y + Math.sin(targetAngleRad) * ORBIT_RADIUS;
  const springSec = Math.max(0, (f - 96) / FPS);
  const pSpring = evaluateSpring(springSec, RETICLE_SPRING);
  const reticleScale = f < 96 ? 0.55 : lerp(0.55, 1, pSpring);
  const reticleRot = f < 96 ? -45 : lerp(-45, 0, pSpring);
  const reticleOpacity = clamp(remap(f, 88, 102), 0, 1);

  return {
    'pivot-arm': {
      x: PIVOT_X,
      y: PIVOT_Y,
      scaleX: 1,
      scaleY: 1,
      rotation: angleDeg,
      opacity: 1,
      progress: pOrbit,
      bounds: {
        x: Math.min(PIVOT_X, nodeX) - 24,
        y: Math.min(PIVOT_Y, nodeY) - 24,
        width: Math.abs(nodeX - PIVOT_X) + 48,
        height: Math.abs(nodeY - PIVOT_Y) + 48,
      },
      anchor: { x: PIVOT_X, y: PIVOT_Y },
    },
    'orbital-node': {
      x: nodeX,
      y: nodeY,
      scaleX: 1,
      scaleY: 1,
      rotation: angleDeg + 90,
      opacity: 1,
      progress: pOrbit,
      bounds: {
        x: nodeX - nodeSize / 2,
        y: nodeY - nodeSize / 2,
        width: nodeSize,
        height: nodeSize,
      },
      anchor: { x: nodeX, y: nodeY },
    },
    counterweight: {
      x: cwX,
      y: cwY,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: 1,
      progress: pCounter,
      bounds: { x: cwX - 90, y: cwY - 28, width: 180, height: 56 },
      anchor: { x: cwX, y: cwY },
    },
    'spring-reticle': {
      x: targetX,
      y: targetY,
      scaleX: reticleScale,
      scaleY: reticleScale,
      rotation: reticleRot,
      opacity: reticleOpacity,
      progress: pSpring,
      bounds: {
        x: targetX - 72 * Math.abs(reticleScale),
        y: targetY - 72 * Math.abs(reticleScale),
        width: 144 * Math.abs(reticleScale),
        height: 144 * Math.abs(reticleScale),
      },
      anchor: { x: targetX, y: targetY },
    },
  };
}

const LAYER_LABELS: Record<string, string> = {
  'pivot-arm': 'PIVOT ARM // 330PX',
  'orbital-node': 'ORBITAL CARRIAGE',
  counterweight: 'COUNTERWEIGHT RAIL',
  'spring-reticle': 'SPRING TARGET LOCK',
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
      activeCurveId: id === 'spring-reticle' ? 'spring-220-14' : 'orbital-bezier',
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

export const orbitalArcDefinition: SceneDefinition = {
  id: 'orbital-arc',
  title: '03 // ORBITAL ARC & SPRING',
  subtitle: 'Parametric Tangent Velocity & Spring Lock',
  totalFrames: TOTAL_FRAMES,
  fps: FPS,
  defaultBezier: DEFAULT_BEZIER,
  keyframes: [0, 10, 70, 96, 130, 180],
  evaluate,
};

function OrbitalArcStage({ evaluation, ghostTint }: SceneRenderProps) {
  const arm = evaluation.layers['pivot-arm'];
  const node = evaluation.layers['orbital-node'];
  const cw = evaluation.layers.counterweight;
  const reticle = evaluation.layers['spring-reticle'];

  const ink = ghostTint ?? '#F4F4F5';
  const accent = ghostTint ?? '#FF3B1D';
  const cyan = ghostTint ?? '#00E5FF';
  const border = ghostTint ?? '#27272E';

  return (
    <g>
      {/* Orbital track geometry */}
      {!ghostTint && (
        <g>
          <circle
            cx={PIVOT_X}
            cy={PIVOT_Y}
            r={ORBIT_RADIUS}
            fill="none"
            stroke="#222227"
            strokeWidth={2}
            strokeDasharray="10 10"
          />
          <circle cx={PIVOT_X} cy={PIVOT_Y} r={160} fill="none" stroke="#18181D" strokeWidth={1.5} />
          <line x1={520} y1={890} x2={1400} y2={890} stroke="#222227" strokeWidth={3} />
          <text
            x={160}
            y={140}
            fill="#71717A"
            fontSize={20}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
            letterSpacing="0.16em"
          >
            SEQ-03 // TANGENT VECTOR + DAMPED HARMONIC LOCK (k=220, c=14)
          </text>
        </g>
      )}

      {/* Pivot arm */}
      <g transform={`translate(${arm.x}, ${arm.y}) rotate(${arm.rotation})`} opacity={arm.opacity}>
        <rect x={0} y={-10} width={ORBIT_RADIUS} height={20} fill={border} stroke={ink} strokeWidth={2} />
        <circle cx={0} cy={0} r={28} fill="#111114" stroke={ink} strokeWidth={3} />
        <circle cx={0} cy={0} r={8} fill={accent} />
      </g>

      {/* Orbital carriage node */}
      <g transform={`translate(${node.x}, ${node.y}) rotate(${node.rotation})`} opacity={node.opacity}>
        <rect x={-48} y={-48} width={96} height={96} fill="#111114" stroke={ink} strokeWidth={3} />
        <rect x={-26} y={-26} width={52} height={52} fill={accent} />
        <circle cx={0} cy={0} r={7} fill="#09090B" />
      </g>

      {/* Counterweight slider */}
      <g transform={`translate(${cw.x}, ${cw.y})`} opacity={cw.opacity}>
        <rect x={-90} y={-28} width={180} height={56} fill="#111114" stroke={ink} strokeWidth={2.5} />
        <rect x={-72} y={-10} width={22} height={20} fill={cyan} />
        <text
          x={-34}
          y={7}
          fill={ink}
          fontSize={20}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
        >
          BAL-01
        </text>
      </g>

      {/* Spring-settled landing target reticle */}
      <g
        transform={`translate(${reticle.x}, ${reticle.y}) rotate(${reticle.rotation}) scale(${reticle.scaleX}, ${reticle.scaleY})`}
        opacity={reticle.opacity}
      >
        <circle cx={0} cy={0} r={68} fill="none" stroke={cyan} strokeWidth={2.5} strokeDasharray="12 8" />
        <path d="M -72 -44 L -72 -72 L -44 -72" fill="none" stroke={accent} strokeWidth={4} />
        <path d="M 44 -72 L 72 -72 L 72 -44" fill="none" stroke={accent} strokeWidth={4} />
        <path d="M -72 44 L -72 72 L -44 72" fill="none" stroke={accent} strokeWidth={4} />
        <path d="M 44 72 L 72 72 L 72 44" fill="none" stroke={accent} strokeWidth={4} />
      </g>
    </g>
  );
}

export const orbitalArcScene: SceneModule = {
  definition: orbitalArcDefinition,
  showcaseFrame: 62,
  Stage: OrbitalArcStage,
};
