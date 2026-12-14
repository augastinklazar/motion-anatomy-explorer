import { useCallback, useEffect, useMemo, useState } from 'react';
import { BezierGraphEditor } from './components/BezierGraphEditor';
import { StageViewport } from './components/StageViewport';
import { TelemetryInspector } from './components/TelemetryInspector';
import { TimelineScrubber } from './components/TimelineScrubber';
import { TopBar } from './components/TopBar';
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
    setBezierOverrides((prev) => {
      const copy = { ...prev };
      delete copy[definition.id];
      return copy;
    });
  }, [definition.id]);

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
        timeline.togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        timeline.stepFrame(e.shiftKey ? -10 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        timeline.stepFrame(e.shiftKey ? 10 : 1);
      } else if (e.key === ',') {
        e.preventDefault();
        timeline.jumpKeyframe(-1);
      } else if (e.key === '.') {
        e.preventDefault();
        timeline.jumpKeyframe(1);
      } else if (e.key === 'x' || e.key === 'X') {
        setShowXRay((v) => !v);
      } else if (e.key === 'o' || e.key === 'O') {
        setShowOnionSkin((v) => !v);
      } else if (e.key === 'g' || e.key === 'G') {
        setShowGrid((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetBezier();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < SCENES.length) {
          setSceneIndex(idx);
          setHoveredLayerId(null);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [timeline, handleResetBezier]);

  return (
    <div className="h-screen w-screen overflow-hidden grid grid-rows-[40px_1fr_116px] bg-[#09090B] text-[#F4F4F5]">
      <TopBar
        scenes={SCENES}
        activeSceneIndex={sceneIndex}
        onSelectScene={(idx) => {
          setSceneIndex(idx);
          setHoveredLayerId(null);
        }}
        frame={timeline.frame}
        totalFrames={definition.totalFrames}
        fps={definition.fps}
        peakSpeed={peakSpeed}
        showXRay={showXRay}
        onToggleXRay={() => setShowXRay((v) => !v)}
        showOnionSkin={showOnionSkin}
        onToggleOnionSkin={() => setShowOnionSkin((v) => !v)}
        showGrid={showGrid}
        onToggleGrid={() => setShowGrid((v) => !v)}
        playbackRate={timeline.playbackRate}
        onChangePlaybackRate={timeline.setPlaybackRate}
      />

      {/* Main Workspace: Stage + 332px Right Inspector Rail */}
      <div className="min-h-0 flex w-full overflow-hidden">
        <StageViewport
          scene={activeScene}
          frame={timeline.frame}
          bezier={activeBezier}
          evaluation={evaluation}
          showXRay={showXRay}
          showOnionSkin={showOnionSkin}
          showGrid={showGrid}
          hoveredLayerId={hoveredLayerId}
        />

        <aside className="w-[332px] shrink-0 h-full bg-[#111114] border-l border-[#222227] flex flex-col overflow-hidden">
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

      <TimelineScrubber
        scene={definition}
        frame={timeline.frame}
        isPlaying={timeline.isPlaying}
        loop={timeline.loop}
        onTogglePlay={timeline.togglePlay}
        onStepFrame={timeline.stepFrame}
        onJumpKeyframe={timeline.jumpKeyframe}
        onToggleLoop={() => timeline.setLoop((v) => !v)}
        onScrubFrame={timeline.setFrame}
        onPauseForScrub={() => timeline.setIsPlaying(false)}
      />
    </div>
  );
}

export default App;
