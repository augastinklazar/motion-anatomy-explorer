import { useEffect, useRef, useState } from 'react';
import type { PlaybackRate } from '../engine/useTimeline';
import type { SceneModule } from '../engine/types';
import { formatTimecode } from '../engine/telemetry';

export interface ExportUiState {
  kind: 'idle' | 'png' | 'webm';
  progress: number;
  statusMessage: string | null;
  isError?: boolean;
}

interface TopBarProps {
  scenes: SceneModule[];
  activeSceneIndex: number;
  onSelectScene: (index: number) => void;
  frame: number;
  totalFrames: number;
  fps: number;
  peakSpeed: number;
  showXRay: boolean;
  onToggleXRay: () => void;
  showOnionSkin: boolean;
  onToggleOnionSkin: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  playbackRate: PlaybackRate;
  onChangePlaybackRate: (rate: PlaybackRate) => void;
  exportState: ExportUiState;
  onExportPng: () => void;
  onExportWebm: () => void;
}

const RATES: PlaybackRate[] = [0.25, 0.5, 1, 2];

export function TopBar({
  scenes,
  activeSceneIndex,
  onSelectScene,
  frame,
  totalFrames,
  fps,
  peakSpeed,
  showXRay,
  onToggleXRay,
  showOnionSkin,
  onToggleOnionSkin,
  showGrid,
  onToggleGrid,
  isMuted,
  onToggleMute,
  playbackRate,
  onChangePlaybackRate,
  exportState,
  onExportPng,
  onExportWebm,
}: TopBarProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [exportOpen]);

  const wholeFrame = Math.round(frame);
  const framePad = String(wholeFrame).padStart(3, '0');
  const totalPad = String(totalFrames).padStart(3, '0');
  const isExporting = exportState.kind !== 'idle';

  const exportButtonLabel =
    exportState.kind === 'webm'
      ? `REC ${String(exportState.progress).padStart(2, '0')}%`
      : exportState.kind === 'png'
        ? 'SAVING'
        : 'EXPORT';

  return (
    <header className="lg:col-span-2 lg:row-start-1 min-h-[40px] lg:h-[40px] w-full bg-[#111114] border-b border-[#222227] px-2 lg:px-3 py-1.5 lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 select-none">
      {/* Left: Brand mark + Scene Switcher */}
      <div className="flex items-center justify-between w-full lg:w-auto gap-2 lg:gap-2.5 shrink-0">
        <div className="flex items-center gap-2 pr-2 lg:pr-2.5 lg:border-r border-[#222227] shrink-0">
          <span className="inline-block w-2 h-2 bg-[#FF3B1D]" />
          <span className="font-mono-tabular text-[11px] font-bold tracking-[0.16em] lg:tracking-[0.18em] text-[#F4F4F5] uppercase">
            MOTION<span className="xl:inline lg:hidden inline"> ANATOMY</span>
          </span>
        </div>

        <nav className="flex items-center gap-1" aria-label="Scene selector">
          {scenes.map((scene, idx) => {
            const active = idx === activeSceneIndex;
            const code = String(idx + 1).padStart(2, '0');
            return (
              <button
                key={scene.definition.id}
                type="button"
                onClick={() => onSelectScene(idx)}
                title={`${scene.definition.title} [${idx + 1}]`}
                className={`h-[26px] px-2 border font-mono-tabular text-[11px] tracking-[0.1em] uppercase cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#1A1A1F] border-[#FF3B1D] text-[#F4F4F5]'
                    : 'bg-[#09090B] border-[#222227] text-[#71717A] hover:text-[#F4F4F5] hover:border-[#3F3F46]'
                }`}
              >
                <span className={active ? 'text-[#FF3B1D]' : 'text-[#52525B]'}>{code}</span>
                <span className="hidden 2xl:inline truncate max-w-[120px]">
                  {scene.definition.id.replace('-', ' ')}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Center: Live Tabular Telemetry Strip */}
      <div className="flex items-center justify-between lg:justify-start w-full lg:w-auto gap-2 lg:gap-3 font-mono-tabular text-[10px] lg:text-[11px] tracking-[0.06em] shrink-0">
        <div className="flex items-center gap-1.5">
          <span className="text-[#71717A]">TC</span>
          <span className="text-[#F4F4F5] font-semibold">{formatTimecode(frame, fps)}</span>
        </div>
        <div className="h-3 w-px bg-[#222227]" />
        <div className="flex items-center gap-1.5">
          <span className="text-[#71717A]">FRAME</span>
          <span className="text-[#FF3B1D] font-semibold">
            {framePad}/{totalPad}
          </span>
        </div>
        <div className="h-3 w-px bg-[#222227] hidden xl:block" />
        <div className="hidden xl:flex items-center gap-1.5">
          <span className="text-[#71717A]">RATE</span>
          <span className="text-[#F4F4F5]">{fps} FPS</span>
        </div>
        <div className="h-3 w-px bg-[#222227]" />
        <div className="flex items-center gap-1.5 xl:min-w-[112px]">
          <span className="text-[#71717A]">PEAK</span>
          <span className="text-[#00E5FF] font-semibold">
            {Math.round(peakSpeed).toString().padStart(4, '0')} PX/S
          </span>
        </div>
      </div>

      {/* Right: Hardware Mode Switches, SFX, Export & Speed */}
      <div className="flex items-center justify-between lg:justify-end w-full lg:w-auto gap-1 sm:gap-1.5 shrink-0">
        <div className="flex items-center gap-1 sm:gap-1.5 w-full sm:w-auto justify-between sm:justify-start">
          <button
            type="button"
            onClick={onToggleXRay}
            aria-pressed={showXRay}
            title="Toggle X-Ray Telemetry [X]"
            className={`h-[26px] px-1.5 sm:px-2 border font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.06em] sm:tracking-[0.08em] uppercase cursor-pointer flex items-center gap-1 ${
              showXRay
                ? 'bg-[#1D1210] border-[#FF3B1D] text-[#F4F4F5]'
                : 'bg-[#09090B] border-[#222227] text-[#71717A] hover:text-[#F4F4F5]'
            }`}
          >
            <span className={`w-1.5 h-1.5 ${showXRay ? 'bg-[#FF3B1D]' : 'bg-[#3F3F46]'}`} />
            <span>
              X-RAY<span className="hidden 2xl:inline"> [X]</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleOnionSkin}
            aria-pressed={showOnionSkin}
            title="Toggle Onion Skin [O]"
            className={`h-[26px] px-1.5 sm:px-2 border font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.06em] sm:tracking-[0.08em] uppercase cursor-pointer flex items-center gap-1 ${
              showOnionSkin
                ? 'bg-[#0D1A1E] border-[#00E5FF] text-[#F4F4F5]'
                : 'bg-[#09090B] border-[#222227] text-[#71717A] hover:text-[#F4F4F5]'
            }`}
          >
            <span className={`w-1.5 h-1.5 ${showOnionSkin ? 'bg-[#00E5FF]' : 'bg-[#3F3F46]'}`} />
            <span>
              ONION<span className="hidden 2xl:inline"> [O]</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleGrid}
            aria-pressed={showGrid}
            title="Toggle Composition Grid [G]"
            className={`h-[26px] px-1.5 sm:px-2 border font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.06em] sm:tracking-[0.08em] uppercase cursor-pointer flex items-center gap-1 ${
              showGrid
                ? 'bg-[#1A1A1F] border-[#F4F4F5] text-[#F4F4F5]'
                : 'bg-[#09090B] border-[#222227] text-[#71717A] hover:text-[#F4F4F5]'
            }`}
          >
            <span>
              GRID<span className="hidden 2xl:inline"> [G]</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={!isMuted}
            title="Toggle Hardware Audio [M]"
            className={`h-[26px] px-1.5 sm:px-2 border font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.06em] sm:tracking-[0.08em] uppercase cursor-pointer flex items-center gap-1 ${
              !isMuted
                ? 'bg-[#1A160B] border-[#F59E0B] text-[#F4F4F5]'
                : 'bg-[#09090B] border-[#222227] text-[#71717A] hover:text-[#F4F4F5]'
            }`}
          >
            <span className={`w-1.5 h-1.5 ${!isMuted ? 'bg-[#F59E0B]' : 'bg-[#3F3F46]'}`} />
            <span>
              SFX<span className="hidden 2xl:inline"> [M]</span>
            </span>
          </button>

          {/* Compact Hardware Export Popover */}
          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              aria-expanded={exportOpen}
              aria-haspopup="menu"
              className={`h-[26px] px-1.5 sm:px-2.5 border font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.06em] sm:tracking-[0.1em] uppercase cursor-pointer flex items-center gap-1 ${
                isExporting
                  ? 'bg-[#1D1210] border-[#FF3B1D] text-[#FF3B1D]'
                  : exportOpen
                    ? 'bg-[#1A1A1F] border-[#F4F4F5] text-[#F4F4F5]'
                    : 'bg-[#09090B] border-[#222227] text-[#D4D4D8] hover:border-[#F4F4F5] hover:text-[#F4F4F5]'
              }`}
            >
              {exportState.kind === 'webm' && (
                <span className="w-1.5 h-1.5 bg-[#FF3B1D]" />
              )}
              <span>{exportButtonLabel}</span>
            </button>

            {exportOpen && (
              <div
                role="menu"
                aria-label="Export options"
                className="absolute right-0 top-full mt-1 z-50 w-[216px] bg-[#111114] border border-[#222227] p-1.5 flex flex-col gap-1"
              >
                <div className="px-1.5 py-1 border-b border-[#222227] flex items-center justify-between font-mono-tabular text-[9.5px] text-[#71717A]">
                  <span>STAGE OUTPUT</span>
                  <span>1920×1080</span>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  disabled={isExporting}
                  onClick={() => {
                    onExportPng();
                  }}
                  className="w-full px-2 py-1.5 border border-[#222227] bg-[#09090B] hover:border-[#00E5FF] disabled:opacity-50 text-left font-mono-tabular cursor-pointer flex flex-col gap-0.5"
                >
                  <span className="text-[10.5px] font-semibold text-[#F4F4F5]">
                    PNG SNAPSHOT
                  </span>
                  <span className="text-[9px] text-[#71717A]">
                    FRAME + TELEMETRY WATERMARK
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={isExporting}
                  onClick={() => {
                    onExportWebm();
                  }}
                  className="w-full px-2 py-1.5 border border-[#222227] bg-[#09090B] hover:border-[#FF3B1D] disabled:opacity-50 text-left font-mono-tabular cursor-pointer flex flex-col gap-0.5"
                >
                  <span className="text-[10.5px] font-semibold text-[#F4F4F5]">
                    {exportState.kind === 'webm'
                      ? `RECORDING ${exportState.progress}%`
                      : '3S WEBM LOOP'}
                  </span>
                  <span className="text-[9px] text-[#71717A]">
                    OFFSCREEN CANVAS RECORDER
                  </span>
                </button>

                {exportState.statusMessage && (
                  <div
                    role="status"
                    className={`px-2 py-1 border font-mono-tabular text-[9px] break-words ${
                      exportState.isError
                        ? 'border-[#FF3B1D] bg-[#1D1210] text-[#FF3B1D]'
                        : 'border-[#222227] bg-[#09090B] text-[#00E5FF]'
                    }`}
                  >
                    {exportState.statusMessage}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="hidden sm:flex items-center border border-[#222227] bg-[#09090B] sm:ml-1">
          {RATES.map((rate) => {
            const active = rate === playbackRate;
            return (
              <button
                key={rate}
                type="button"
                onClick={() => onChangePlaybackRate(rate)}
                className={`h-[24px] px-1.5 font-mono-tabular text-[10px] cursor-pointer ${
                  active
                    ? 'bg-[#222227] text-[#F4F4F5] font-semibold'
                    : 'text-[#71717A] hover:text-[#F4F4F5]'
                }`}
              >
                {rate}×
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
