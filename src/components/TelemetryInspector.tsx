import type { XRayLayerTelemetry } from '../engine/types';

interface TelemetryInspectorProps {
  telemetry: XRayLayerTelemetry[];
  hoveredLayerId: string | null;
  onHoverLayer: (id: string | null) => void;
}

export function TelemetryInspector({
  telemetry,
  hoveredLayerId,
  onHoverLayer,
}: TelemetryInspectorProps) {
  return (
    <section className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="px-3 py-2 border-b border-[#222227] flex items-center justify-between shrink-0">
        <span className="font-mono-tabular text-[11px] font-semibold tracking-[0.12em] text-[#F4F4F5] uppercase">
          LAYER TELEMETRY ({telemetry.length})
        </span>
        <span className="font-mono-tabular text-[10px] text-[#71717A]">HOVER TO ISOLATE</span>
      </div>

      <div className="flex-1 overflow-y-auto hardware-scroll divide-y divide-[#1A1A1F]">
        {telemetry.map((layer) => {
          const isHovered = hoveredLayerId === layer.id;
          return (
            <div
              key={layer.id}
              onMouseEnter={() => onHoverLayer(layer.id)}
              onMouseLeave={() => onHoverLayer(null)}
              className={`px-3 py-2 font-mono-tabular text-[10px] transition-none ${
                isHovered ? 'bg-[#19191E]' : 'bg-transparent hover:bg-[#16161B]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[#F4F4F5] font-semibold truncate">{layer.label}</span>
                {layer.maskBounds && (
                  <span className="px-1 py-px border border-[#F59E0B] text-[#F59E0B] text-[9px] shrink-0">
                    CLIP
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-x-2 gap-y-0.5 text-[#71717A]">
                <div>
                  POS{' '}
                  <span className="text-[#D4D4D8]">
                    {Math.round(layer.bounds.x)},{Math.round(layer.bounds.y)}
                  </span>
                </div>
                <div>
                  ANC{' '}
                  <span className="text-[#D4D4D8]">
                    {Math.round(layer.anchor.x)},{Math.round(layer.anchor.y)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[#00E5FF] font-semibold">
                    {Math.round(layer.velocity.speed)}
                  </span>{' '}
                  px/s
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
