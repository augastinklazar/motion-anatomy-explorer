import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BezierGraphEditor } from './components/BezierGraphEditor';
import { StageViewport } from './components/StageViewport';
import { TelemetryInspector } from './components/TelemetryInspector';
import { TimelineScrubber } from './components/TimelineScrubber';
import { TopBar, type ExportUiState } from './components/TopBar';
import {
  loadMutedPreference,
  playKeyframePing,
  playScrubTick,
  playSwitchClick,
  setAudioMuted,
  unlockAudio,
} from './engine/audio';
import { exportPngSnapshot, exportWebmLoop } from './engine/exporter';
import type { CubicBezierParams } from './engine/types';
import { useTimeline } from './engine/useTimeline';
import { SCENES } from './scenes';

export function App() {
  const [sceneIndex, setSceneIndex] = useState<number>(0);
  const [bezierOverrides, setBezierOverrides] = useState<Record<string, CubicBezierParams>>({});
  const [showXRay, setShowXRay] = useState<boolean>(true);
  const [showOnionSkin, setShowOnionSkin] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(false);
  const [hoveredLayerId, setHoveredLayerId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(() => loadMutedPreference());
  const [exportState, setExportState] = useState<ExportUiState>({
    kind: 'idle',
    progress: 0,
    statusMessage: null,
  });

  const svgRef = useRef<SVGSVGElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  const activeScene = SCENES[sceneIndex] ?? SCENES[0];
  const { definition, showcaseFrame } = activeScene;

  const activeBezier = bezierOverrides[definition.id] ?? definition.defaultBezier;

  const timeline = useTimeline({
    totalFrames: definition.totalFrames,
    fps: definition.fps,
    keyframes: definition.keyframes,
    initialFrame: showcaseFrame,
    sceneKey: definition.id,
  });

  const frameRef = useRef<number>(timeline.frame);
  frameRef.current = timeline.frame;

  const prevPlayFrameRef = useRef<number>(timeline.frame);
  const prevPlaySceneRef = useRef<string>(definition.id);

  // Unlock Web Audio lazily on first user gesture
  useEffect(() => {
    const handleUnlock = () => {
      unlockAudio();
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    window.addEventListener('keydown', handleUnlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  useEffect(() => {
    setAudioMuted(isMuted);
  }, [isMuted]);

  // Subtle keyframe ping when crossing keyframes during active playback
  useEffect(() => {
    if (prevPlaySceneRef.current !== definition.id) {
      prevPlaySceneRef.current = definition.id;
      prevPlayFrameRef.current = timeline.frame;
      return;
    }

    const prev = prevPlayFrameRef.current;
    const curr = timeline.frame;
    prevPlayFrameRef.current = curr;

    if (!timeline.isPlaying || exportState.kind !== 'idle') return;
    if (curr <= prev) return;

    const hitKeyframe = definition.keyframes.some((kf) => prev < kf && curr >= kf);
    if (hitKeyframe) {
      playKeyframePing();
    }
  }, [timeline.frame, timeline.isPlaying, definition.id, definition.keyframes, exportState.kind]);

  const evaluation = useMemo(
    () => definition.evaluate(timeline.frame, activeBezier),
    [definition, timeline.frame, activeBezier],
  );

  const peakSpeed = useMemo(() => {
    let max = 0;
    for (const t of evaluation.telemetry) {
      if (t.velocity.speed > max) max = t.velocity.speed;
    }
    return max;
  }, [evaluation.telemetry]);

  const handleChangeBezier = useCallback(
    (next: CubicBezierParams) => {
      setBezierOverrides((prev) => ({ ...prev, [definition.id]: next }));
    },
    [definition.id],
  );

  const handleResetBezier = useCallback(() => {
    unlockAudio();
    playSwitchClick();
    setBezierOverrides((prev) => {
      const copy = { ...prev };
      delete copy[definition.id];
      return copy;
    });
  }, [definition.id]);

  const handleToggleMute = useCallback(() => {
    unlockAudio();
    setIsMuted((prev) => {
      const next = !prev;
      setAudioMuted(next);
      if (!next) {
        playSwitchClick();
      }
      return next;
    });
  }, []);

  const handleSelectScene = useCallback((idx: number) => {
    unlockAudio();
    playSwitchClick();
    setSceneIndex(idx);
    setHoveredLayerId(null);
  }, []);

  const handleScrubFrame = useCallback(
    (nextFrame: number) => {
      unlockAudio();
      const prevInt = Math.round(frameRef.current);
      const nextInt = Math.round(nextFrame);
      timeline.setFrame(nextFrame);
      if (nextInt !== prevInt) {
        if (definition.keyframes.includes(nextInt)) {
          playKeyframePing();
        } else {
          playScrubTick(nextInt);
        }
      }
    },
    [timeline, definition.keyframes],
  );

  const handleStepFrame = useCallback(
    (delta: number) => {
      unlockAudio();
      const target = Math.max(0, Math.min(definition.totalFrames, Math.round(frameRef.current) + delta));
      timeline.stepFrame(delta);
      if (definition.keyframes.includes(target)) {
        playKeyframePing();
      } else {
        playScrubTick(target);
      }
    },
    [timeline, definition.totalFrames, definition.keyframes],
  );

  const handleJumpKeyframe = useCallback(
    (dir: -1 | 1) => {
      unlockAudio();
      playKeyframePing();
      timeline.jumpKeyframe(dir);
    },
    [timeline],
  );

  const scheduleStatusClear = useCallback(() => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setExportState((prev) =>
        prev.kind === 'idle' ? { ...prev, statusMessage: null, isError: false } : prev,
      );
    }, 4000);
  }, []);

  const handleExportPng = useCallback(async () => {
    if (exportState.kind !== 'idle' || !svgRef.current) return;
    unlockAudio();
    playSwitchClick();
    setExportState({ kind: 'png', progress: 0, statusMessage: null });

    const result = await exportPngSnapshot({
      svgElement: svgRef.current,
      sceneId: definition.id,
      frame: frameRef.current,
      bezier: activeBezier,
    });

    if (result.ok) {
      playKeyframePing();
      setExportState({
        kind: 'idle',
        progress: 100,
        statusMessage: `SAVED ${result.filename}`,
        isError: false,
      });
    } else {
      setExportState({
        kind: 'idle',
        progress: 0,
        statusMessage: result.error ?? 'PNG EXPORT FAILED',
        isError: true,
      });
    }
    scheduleStatusClear();
  }, [exportState.kind, definition.id, activeBezier, scheduleStatusClear]);

  const handleExportWebm = useCallback(async () => {
    if (exportState.kind !== 'idle' || !svgRef.current) return;
    unlockAudio();
    playSwitchClick();

    const wasPlaying = timeline.isPlaying;
    const savedFrame = frameRef.current;
    timeline.setIsPlaying(false);
    setExportState({ kind: 'webm', progress: 0, statusMessage: null });

    const seekToFrame = (target: number) =>
      new Promise<void>((resolve) => {
        timeline.setFrame(target);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });

    try {
      const result = await exportWebmLoop({
        svgElement: svgRef.current,
        sceneId: definition.id,
        totalFrames: definition.totalFrames,
        sceneFps: definition.fps,
        bezier: activeBezier,
        seekToFrame,
        getCurrentFrame: () => frameRef.current,
        onProgress: (progress) => {
          setExportState({ kind: 'webm', progress, statusMessage: null });
        },
      });

      if (result.ok) {
        playKeyframePing();
        setExportState({
          kind: 'idle',
          progress: 100,
          statusMessage: `SAVED ${result.filename}`,
          isError: false,
        });
      } else {
        setExportState({
          kind: 'idle',
          progress: 0,
          statusMessage: result.error ?? 'WEBM UNSUPPORTED',
          isError: true,
        });
      }
    } finally {
      timeline.setFrame(savedFrame);
      if (wasPlaying) {
        timeline.setIsPlaying(true);
      }
      scheduleStatusClear();
    }
  }, [exportState.kind, timeline, definition.id, definition.totalFrames, definition.fps, activeBezier, scheduleStatusClear]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        unlockAudio();
        playSwitchClick();
        timeline.togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? -10 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepFrame(e.shiftKey ? 10 : 1);
      } else if (e.key === ',') {
        e.preventDefault();
        handleJumpKeyframe(-1);
      } else if (e.key === '.') {
        e.preventDefault();
        handleJumpKeyframe(1);
      } else if (e.key === 'x' || e.key === 'X') {
        unlockAudio();
        playSwitchClick();
        setShowXRay((v) => !v);
      } else if (e.key === 'o' || e.key === 'O') {
        unlockAudio();
        playSwitchClick();
        setShowOnionSkin((v) => !v);
      } else if (e.key === 'g' || e.key === 'G') {
        unlockAudio();
        playSwitchClick();
        setShowGrid((v) => !v);
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetBezier();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < SCENES.length) {
          handleSelectScene(idx);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    timeline,
    handleStepFrame,
    handleJumpKeyframe,
    handleToggleMute,
    handleResetBezier,
    handleSelectScene,
  ]);

  return (
    <div className="min-h-dvh w-full flex flex-col lg:h-dvh lg:w-screen lg:overflow-hidden lg:grid lg:grid-cols-[1fr_292px] lg:grid-rows-[40px_1fr_96px] bg-[#09090B] text-[#F4F4F5]">
      <TopBar
        scenes={SCENES}
        activeSceneIndex={sceneIndex}
        onSelectScene={handleSelectScene}
        frame={timeline.frame}
        totalFrames={definition.totalFrames}
        fps={definition.fps}
        peakSpeed={peakSpeed}
        showXRay={showXRay}
        onToggleXRay={() => {
          unlockAudio();
          playSwitchClick();
          setShowXRay((v) => !v);
        }}
        showOnionSkin={showOnionSkin}
        onToggleOnionSkin={() => {
          unlockAudio();
          playSwitchClick();
          setShowOnionSkin((v) => !v);
        }}
        showGrid={showGrid}
        onToggleGrid={() => {
          unlockAudio();
          playSwitchClick();
          setShowGrid((v) => !v);
        }}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        playbackRate={timeline.playbackRate}
        onChangePlaybackRate={(rate) => {
          unlockAudio();
          playSwitchClick();
          timeline.setPlaybackRate(rate);
        }}
        exportState={exportState}
        onExportPng={handleExportPng}
        onExportWebm={handleExportWebm}
      />

      <StageViewport
        scene={activeScene}
        frame={timeline.frame}
        bezier={activeBezier}
        evaluation={evaluation}
        showXRay={showXRay}
        showOnionSkin={showOnionSkin}
        showGrid={showGrid}
        hoveredLayerId={hoveredLayerId}
        svgRef={svgRef}
      />

      <TimelineScrubber
        scene={definition}
        frame={timeline.frame}
        isPlaying={timeline.isPlaying}
        loop={timeline.loop}
        onTogglePlay={() => {
          unlockAudio();
          playSwitchClick();
          timeline.togglePlay();
        }}
        onStepFrame={handleStepFrame}
        onJumpKeyframe={handleJumpKeyframe}
        onToggleLoop={() => {
          unlockAudio();
          playSwitchClick();
          timeline.setLoop((v) => !v);
        }}
        onScrubFrame={handleScrubFrame}
        onPauseForScrub={() => timeline.setIsPlaying(false)}
      />

      <aside className="w-full lg:w-[292px] lg:col-start-2 lg:row-start-2 lg:min-h-0 lg:h-full bg-[#111114] border-t lg:border-t-0 lg:border-l border-[#222227] flex flex-col lg:overflow-hidden">
        <BezierGraphEditor
          scene={definition}
          bezier={activeBezier}
          onChangeBezier={handleChangeBezier}
          onResetBezier={handleResetBezier}
          frame={timeline.frame}
          evaluation={evaluation}
        />
        <TelemetryInspector
          telemetry={evaluation.telemetry}
          hoveredLayerId={hoveredLayerId}
          onHoverLayer={setHoveredLayerId}
        />
      </aside>
    </div>
  );
}

export default App;
