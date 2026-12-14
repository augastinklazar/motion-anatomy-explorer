import { useMemo } from 'react';
import { clamp } from '../engine/easing';
import { STAGE_HEIGHT, STAGE_WIDTH, sampleLayerMotionPath } from '../engine/telemetry';
import type {
  CubicBezierParams,
  SceneDefinition,
  SceneEvaluation,
  XRayLayerTelemetry,
} from '../engine/types';

interface XRayOverlayProps {
  scene: SceneDefinition;
  bezier: CubicBezierParams;
  layers: SceneEvaluation['layers'];
  telemetry: XRayLayerTelemetry[];
  hoveredLayerId: string | null;
}

interface BadgeRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PendingBadge {
  key: string;
  layerId: string;
  kind: 'tag' | 'clip' | 'velocity';
  preferredX: number;
  preferredY: number;
  width: number;
  height: number;
  originX: number;
  originY: number;
  text: string;
  stroke: string;
  fillText: string;
  fontSize: number;
  textOffsetY: number;
  opacity: number;
}

interface PlacedBadge extends PendingBadge {
  x: number;
  y: number;
}

const STAGE_PAD = 12;
const BADGE_GAP = 6;
const BADGE_HEIGHT = 22;

function rectsOverlap(a: BadgeRect, b: BadgeRect, gap = BADGE_GAP): boolean {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
}

function clampBadge(x: number, y: number, width: number, height: number): { x: number; y: number } {
  return {
    x: clamp(x, STAGE_PAD, STAGE_WIDTH - STAGE_PAD - width),
    y: clamp(y, STAGE_PAD, STAGE_HEIGHT - STAGE_PAD - height),
  };
}

function resolveBadgePosition(
  preferredX: number,
  preferredY: number,
  width: number,
  height: number,
  placed: BadgeRect[],
): { x: number; y: number } {
  const stepY = height + BADGE_GAP;
  const stepX = 72;

  const tryPos = (rawX: number, rawY: number): { x: number; y: number } | null => {
    const pos = clampBadge(rawX, rawY, width, height);
    const candidate: BadgeRect = { x: pos.x, y: pos.y, width, height };
    for (const existing of placed) {
      if (rectsOverlap(candidate, existing)) {
        return null;
      }
    }
    return pos;
  };

  const exact = tryPos(preferredX, preferredY);
  if (exact) return exact;

  for (let ring = 1; ring <= 14; ring++) {
    const dy = ring * stepY;
    const dx = ring * stepX;
    const offsets: Array<[number, number]> = [
      [0, -dy],
      [0, dy],
      [dx, 0],
      [-dx, 0],
      [dx, -dy],
      [-dx, -dy],
      [dx, dy],
      [-dx, dy],
    ];
    for (const [ox, oy] of offsets) {
      const hit = tryPos(preferredX + ox, preferredY + oy);
      if (hit) return hit;
    }
  }

  return clampBadge(preferredX, preferredY, width, height);
}

