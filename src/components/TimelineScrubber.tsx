import { useRef, useState } from 'react';
import { clamp } from '../engine/easing';
import type { SceneDefinition } from '../engine/types';

interface TimelineScrubberProps {
  scene: SceneDefinition;
  frame: number;
  isPlaying: boolean;
  loop: boolean;
  onTogglePlay: () => void;
  onStepFrame: (delta: number) => void;
  onJumpKeyframe: (dir: -1 | 1) => void;
  onToggleLoop: () => void;
  onScrubFrame: (frame: number) => void;
  onPauseForScrub: () => void;
}

export function TimelineScrubber({
  scene,
  frame,
  isPlaying,
  loop,
  onTogglePlay,
  onStepFrame,
  onJumpKeyframe,
  onToggleLoop,
  onScrubFrame,
  onPauseForScrub,
}: TimelineScrubberProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const computeFrameFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return frame;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return frame;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    return Math.round(ratio * scene.totalFrames * 10) / 10;
  };

  const progressPct = scene.totalFrames > 0 ? clamp((frame / scene.totalFrames) * 100, 0, 100) : 0;

  const tickStep = 5;
  const ticks: number[] = [];
  for (let f = 0; f <= scene.totalFrames; f += tickStep) {
    ticks.push(f);
  }

  return (
    <footer className="lg:col-span-2 lg:row-start-3 h-auto lg:h-[96px] w-full bg-[#111114] border-t border-[#222227] flex flex-col select-none">
      {/* Transport Bar */}
      <div className="h-[36px] px-2 lg:px-3 border-b border-[#222227] flex items-center justify-between gap-2">
        <div className="flex items-center justify-between sm:justify-start w-full sm:w-auto gap-1">
          <button
            type="button"
            onClick={() => onJumpKeyframe(-1)}
            title="Previous Keyframe [,]"
            className="h-[24px] px-1.5 sm:px-2 border border-[#222227] bg-[#09090B] hover:border-[#F59E0B] font-mono-tabular text-[10px] sm:text-[11px] text-[#D4D4D8] cursor-pointer"
          >
            |◀<span className="hidden sm:inline"> KF</span>
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            title="Step -1 Frame [←]"
            className="h-[24px] px-1.5 sm:px-2 border border-[#222227] bg-[#09090B] hover:border-[#F4F4F5] font-mono-tabular text-[10px] sm:text-[11px] text-[#D4D4D8] cursor-pointer"
          >
            -1F
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title="Play / Pause [Space]"
            className={`h-[24px] px-2.5 sm:px-3.5 border font-mono-tabular text-[10px] sm:text-[11px] font-semibold tracking-[0.1em] cursor-pointer ${
              isPlaying
                ? 'bg-[#FF3B1D] border-[#FF3B1D] text-[#09090B]'
                : 'bg-[#09090B] border-[#FF3B1D] text-[#F4F4F5]'
            }`}
          >
            {isPlaying ? 'PAUSE' : 'PLAY'}
          </button>
          <button
            type="button"
            onClick={() => onStepFrame(1)}
            title="Step +1 Frame [→]"
            className="h-[24px] px-1.5 sm:px-2 border border-[#222227] bg-[#09090B] hover:border-[#F4F4F5] font-mono-tabular text-[10px] sm:text-[11px] text-[#D4D4D8] cursor-pointer"
          >
            +1F
          </button>
          <button
            type="button"
            onClick={() => onJumpKeyframe(1)}
            title="Next Keyframe [.]"
            className="h-[24px] px-1.5 sm:px-2 border border-[#222227] bg-[#09090B] hover:border-[#F59E0B] font-mono-tabular text-[10px] sm:text-[11px] text-[#D4D4D8] cursor-pointer"
          >
            <span className="hidden sm:inline">KF </span>▶|
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            aria-pressed={loop}
            className={`sm:ml-1 h-[24px] px-1.5 sm:px-2 border font-mono-tabular text-[10px] tracking-[0.08em] cursor-pointer ${
              loop
                ? 'bg-[#1A1A1F] border-[#00E5FF] text-[#00E5FF]'
                : 'bg-[#09090B] border-[#222227] text-[#71717A]'
            }`}
          >
            LOOP
          </button>
        </div>

        {/* Scene Meta */}
        <div className="hidden md:flex items-center gap-2 font-mono-tabular text-[11px] truncate">
          <span className="text-[#F4F4F5] font-semibold">{scene.title}</span>
          <span className="text-[#52525B]">//</span>
          <span className="text-[#71717A] truncate">{scene.subtitle}</span>
        </div>

        {/* Shortcut Hint Strip */}
        <div className="hidden lg:flex items-center gap-3 font-mono-tabular text-[10px] text-[#71717A] shrink-0">
          <span>SPACE PLAY</span>
          <span>←/→ ±1F</span>
          <span>SHIFT±10F</span>
          <span>,/. KF</span>
        </div>
      </div>

      {/* Interactive Frame Ruler & Keyframe Track */}
      <div className="flex-1 px-2 lg:px-4 py-1.5 lg:py-0 flex items-center bg-[#09090B]">
        <div
          ref={trackRef}
          role="slider"
          aria-label="Timeline frame scrubber"
          aria-valuemin={0}
          aria-valuemax={scene.totalFrames}
          aria-valuenow={Math.round(frame)}
          tabIndex={0}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsScrubbing(true);
            onPauseForScrub();
            onScrubFrame(computeFrameFromClientX(e.clientX));
          }}
          onPointerMove={(e) => {
            if (!isScrubbing) return;
            onScrubFrame(computeFrameFromClientX(e.clientX));
          }}
          onPointerUp={() => setIsScrubbing(false)}
          onPointerCancel={() => setIsScrubbing(false)}
          className="relative w-full h-[46px] border border-[#222227] bg-[#111114] cursor-ew-resize touch-none overflow-hidden"
        >
          {/* Ruler ticks */}
          {ticks.map((f) => {
            const pct = (f / scene.totalFrames) * 100;
            const isMajor = f % 30 === 0;
            const isMid = f % 15 === 0;
            const labelAlign =
              f === 0
                ? 'translate-x-0.5'
                : f === scene.totalFrames
                  ? '-translate-x-full -ml-0.5'
                  : '-translate-x-1/2';
            return (
              <div
                key={f}
                style={{ left: `${pct}%` }}
                className="absolute top-0 pointer-events-none"
              >
                <div
                  className={`w-px ${
                    isMajor ? 'h-3.5 bg-[#52525B]' : isMid ? 'h-2 bg-[#3F3F46]' : 'h-1.5 bg-[#27272E]'
                  }`}
                />
                {isMajor && (
                  <span className={`block ${labelAlign} mt-0.5 font-mono-tabular text-[9px] text-[#71717A]`}>
                    {f}
                  </span>
                )}
              </div>
            );
          })}

          {/* Keyframe diamonds */}
          {scene.keyframes.map((kf) => {
            const pct = clamp((kf / scene.totalFrames) * 100, 0, 100);
            const active = Math.abs(frame - kf) < 0.8;
            return (
              <button
                key={kf}
                type="button"
                title={`Jump to keyframe ${kf}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onPauseForScrub();
                  onScrubFrame(kf);
                }}
                style={{ left: `${pct}%` }}
                className="absolute bottom-2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 cursor-pointer border border-[#09090B]"
              >
                <span
                  className={`block w-full h-full ${
                    active ? 'bg-[#FF3B1D]' : 'bg-[#F59E0B] hover:bg-[#FBBF24]'
                  }`}
                />
              </button>
            );
          })}

          {/* Electric Vermilion Playhead */}
          <div
            style={{ left: `${progressPct}%` }}
            className="absolute top-0 bottom-0 w-0.5 bg-[#FF3B1D] pointer-events-none"
          >
            <div
              className={`absolute -top-px px-1 py-px bg-[#FF3B1D] text-[#09090B] font-mono-tabular text-[9px] font-bold ${
                progressPct < 3
                  ? 'translate-x-0'
                  : progressPct > 97
                    ? '-translate-x-full'
                    : '-translate-x-1/2'
              }`}
            >
              {Math.round(frame)}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
