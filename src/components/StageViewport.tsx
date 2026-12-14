import { useMemo, type RefObject } from 'react';
import { clamp } from '../engine/easing';
import type { CubicBezierParams, SceneEvaluation, SceneModule } from '../engine/types';
import { STAGE_HEIGHT, STAGE_WIDTH } from '../engine/telemetry';
import { XRayOverlay } from './XRayOverlay';

interface StageViewportProps {
  scene: SceneModule;
  frame: number;
  bezier: CubicBezierParams;
  evaluation: SceneEvaluation;
  showXRay: boolean;
  showOnionSkin: boolean;
  showGrid: boolean;
  hoveredLayerId: string | null;
  svgRef?: RefObject<SVGSVGElement | null>;
}

const ONION_PASSES = [
  { offset: -12, opacity: 0.12, tint: '#00E5FF', id: 'onion-m12' },
  { offset: -8, opacity: 0.18, tint: '#00E5FF', id: 'onion-m8' },
  { offset: -4, opacity: 0.28, tint: '#00E5FF', id: 'onion-m4' },
  { offset: 4, opacity: 0.16, tint: '#F59E0B', id: 'onion-p4' },
];

export function StageViewport({
  scene,
  frame,
  bezier,
  evaluation,
  showXRay,
  showOnionSkin,
  showGrid,
  hoveredLayerId,
  svgRef,
}: StageViewportProps) {
  const { definition, Stage } = scene;

  const onionEvaluations = useMemo(() => {
    if (!showOnionSkin) return [];
    return ONION_PASSES.map((pass) => {
      const targetFrame = clamp(frame + pass.offset, 0, definition.totalFrames);
      return {
        ...pass,
        evaluation: definition.evaluate(targetFrame, bezier),
      };
    });
  }, [showOnionSkin, frame, definition, bezier]);

  return (
    <main className="relative w-full lg:col-start-1 lg:row-start-2 lg:min-h-0 lg:h-full bg-[#09090B] flex items-center justify-center p-2 overflow-hidden">
      {/* Strict 16:9 Stage Frame */}
      <div
        className="relative w-full h-auto max-w-full max-h-full aspect-video border border-[#222227] bg-[#09090B] flex items-center justify-center"
        style={{
          width: 'min(100%, calc((100dvh - 152px) * 16 / 9))',
        }}
      >
        {/* Corner hardware registration ticks */}
        <span className="pointer-events-none absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-[#FF3B1D]" />
        <span className="pointer-events-none absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-[#FF3B1D]" />
        <span className="pointer-events-none absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-[#FF3B1D]" />
        <span className="pointer-events-none absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-[#FF3B1D]" />

        <svg
          ref={svgRef}
          viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
          className="w-full h-full block bg-[#09090B]"
          preserveAspectRatio="xMidYMid meet"
        >
          {/* Optional 12-column + rule-of-thirds Swiss grid */}
          {showGrid && (
            <g opacity={0.45}>
              {Array.from({ length: 11 }, (_, i) => {
                const x = ((i + 1) * STAGE_WIDTH) / 12;
                return (
                  <line
                    key={`col-${i}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={STAGE_HEIGHT}
                    stroke="#1D1D24"
                    strokeWidth={1.5}
                  />
                );
              })}
              {[1 / 3, 2 / 3].map((ratio, idx) => (
                <g key={`third-${idx}`}>
                  <line
                    x1={STAGE_WIDTH * ratio}
                    y1={0}
                    x2={STAGE_WIDTH * ratio}
                    y2={STAGE_HEIGHT}
                    stroke="#2A2A34"
                    strokeWidth={1.5}
                    strokeDasharray="6 6"
                  />
                  <line
                    x1={0}
                    y1={STAGE_HEIGHT * ratio}
                    x2={STAGE_WIDTH}
                    y2={STAGE_HEIGHT * ratio}
                    stroke="#2A2A34"
                    strokeWidth={1.5}
                    strokeDasharray="6 6"
                  />
                </g>
              ))}
              <line
                x1={STAGE_WIDTH / 2}
                y1={0}
                x2={STAGE_WIDTH / 2}
                y2={STAGE_HEIGHT}
                stroke="#32323D"
                strokeWidth={1.5}
              />
              <line
                x1={0}
                y1={STAGE_HEIGHT / 2}
                x2={STAGE_WIDTH}
                y2={STAGE_HEIGHT / 2}
                stroke="#32323D"
                strokeWidth={1.5}
              />
            </g>
          )}

          {/* Onion Skin deterministic ghost frames */}
          {showOnionSkin &&
            onionEvaluations.map((pass) => (
              <g key={pass.id} opacity={pass.opacity}>
                <Stage
                  evaluation={pass.evaluation}
                  idPrefix={pass.id}
                  ghostTint={pass.tint}
                />
              </g>
            ))}

          {/* Active Primary Frame */}
          <Stage evaluation={evaluation} idPrefix="main" />

          {/* X-Ray Telemetry Overlay */}
          {showXRay && (
            <XRayOverlay
              scene={definition}
              bezier={bezier}
              layers={evaluation.layers}
              telemetry={evaluation.telemetry}
              hoveredLayerId={hoveredLayerId}
            />
          )}
        </svg>
      </div>
    </main>
  );
}
