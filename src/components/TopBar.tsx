import type { PlaybackRate } from '../engine/useTimeline';
import type { SceneModule } from '../engine/types';
import { formatTimecode } from '../engine/telemetry';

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
  playbackRate: PlaybackRate;
  onChangePlaybackRate: (rate: PlaybackRate) => void;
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
  playbackRate,
  onChangePlaybackRate,
}: TopBarProps) {
  const wholeFrame = Math.round(frame);
  const framePad = String(wholeFrame).padStart(3, '0');
  const totalPad = String(totalFrames).padStart(3, '0');

  return (
    <header className="lg:col-span-2 lg:row-start-1 min-h-[40px] lg:h-[40px] w-full bg-[#111114] border-b border-[#222227] px-2 lg:px-3 py-1.5 lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 select-none">
      {/* Left: Brand mark + Scene Switcher */}
      <div className="flex items-center justify-between w-full lg:w-auto gap-2 lg:gap-3 min-w-0">
        <div className="flex items-center gap-2 pr-2 lg:pr-3 lg:border-r border-[#222227] shrink-0">
          <span className="inline-block w-2 h-2 bg-[#FF3B1D]" />
          <span className="font-mono-tabular text-[11px] font-bold tracking-[0.16em] lg:tracking-[0.18em] text-[#F4F4F5] uppercase">
            MOTION ANATOMY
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
                className={`h-[26px] px-2 lg:px-2.5 border font-mono-tabular text-[11px] tracking-[0.1em] uppercase cursor-pointer flex items-center gap-1.5 ${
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
      <div className="flex items-center justify-between lg:justify-start w-full lg:w-auto gap-2 lg:gap-4 font-mono-tabular text-[10px] lg:text-[11px] tracking-[0.06em] lg:tracking-[0.08em] shrink-0">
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
        <div className="h-3 w-px bg-[#222227] hidden md:block" />
        <div className="hidden md:flex items-center gap-1.5">
          <span className="text-[#71717A]">RATE</span>
          <span className="text-[#F4F4F5]">{fps} FPS</span>
        </div>
        <div className="h-3 w-px bg-[#222227]" />
        <div className="flex items-center gap-1.5 lg:min-w-[116px]">
          <span className="text-[#71717A]">PEAK</span>
          <span className="text-[#00E5FF] font-semibold">
            {Math.round(peakSpeed).toString().padStart(4, '0')} PX/S
          </span>
        </div>
      </div>

      {/* Right: Hardware Mode Switches + Speed */}
      <div className="flex items-center justify-between lg:justify-end w-full lg:w-auto gap-1 sm:gap-1.5 shrink-0">
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onToggleXRay}
            aria-pressed={showXRay}
            className={`h-[26px] px-2 lg:px-2.5 border font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.08em] sm:tracking-[0.1em] uppercase cursor-pointer flex items-center gap-1.5 ${
              showXRay
                ? 'bg-[#1D1210] border-[#FF3B1D] text-[#F4F4F5]'
                : 'bg-[#09090B] border-[#222227] text-[#71717A] hover:text-[#F4F4F5]'
            }`}
          >
            <span className={`w-1.5 h-1.5 ${showXRay ? 'bg-[#FF3B1D]' : 'bg-[#3F3F46]'}`} />
            <span>
              X-RAY<span className="hidden sm:inline"> [X]</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleOnionSkin}
            aria-pressed={showOnionSkin}
            className={`h-[26px] px-2 lg:px-2.5 border font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.08em] sm:tracking-[0.1em] uppercase cursor-pointer flex items-center gap-1.5 ${
              showOnionSkin
                ? 'bg-[#0D1A1E] border-[#00E5FF] text-[#F4F4F5]'
                : 'bg-[#09090B] border-[#222227] text-[#71717A] hover:text-[#F4F4F5]'
            }`}
          >
            <span className={`w-1.5 h-1.5 ${showOnionSkin ? 'bg-[#00E5FF]' : 'bg-[#3F3F46]'}`} />
            <span>
              ONION<span className="hidden sm:inline"> [O]</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleGrid}
            aria-pressed={showGrid}
            className={`h-[26px] px-2 border font-mono-tabular text-[10px] sm:text-[11px] tracking-[0.08em] sm:tracking-[0.1em] uppercase cursor-pointer flex items-center gap-1.5 ${
              showGrid
                ? 'bg-[#1A1A1F] border-[#F4F4F5] text-[#F4F4F5]'
                : 'bg-[#09090B] border-[#222227] text-[#71717A] hover:text-[#F4F4F5]'
            }`}
          >
            <span>
              GRID<span className="hidden sm:inline"> [G]</span>
            </span>
          </button>
        </div>

        <div className="flex items-center border border-[#222227] bg-[#09090B] sm:ml-1">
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
