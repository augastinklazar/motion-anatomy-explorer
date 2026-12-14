import { useMemo, useRef, useState } from 'react';
import {
  BEZIER_PRESETS,
  clamp,
  clamp01,
} from '../engine/easing';
import { sampleBezierPoints, sampleSceneVelocityProfile } from '../engine/telemetry';
import type { CubicBezierParams, SceneDefinition, SceneEvaluation } from '../engine/types';

interface BezierGraphEditorProps {
  scene: SceneDefinition;
  bezier: CubicBezierParams;
  onChangeBezier: (next: CubicBezierParams) => void;
  onResetBezier: () => void;
  frame: number;
  evaluation: SceneEvaluation;
}

const SVG_W = 280;
const SVG_H = 210;
const PAD_X = 24;
const PAD_Y = 36;
const PLOT_W = SVG_W - PAD_X * 2;
const PLOT_H = SVG_H - PAD_Y * 2;

function toSvgX(t: number): number {
  return PAD_X + t * PLOT_W;
}

function toSvgY(y: number): number {
  return PAD_Y + (1 - y) * PLOT_H;
}

export function BezierGraphEditor({
  scene,
  bezier,
  onChangeBezier,
  onResetBezier,
  frame,
  evaluation,
}: BezierGraphEditorProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<'p1' | 'p2' | null>(null);

  const curvePath = useMemo(() => {
    const pts = sampleBezierPoints(bezier, 48);
    return pts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toSvgX(p.t).toFixed(2)} ${toSvgY(p.y).toFixed(2)}`)
      .join(' ');
  }, [bezier]);

  const velocityAreaPath = useMemo(() => {
    const pts = sampleSceneVelocityProfile(scene, bezier, 48);
    const maxV = Math.max(1.5, ...pts.map((p) => p.velocity));
    const lineParts = pts.map((p, idx) => {
      const x = toSvgX(p.t);
      const y = toSvgY((p.velocity / maxV) * 0.72);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
    });
    return `${lineParts.join(' ')} L ${toSvgX(1).toFixed(2)} ${toSvgY(0).toFixed(2)} L ${toSvgX(0).toFixed(2)} ${toSvgY(0).toFixed(2)} Z`;
  }, [scene, bezier]);

  const updateHandleFromPointer = (clientX: number, clientY: number, handle: 'p1' | 'p2') => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = ((clientX - rect.left) / rect.width) * SVG_W;
    const svgY = ((clientY - rect.top) / rect.height) * SVG_H;

    const normX = clamp01((svgX - PAD_X) / PLOT_W);
    const normY = clamp(1 - (svgY - PAD_Y) / PLOT_H, -0.32, 1.32);

    const roundedX = Math.round(normX * 100) / 100;
    const roundedY = Math.round(normY * 100) / 100;

    if (handle === 'p1') {
      onChangeBezier({ ...bezier, x1: roundedX, y1: roundedY });
    } else {
      onChangeBezier({ ...bezier, x2: roundedX, y2: roundedY });
    }
  };

  const normT = scene.totalFrames > 0 ? clamp01(frame / scene.totalFrames) : 0;
  const playX = toSvgX(normT);
  const playY = toSvgY(evaluation.primaryProgress);

  const p1X = toSvgX(bezier.x1);
  const p1Y = toSvgY(bezier.y1);
  const p2X = toSvgX(bezier.x2);
  const p2Y = toSvgY(bezier.y2);

  return (
    <section className="border-b border-[#222227] p-3 flex flex-col gap-2.5 select-none">
      <div className="flex items-center justify-between">
        <span className="font-mono-tabular text-[11px] font-semibold tracking-[0.12em] text-[#F4F4F5] uppercase">
          GRAPH EDITOR // BEZIER
        </span>
        <button
          type="button"
          onClick={onResetBezier}
          className="px-2 py-0.5 border border-[#222227] bg-[#09090B] hover:border-[#FF3B1D] font-mono-tabular text-[10px] tracking-[0.1em] text-[#71717A] hover:text-[#F4F4F5] cursor-pointer"
        >
          RESET [R]
        </button>
      </div>

      {/* Interactive SVG Curve Canvas */}
      <div className="border border-[#222227] bg-[#09090B] p-1">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-[182px] block touch-none"
          onPointerMove={(e) => {
            if (draggingHandle) {
              updateHandleFromPointer(e.clientX, e.clientY, draggingHandle);
            }
          }}
          onPointerUp={() => setDraggingHandle(null)}
          onPointerCancel={() => setDraggingHandle(null)}
        >
          {/* Graph unit grid */}
          {[0, 0.25, 0.5, 0.75, 1].map((g) => (
            <g key={g}>
              <line
                x1={toSvgX(g)}
                y1={toSvgY(0)}
                x2={toSvgX(g)}
                y2={toSvgY(1)}
                stroke={g === 0 || g === 1 ? '#2A2A32' : '#18181D'}
                strokeWidth={1}
              />
              <line
                x1={toSvgX(0)}
                y1={toSvgY(g)}
                x2={toSvgX(1)}
                y2={toSvgY(g)}
                stroke={g === 0 || g === 1 ? '#2A2A32' : '#18181D'}
                strokeWidth={1}
              />
            </g>
          ))}

          {/* Velocity profile area */}
          <path d={velocityAreaPath} fill="#00E5FF" opacity={0.12} />

          {/* Linear diagonal */}
          <line
            x1={toSvgX(0)}
            y1={toSvgY(0)}
            x2={toSvgX(1)}
            y2={toSvgY(1)}
            stroke="#27272E"
            strokeWidth={1}
            strokeDasharray="3 3"
          />

          {/* Vertical time playhead */}
          <line
            x1={playX}
            y1={PAD_Y - 14}
            x2={playX}
            y2={SVG_H - PAD_Y + 14}
            stroke="#FF3B1D"
            strokeWidth={1}
            opacity={0.7}
          />

          {/* Cubic-bezier curve */}
          <path d={curvePath} fill="none" stroke="#F4F4F5" strokeWidth={2} />

          {/* Handle stalks */}
          <line
            x1={toSvgX(0)}
            y1={toSvgY(0)}
            x2={p1X}
            y2={p1Y}
            stroke="#00E5FF"
            strokeWidth={1.25}
            strokeDasharray="3 2"
          />
          <line
            x1={toSvgX(1)}
            y1={toSvgY(1)}
            x2={p2X}
            y2={p2Y}
            stroke="#00E5FF"
            strokeWidth={1.25}
            strokeDasharray="3 2"
          />

          {/* Synced Progress Dot */}
          <circle cx={playX} cy={playY} r={4.5} fill="#FF3B1D" stroke="#09090B" strokeWidth={1.5} />

          {/* Interactive P1 Handle */}
          <circle
            cx={p1X}
            cy={p1Y}
            r={6.5}
            fill={draggingHandle === 'p1' ? '#00E5FF' : '#09090B'}
            stroke="#00E5FF"
            strokeWidth={2}
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingHandle('p1');
            }}
          />

          {/* Interactive P2 Handle */}
          <circle
            cx={p2X}
            cy={p2Y}
            r={6.5}
            fill={draggingHandle === 'p2' ? '#00E5FF' : '#09090B'}
            stroke="#00E5FF"
            strokeWidth={2}
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setDraggingHandle('p2');
            }}
          />
        </svg>
      </div>

      {/* Numeric Cubic-Bezier Readout */}
      <div className="flex items-center justify-between border border-[#222227] bg-[#09090B] px-2.5 py-1.5 font-mono-tabular text-[11px]">
        <span className="text-[#71717A]">CB</span>
        <span className="text-[#00E5FF]">
          ({bezier.x1.toFixed(2)}, {bezier.y1.toFixed(2)}, {bezier.x2.toFixed(2)}, {bezier.y2.toFixed(2)})
        </span>
      </div>

      {/* Easing Presets */}
      <div className="grid grid-cols-3 gap-1">
        {BEZIER_PRESETS.map((preset) => {
          const isMatch =
            Math.abs(preset.bezier.x1 - bezier.x1) < 0.02 &&
            Math.abs(preset.bezier.y1 - bezier.y1) < 0.02 &&
            Math.abs(preset.bezier.x2 - bezier.x2) < 0.02 &&
            Math.abs(preset.bezier.y2 - bezier.y2) < 0.02;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChangeBezier(preset.bezier)}
              className={`py-1 px-1.5 border font-mono-tabular text-[9px] tracking-[0.06em] uppercase cursor-pointer truncate ${
                isMatch
                  ? 'bg-[#1A1A1F] border-[#00E5FF] text-[#F4F4F5]'
                  : 'bg-[#09090B] border-[#222227] text-[#71717A] hover:text-[#F4F4F5]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}
