import { useCallback, useEffect, useRef, useState } from 'react';
import { clamp } from './easing';

export type PlaybackRate = 0.25 | 0.5 | 1 | 2;

export interface UseTimelineOptions {
  totalFrames: number;
  fps: number;
  keyframes: number[];
  initialFrame: number;
  sceneKey: string;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useTimeline({
  totalFrames,
  fps,
  keyframes,
  initialFrame,
  sceneKey,
}: UseTimelineOptions) {
  const [reducedMotion] = useState<boolean>(() => prefersReducedMotion());
  const [frame, setFrameState] = useState<number>(() =>
    clamp(reducedMotion ? initialFrame : 0, 0, totalFrames),
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !reducedMotion);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(1);
  const [loop, setLoop] = useState<boolean>(true);

  const lastTimestampRef = useRef<number | null>(null);
  const frameRef = useRef<number>(frame);
  frameRef.current = frame;

  // Reset timeline cleanly when switching scenes while respecting reduced motion.
  useEffect(() => {
    const startFrame = clamp(reducedMotion ? initialFrame : 0, 0, totalFrames);
    frameRef.current = startFrame;
    setFrameState(startFrame);
    setIsPlaying(!reducedMotion);
    lastTimestampRef.current = null;
  }, [sceneKey, initialFrame, totalFrames, reducedMotion]);

  useEffect(() => {
    if (!isPlaying) {
      lastTimestampRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = (timestamp: number) => {
      if (lastTimestampRef.current === null) {
        lastTimestampRef.current = timestamp;
      }
      const dtSeconds = Math.min(0.1, (timestamp - lastTimestampRef.current) / 1000);
      lastTimestampRef.current = timestamp;

      let next = frameRef.current + dtSeconds * fps * playbackRate;
      if (next >= totalFrames) {
        if (loop) {
          next = totalFrames > 0 ? next % totalFrames : 0;
        } else {
          next = totalFrames;
          setIsPlaying(false);
        }
      }

      frameRef.current = next;
      setFrameState(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, fps, playbackRate, totalFrames, loop]);

  const setFrame = useCallback(
    (nextFrame: number) => {
      const clamped = clamp(nextFrame, 0, totalFrames);
      frameRef.current = clamped;
      setFrameState(clamped);
    },
    [totalFrames],
  );

  const togglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && frameRef.current >= totalFrames - 0.01) {
        frameRef.current = 0;
        setFrameState(0);
      }
      return !prev;
    });
  }, [totalFrames]);

  const stepFrame = useCallback(
    (delta: number) => {
      setIsPlaying(false);
      const rounded = Math.round(frameRef.current);
      const next = clamp(rounded + delta, 0, totalFrames);
      frameRef.current = next;
      setFrameState(next);
    },
    [totalFrames],
  );

  const jumpKeyframe = useCallback(
    (direction: -1 | 1) => {
      setIsPlaying(false);
      const current = frameRef.current;
      const sorted = [...keyframes].sort((a, b) => a - b);
      if (direction === 1) {
        const nextKf = sorted.find((kf) => kf > current + 0.15) ?? sorted[0] ?? 0;
        frameRef.current = nextKf;
        setFrameState(nextKf);
      } else {
        const prevCandidates = sorted.filter((kf) => kf < current - 0.15);
        const prevKf =
          prevCandidates.length > 0
            ? prevCandidates[prevCandidates.length - 1]
            : sorted[sorted.length - 1] ?? 0;
        frameRef.current = prevKf;
        setFrameState(prevKf);
      }
    },
    [keyframes],
  );

  return {
    frame,
    isPlaying,
    setIsPlaying,
    playbackRate,
    setPlaybackRate,
    loop,
    setLoop,
    reducedMotion,
    setFrame,
    togglePlay,
    stepFrame,
    jumpKeyframe,
  };
}
