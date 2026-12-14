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

const TOTAL_FRAMES = 150;
const FPS = 60;
const DEFAULT_BEZIER: CubicBezierParams = { x1: 0.22, y1: 1, x2: 0.36, y2: 1 };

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

  // Module 1: Oscilloscope Card (top-left large)
  const pScope = solveCubicBezier(remap(f, 6, 62), bezier);
  const scopeW = 860;
  const scopeH = 420;
  const scopeX = lerp(120, 210, pScope);
  const scopeY = lerp(240, 170, pScope);
  const scopeScale = lerp(0.88, 1, pScope);

  // Module 2: Telemetry Meter Card (top-right)
  const pMeter = solveCubicBezier(remap(f, 18, 76), bezier);
  const meterW = 600;
  const meterH = 420;
  const meterX = lerp(1220, 1110, pMeter);
  const meterY = lerp(260, 170, pMeter);
  const meterScale = lerp(0.86, 1, pMeter);

  // Module 3: Dial Rotor Card (bottom-left)
  const pDial = solveCubicBezier(remap(f, 30, 92), bezier);
  const dialW = 460;
  const dialH = 290;
  const dialX = lerp(140, 210, pDial);
  const dialY = lerp(740, 626, pDial);
  const dialRot = lerp(-12, 0, pDial);

  // Module 4: Coordinate Plate (bottom-center)
  const pCoord = solveCubicBezier(remap(f, 42, 106), bezier);
  const coordW = 540;
  const coordH = 290;
  const coordX = lerp(710, 706, pCoord);
  const coordY = lerp(770, 626, pCoord);
  const coordScale = lerp(0.9, 1, pCoord);

  // Module 5: Status Strip (bottom-right)
  const pStatus = solveCubicBezier(remap(f, 54, 120), bezier);
  const statusW = 424;
  const statusH = 290;
  const statusX = lerp(1410, 1286, pStatus);
  const statusY = lerp(710, 626, pStatus);
  const statusRot = lerp(9, 0, pStatus);

  return {
    'mod-scope': {
      x: scopeX,
      y: scopeY,
      scaleX: scopeScale,
      scaleY: scopeScale,
      rotation: 0,
      opacity: clamp(remap(f, 6, 18), 0, 1),
      progress: pScope,
      bounds: { x: scopeX, y: scopeY, width: scopeW * scopeScale, height: scopeH * scopeScale },
      anchor: { x: scopeX + (scopeW * scopeScale) / 2, y: scopeY + (scopeH * scopeScale) / 2 },
      maskBounds: { x: scopeX + 28, y: scopeY + 84, width: 804 * scopeScale, height: 260 * scopeScale },
    },
    'mod-meter': {
      x: meterX,
      y: meterY,
      scaleX: meterScale,
      scaleY: meterScale,
      rotation: 0,
      opacity: clamp(remap(f, 18, 30), 0, 1),
      progress: pMeter,
      bounds: { x: meterX, y: meterY, width: meterW * meterScale, height: meterH * meterScale },
      anchor: { x: meterX + (meterW * meterScale) / 2, y: meterY + (meterH * meterScale) / 2 },
    },
    'mod-dial': {
      x: dialX,
      y: dialY,
      scaleX: 1,
      scaleY: 1,
      rotation: dialRot,
      opacity: clamp(remap(f, 30, 42), 0, 1),
      progress: pDial,
      bounds: { x: dialX, y: dialY, width: dialW, height: dialH },
      anchor: { x: dialX + dialW / 2, y: dialY + dialH / 2 },
    },
    'mod-coord': {
      x: coordX,
      y: coordY,
      scaleX: coordScale,
      scaleY: coordScale,
      rotation: 0,
      opacity: clamp(remap(f, 42, 54), 0, 1),
      progress: pCoord,
      bounds: { x: coordX, y: coordY, width: coordW * coordScale, height: coordH * coordScale },
      anchor: { x: coordX + (coordW * coordScale) / 2, y: coordY + (coordH * coordScale) / 2 },
    },
    'mod-status': {
      x: statusX,
      y: statusY,
      scaleX: 1,
      scaleY: 1,
      rotation: statusRot,
      opacity: clamp(remap(f, 54, 66), 0, 1),
      progress: pStatus,
      bounds: { x: statusX, y: statusY, width: statusW, height: statusH },
      anchor: { x: statusX + statusW / 2, y: statusY + statusH / 2 },
    },
  };
}

