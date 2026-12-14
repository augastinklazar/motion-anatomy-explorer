import { useMemo } from 'react';
import { sampleLayerMotionPath } from '../engine/telemetry';
import type { CubicBezierParams, SceneDefinition, XRayLayerTelemetry } from '../engine/types';

interface XRayOverlayProps {
  scene: SceneDefinition;
  bezier: CubicBezierParams;
  telemetry: XRayLayerTelemetry[];
  hoveredLayerId: string | null;
}

export function XRayOverlay({ scene, bezier, telemetry, hoveredLayerId }: XRayOverlayProps) {
  const motionPaths = useMemo(() => {
    const map: Record<string, string> = {};
    const layerIds = scene.evaluate(0, bezier).telemetry.map((l) => l.id);
    for (const layerId of layerIds) {
      const pts = sampleLayerMotionPath(scene, layerId, bezier, 36);
      if (pts.length > 1) {
        map[layerId] = pts
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join(' ');
      }
    }
    return map;
  }, [scene, bezier]);

  return (
    <g pointerEvents="none">
      {telemetry.map((layer) => {
        const isHighlighted = hoveredLayerId === null || hoveredLayerId === layer.id;
        const opacity = isHighlighted ? 1 : 0.28;
        const { bounds, anchor, velocity, maskBounds } = layer;

        // Scale velocity vector cleanly into stage coordinates (max 240px)
        const rawScale = 0.14;
        const rawLen = velocity.speed * rawScale;
        const clampedLen = Math.min(240, rawLen);
        const factor = rawLen > 1e-3 ? clampedLen / rawLen : 0;
        const tipX = anchor.x + velocity.vx * rawScale * factor;
        const tipY = anchor.y + velocity.vy * rawScale * factor;
        const showVector = velocity.speed > 12;

        const angle = Math.atan2(tipY - anchor.y, tipX - anchor.x);
        const headLen = 14;
        const h1x = tipX - headLen * Math.cos(angle - Math.PI / 6);
        const h1y = tipY - headLen * Math.sin(angle - Math.PI / 6);
        const h2x = tipX - headLen * Math.cos(angle + Math.PI / 6);
        const h2y = tipY - headLen * Math.sin(angle + Math.PI / 6);

        const pathD = motionPaths[layer.id];

        return (
          <g key={layer.id} opacity={opacity}>
            {/* Motion path trajectory */}
            {pathD && (
              <path
                d={pathD}
                fill="none"
                stroke="#00E5FF"
                strokeWidth={1.5}
                strokeDasharray="4 6"
                opacity={0.45}
              />
            )}

            {/* ClipPath mask boundary */}
            {maskBounds && (
              <g>
                <rect
                  x={maskBounds.x}
                  y={maskBounds.y}
                  width={maskBounds.width}
                  height={maskBounds.height}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth={2}
                  strokeDasharray="10 6"
                />
                <rect
                  x={maskBounds.x}
                  y={maskBounds.y - 24}
                  width={126}
                  height={22}
                  fill="#09090B"
                  stroke="#F59E0B"
                  strokeWidth={1.5}
                />
                <text
                  x={maskBounds.x + 8}
                  y={maskBounds.y - 8}
                  fill="#F59E0B"
                  fontSize={14}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
                >
                  CLIP MASK
                </text>
              </g>
            )}

            {/* Layer bounding box */}
            <rect
              x={bounds.x}
              y={bounds.y}
              width={Math.max(4, bounds.width)}
              height={Math.max(4, bounds.height)}
              fill="none"
              stroke="#FF3B1D"
              strokeWidth={1.75}
            />

            {/* Layer telemetry tag */}
            <rect
              x={bounds.x}
              y={Math.max(4, bounds.y - 24)}
              width={254}
              height={22}
              fill="#09090B"
              stroke="#FF3B1D"
              strokeWidth={1.25}
            />
            <text
              x={bounds.x + 8}
              y={Math.max(20, bounds.y - 8)}
              fill="#FF3B1D"
              fontSize={13}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
            >
              {layer.id.toUpperCase()} · {Math.round(bounds.width)}×{Math.round(bounds.height)}
            </text>

            {/* Anchor crosshair */}
            <g transform={`translate(${anchor.x}, ${anchor.y})`}>
              <circle cx={0} cy={0} r={7} fill="none" stroke="#FF3B1D" strokeWidth={2} />
              <line x1={-14} y1={0} x2={14} y2={0} stroke="#FF3B1D" strokeWidth={1.75} />
              <line x1={0} y1={-14} x2={0} y2={14} stroke="#FF3B1D" strokeWidth={1.75} />
            </g>

            {/* Instantaneous velocity vector */}
            {showVector && (
              <g>
                <line
                  x1={anchor.x}
                  y1={anchor.y}
                  x2={tipX}
                  y2={tipY}
                  stroke="#00E5FF"
                  strokeWidth={2.75}
                />
                <polygon
                  points={`${tipX},${tipY} ${h1x},${h1y} ${h2x},${h2y}`}
                  fill="#00E5FF"
                />
                <rect
                  x={tipX + 8}
                  y={tipY - 12}
                  width={118}
                  height={22}
                  fill="#09090B"
                  stroke="#00E5FF"
                  strokeWidth={1.25}
                />
                <text
                  x={tipX + 14}
                  y={tipY + 3}
                  fill="#00E5FF"
                  fontSize={13}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
                >
                  {Math.round(velocity.speed)} px/s
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