export function XRayOverlay({
  scene,
  bezier,
  layers,
  telemetry,
  hoveredLayerId,
}: XRayOverlayProps) {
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

  const visibleLayers = telemetry.filter((layer) => (layers[layer.id]?.opacity ?? 1) >= 0.05);

  const orderedLayers =
    hoveredLayerId === null
      ? visibleLayers
      : [...visibleLayers].sort((a, b) =>
          a.id === hoveredLayerId ? -1 : b.id === hoveredLayerId ? 1 : 0,
        );

  const pendingTags: PendingBadge[] = [];
  const pendingClips: PendingBadge[] = [];
  const pendingVelocities: PendingBadge[] = [];

  const layerDrawData = visibleLayers.map((layer) => {
    const isHighlighted = hoveredLayerId === null || hoveredLayerId === layer.id;
    const opacity = isHighlighted ? 1 : 0.28;
    const { bounds, anchor, velocity, maskBounds } = layer;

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

    const tagText = `${layer.id.toUpperCase()} · ${Math.round(bounds.width)}×${Math.round(bounds.height)}`;
    const tagW = Math.max(152, Math.ceil(tagText.length * 8.1) + 18);
    pendingTags.push({
      key: `${layer.id}-tag`,
      layerId: layer.id,
      kind: 'tag',
      preferredX: bounds.x,
      preferredY: bounds.y - BADGE_HEIGHT - 4,
      width: tagW,
      height: BADGE_HEIGHT,
      originX: clamp(bounds.x + 24, STAGE_PAD, STAGE_WIDTH - STAGE_PAD),
      originY: clamp(bounds.y, STAGE_PAD, STAGE_HEIGHT - STAGE_PAD),
      text: tagText,
      stroke: '#FF3B1D',
      fillText: '#FF3B1D',
      fontSize: 13,
      textOffsetY: 15,
      opacity,
    });

    if (maskBounds) {
      const clipW = 104;
      pendingClips.push({
        key: `${layer.id}-clip`,
        layerId: layer.id,
        kind: 'clip',
        preferredX: maskBounds.x + maskBounds.width - clipW,
        preferredY: maskBounds.y + maskBounds.height + 4,
        width: clipW,
        height: BADGE_HEIGHT,
        originX: clamp(maskBounds.x + maskBounds.width - clipW / 2, STAGE_PAD, STAGE_WIDTH - STAGE_PAD),
        originY: clamp(maskBounds.y + maskBounds.height, STAGE_PAD, STAGE_HEIGHT - STAGE_PAD),
        text: 'CLIP MASK',
        stroke: '#F59E0B',
        fillText: '#F59E0B',
        fontSize: 13,
        textOffsetY: 15,
        opacity,
      });
    }

    if (showVector) {
      const velText = `${Math.round(velocity.speed)} px/s`;
      const velW = Math.max(92, Math.ceil(velText.length * 8.1) + 16);
      const nearlyHorizontal = Math.abs(velocity.vy) < velocity.speed * 0.35;
      const prefX = nearlyHorizontal
        ? tipX - velW / 2
        : velocity.vx >= 0
          ? tipX + 10
          : tipX - velW - 10;
      const prefY = nearlyHorizontal
        ? Math.max(tipY + 14, bounds.y + bounds.height + 6)
        : velocity.vy >= 0
          ? tipY + 6
          : tipY - BADGE_HEIGHT - 6;

      pendingVelocities.push({
        key: `${layer.id}-vel`,
        layerId: layer.id,
        kind: 'velocity',
        preferredX: prefX,
        preferredY: prefY,
        width: velW,
        height: BADGE_HEIGHT,
        originX: clamp(tipX, STAGE_PAD, STAGE_WIDTH - STAGE_PAD),
        originY: clamp(tipY, STAGE_PAD, STAGE_HEIGHT - STAGE_PAD),
        text: velText,
        stroke: '#00E5FF',
        fillText: '#00E5FF',
        fontSize: 13,
        textOffsetY: 15,
        opacity,
      });
    }

    return {
      layer,
      opacity,
      tipX,
      tipY,
      showVector,
      h1x,
      h1y,
      h2x,
      h2y,
    };
  });

  const sortWithHover = (items: PendingBadge[]) => {
    const priorityMap = new Map(orderedLayers.map((l, idx) => [l.id, idx]));
    return [...items].sort((a, b) => (priorityMap.get(a.layerId) ?? 0) - (priorityMap.get(b.layerId) ?? 0));
  };

  const allPending = [
    ...sortWithHover(pendingTags),
    ...sortWithHover(pendingClips),
    ...sortWithHover(pendingVelocities),
  ];

  const placedRects: BadgeRect[] = [];
  const placedBadges: PlacedBadge[] = [];

  for (const item of allPending) {
    const pos = resolveBadgePosition(
      item.preferredX,
      item.preferredY,
      item.width,
      item.height,
      placedRects,
    );
    placedRects.push({ x: pos.x, y: pos.y, width: item.width, height: item.height });
    placedBadges.push({ ...item, x: pos.x, y: pos.y });
  }

  return (
    <g pointerEvents="none">
      {/* Geometry layer: motion paths, clip masks, bounding boxes, anchor crosshairs, velocity arrows */}
      {layerDrawData.map(({ layer, opacity, tipX, tipY, showVector, h1x, h1y, h2x, h2y }) => {
        const { bounds, anchor, maskBounds } = layer;
        const pathD = motionPaths[layer.id];

        return (
          <g key={layer.id} opacity={opacity}>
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

            {maskBounds && (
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
            )}

            <rect
              x={bounds.x}
              y={bounds.y}
              width={Math.max(4, bounds.width)}
              height={Math.max(4, bounds.height)}
              fill="none"
              stroke="#FF3B1D"
              strokeWidth={1.75}
            />

            <g transform={`translate(${anchor.x}, ${anchor.y})`}>
              <circle cx={0} cy={0} r={7} fill="none" stroke="#FF3B1D" strokeWidth={2} />
              <line x1={-14} y1={0} x2={14} y2={0} stroke="#FF3B1D" strokeWidth={1.75} />
              <line x1={0} y1={-14} x2={0} y2={14} stroke="#FF3B1D" strokeWidth={1.75} />
            </g>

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
              </g>
            )}
          </g>
        );
      })}

      {/* De-overlapped badges rendered on top */}
      {placedBadges.map((badge) => {
        const cx = badge.x + badge.width / 2;
        const cy = badge.y + badge.height / 2;
        const shifted = Math.hypot(cx - badge.originX, cy - badge.originY) > 22;
        const attachX = clamp(badge.originX, badge.x, badge.x + badge.width);
        const attachY = clamp(badge.originY, badge.y, badge.y + badge.height);

        return (
          <g key={badge.key} opacity={badge.opacity}>
            {shifted && (
              <line
                x1={badge.originX}
                y1={badge.originY}
                x2={attachX}
                y2={attachY}
                stroke={badge.stroke}
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.65}
              />
            )}
            <rect
              data-xray-badge="true"
              data-xray-kind={badge.kind}
              x={badge.x}
              y={badge.y}
              width={badge.width}
              height={badge.height}
              fill="#09090B"
              stroke={badge.stroke}
              strokeWidth={1.25}
            />
            <text
              x={badge.x + 8}
              y={badge.y + badge.textOffsetY}
              fill={badge.fillText}
              fontSize={badge.fontSize}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
            >
              {badge.text}
            </text>
          </g>
        );
      })}
    </g>
  );
}