const LAYER_LABELS: Record<string, string> = {
  'mod-scope': 'MOD-01 // OSCILLOSCOPE',
  'mod-meter': 'MOD-02 // GAIN BARS',
  'mod-dial': 'MOD-03 // ROTARY DIAL',
  'mod-coord': 'MOD-04 // MATRIX PLATE',
  'mod-status': 'MOD-05 // BUS LOCK',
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
      activeCurveId: 'stagger-bezier',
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

export const bentoStaggerDefinition: SceneDefinition = {
  id: 'bento-stagger',
  title: '02 // BENTO STAGGER GRID',
  subtitle: 'Phase-Shifted 5-Module Hardware Matrix',
  totalFrames: TOTAL_FRAMES,
  fps: FPS,
  defaultBezier: DEFAULT_BEZIER,
  keyframes: [0, 6, 18, 30, 42, 54, 92, 120, 150],
  evaluate,
};

function buildOscilloscopePath(phase: number): string {
  const parts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const x = 28 + u * 804;
    const y = 214 + Math.sin(u * Math.PI * 5 - phase * Math.PI * 2) * 76 * Math.sin(u * Math.PI);
    parts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return parts.join(' ');
}

function BentoStaggerStage({ evaluation, idPrefix, ghostTint }: SceneRenderProps) {
  const scope = evaluation.layers['mod-scope'];
  const meter = evaluation.layers['mod-meter'];
  const dial = evaluation.layers['mod-dial'];
  const coord = evaluation.layers['mod-coord'];
  const status = evaluation.layers['mod-status'];

  const ink = ghostTint ?? '#F4F4F5';
  const accent = ghostTint ?? '#FF3B1D';
  const cyan = ghostTint ?? '#00E5FF';
  const border = ghostTint ?? '#2A2A32';
  const fillPanel = ghostTint ? 'none' : '#111114';

  const wavePath = buildOscilloscopePath(scope.progress);
  const meterLevels = [0.42, 0.78, 0.94, 0.65, 0.88, 0.52, 0.72, 0.84];

  return (
    <g>
      <defs>
        <clipPath id={`${idPrefix}-scope-clip`}>
          <rect x={28} y={84} width={804} height={260} />
        </clipPath>
      </defs>

      {/* Module 1: Oscilloscope Card */}
      <g
        transform={`translate(${scope.x}, ${scope.y}) scale(${scope.scaleX}, ${scope.scaleY})`}
        opacity={scope.opacity}
      >
        <rect x={0} y={0} width={860} height={420} fill={fillPanel} stroke={border} strokeWidth={2} />
        <text
          x={28}
          y={46}
          fill={ink}
          fontSize={22}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          letterSpacing="0.14em"
        >
          CH-01 // WAVEFORM PHASE
        </text>
        <line x1={0} y1={66} x2={860} y2={66} stroke={border} strokeWidth={1.5} />
        <g clipPath={`url(#${idPrefix}-scope-clip)`}>
          <rect x={28} y={84} width={804} height={260} fill="none" stroke={border} strokeWidth={1} />
          <line x1={28} y1={214} x2={832} y2={214} stroke={border} strokeWidth={1} strokeDasharray="6 6" />
          <path d={wavePath} fill="none" stroke={accent} strokeWidth={4} />
        </g>
        <text
          x={28}
          y={386}
          fill={cyan}
          fontSize={18}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
        >
          CLIPPED SIGNAL WINDOW // 804×260 PX
        </text>
      </g>

      {/* Module 2: Telemetry Meter Card */}
      <g
        transform={`translate(${meter.x}, ${meter.y}) scale(${meter.scaleX}, ${meter.scaleY})`}
        opacity={meter.opacity}
      >
        <rect x={0} y={0} width={600} height={420} fill={fillPanel} stroke={border} strokeWidth={2} />
        <text
          x={28}
          y={46}
          fill={ink}
          fontSize={22}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          letterSpacing="0.14em"
        >
          CH-02 // LEVEL BUS
        </text>
        <line x1={0} y1={66} x2={600} y2={66} stroke={border} strokeWidth={1.5} />
        {meterLevels.map((lvl, idx) => {
          const barH = 260 * lvl * clamp(meter.progress, 0, 1.15);
          const bx = 46 + idx * 66;
          return (
            <g key={idx}>
              <rect x={bx} y={96} width={38} height={260} fill="none" stroke={border} strokeWidth={1.5} />
              <rect
                x={bx + 4}
                y={356 - barH}
                width={30}
                height={Math.max(4, barH)}
                fill={idx === 2 ? accent : ink}
              />
            </g>
          );
        })}
      </g>

      {/* Module 3: Dial Rotor Card */}
      <g
        transform={`translate(${dial.x + 230}, ${dial.y + 145}) rotate(${dial.rotation}) translate(-230, -145)`}
        opacity={dial.opacity}
      >
        <rect x={0} y={0} width={460} height={290} fill={fillPanel} stroke={border} strokeWidth={2} />
        <text
          x={24}
          y={42}
          fill={ink}
          fontSize={20}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          letterSpacing="0.14em"
        >
          ROTOR // {Math.round(dial.progress * 270)}°
        </text>
        <circle cx={230} cy={166} r={84} fill="none" stroke={border} strokeWidth={2} />
        <circle cx={230} cy={166} r={66} fill="none" stroke={ink} strokeWidth={2.5} strokeDasharray="8 6" />
        <g transform={`translate(230, 166) rotate(${lerp(-135, 135, dial.progress)})`}>
          <line x1={0} y1={0} x2={0} y2={-72} stroke={accent} strokeWidth={5} />
          <circle cx={0} cy={0} r={10} fill={ink} />
        </g>
      </g>

      {/* Module 4: Coordinate Plate */}
      <g
        transform={`translate(${coord.x}, ${coord.y}) scale(${coord.scaleX}, ${coord.scaleY})`}
        opacity={coord.opacity}
      >
        <rect x={0} y={0} width={540} height={290} fill={fillPanel} stroke={border} strokeWidth={2} />
        <text
          x={24}
          y={42}
          fill={ink}
          fontSize={20}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          letterSpacing="0.14em"
        >
          MATRIX // STAGGER +12F
        </text>
        <line x1={0} y1={62} x2={540} y2={62} stroke={border} strokeWidth={1.5} />
        {[0, 1, 2, 3].map((row) =>
          [0, 1, 2, 3, 4, 5].map((col) => {
            const active = (row * 6 + col) / 24 <= coord.progress;
            return (
              <rect
                key={`${row}-${col}`}
                x={34 + col * 82}
                y={88 + row * 46}
                width={62}
                height={30}
                fill={active ? (row === 1 && col === 3 ? accent : ink) : 'none'}
                stroke={border}
                strokeWidth={1.5}
              />
            );
          }),
        )}
      </g>

      {/* Module 5: Status Strip */}
      <g
        transform={`translate(${status.x + 212}, ${status.y + 145}) rotate(${status.rotation}) translate(-212, -145)`}
        opacity={status.opacity}
      >
        <rect x={0} y={0} width={424} height={290} fill={fillPanel} stroke={border} strokeWidth={2} />
        <rect x={24} y={24} width={22} height={22} fill={accent} />
        <text
          x={60}
          y={43}
          fill={ink}
          fontSize={20}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          letterSpacing="0.14em"
        >
          BUS // SYNCED
        </text>
        <text
          x={24}
          y={156}
          fill={ink}
          fontSize={72}
          fontWeight={800}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
        >
          {Math.round(status.progress * 100)
            .toString()
            .padStart(3, '0')}
          %
        </text>
        <rect x={24} y={214} width={376} height={18} fill="none" stroke={border} strokeWidth={1.5} />
        <rect
          x={28}
          y={218}
          width={Math.max(4, 368 * clamp(status.progress, 0, 1))}
          height={10}
          fill={cyan}
        />
      </g>
    </g>
  );
}

export const bentoStaggerScene: SceneModule = {
  definition: bentoStaggerDefinition,
  showcaseFrame: 48,
  Stage: BentoStaggerStage,
};
