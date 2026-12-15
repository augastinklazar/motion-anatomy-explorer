import { describe, expect, it } from 'vitest';
import {
  isAudioMuted,
  isAudioSupported,
  loadMutedPreference,
  playKeyframePing,
  playScrubTick,
  playSwitchClick,
  setAudioMuted,
  unlockAudio,
} from '../audio';
import {
  cubicBezierSlope,
  evaluateSpring,
  solveCubicBezier,
} from '../easing';
import {
  formatExportWatermark,
  formatLoopFilename,
  formatSnapshotFilename,
  pickSupportedWebmMimeType,
} from '../exporter';
import { computeVelocityFromSampler, formatTimecode } from '../telemetry';
import { SCENES } from '../../scenes';

describe('easing math', () => {
  it('solves cubic-bezier endpoints and linear identity accurately', () => {
    const linear = { x1: 0, y1: 0, x2: 1, y2: 1 };
    expect(solveCubicBezier(0, linear)).toBe(0);
    expect(solveCubicBezier(1, linear)).toBe(1);
    expect(solveCubicBezier(0.25, linear)).toBeCloseTo(0.25, 5);
    expect(solveCubicBezier(0.75, linear)).toBeCloseTo(0.75, 5);
    expect(cubicBezierSlope(0.5, linear)).toBeCloseTo(1, 3);
  });

  it('preserves overshoot values outside [0, 1]', () => {
    const overshoot = { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 };
    const mid = solveCubicBezier(0.5, overshoot);
    expect(mid).toBeGreaterThan(1);
  });

  it('evaluates closed-form spring deterministically and converges to 1', () => {
    const spring = { stiffness: 220, damping: 14, mass: 1 };
    expect(evaluateSpring(0, spring)).toBe(0);
    const t1 = evaluateSpring(0.25, spring);
    const t1Again = evaluateSpring(0.25, spring);
    expect(t1).toBe(t1Again);
    expect(evaluateSpring(5, spring)).toBeCloseTo(1, 3);
  });
});

describe('telemetry calculations', () => {
  it('computes finite-difference velocity in px/s including boundaries', () => {
    const linearPos = (f: number) => ({ x: f * 10, y: f * 0 });
    const midVel = computeVelocityFromSampler(linearPos, 30, 120, 60);
    expect(midVel.vx).toBeCloseTo(600, 4);
    expect(midVel.vy).toBeCloseTo(0, 4);
    expect(midVel.speed).toBeCloseTo(600, 4);

    const startVel = computeVelocityFromSampler(linearPos, 0, 120, 60);
    expect(startVel.speed).toBeCloseTo(600, 4);

    const endVel = computeVelocityFromSampler(linearPos, 120, 120, 60);
    expect(endVel.speed).toBeCloseTo(600, 4);
  });

  it('formats MM:SS:FF timecodes cleanly', () => {
    expect(formatTimecode(0, 60)).toBe('00:00:00');
    expect(formatTimecode(94, 60)).toBe('00:01:34');
  });
});

describe('scene determinism', () => {
  it('evaluates every scene identically across forward, backward, and random jumps', () => {
    for (const sceneMod of SCENES) {
      const def = sceneMod.definition;
      const sampleFrames = [0, 1, 17, 34.5, 60, def.totalFrames - 1, def.totalFrames];

      const forward = sampleFrames.map((f) => def.evaluate(f));
      const backward = [...sampleFrames].reverse().map((f) => def.evaluate(f)).reverse();
      const jumped = [sampleFrames[3], sampleFrames[0], sampleFrames[6], sampleFrames[2]].map((f) =>
        def.evaluate(f),
      );

      expect(forward).toEqual(backward);
      expect(forward[3]).toEqual(jumped[0]);
      expect(forward[0]).toEqual(jumped[1]);
      expect(forward[6]).toEqual(jumped[2]);
      expect(forward[2]).toEqual(jumped[3]);

      for (const evalItem of forward) {
        expect(Number.isFinite(evalItem.primaryProgress)).toBe(true);
        expect(Number.isFinite(evalItem.primaryVelocity)).toBe(true);
        expect(evalItem.telemetry.length).toBeGreaterThan(0);
        for (const t of evalItem.telemetry) {
          expect(Number.isFinite(t.bounds.x)).toBe(true);
          expect(Number.isFinite(t.bounds.y)).toBe(true);
          expect(Number.isFinite(t.anchor.x)).toBe(true);
          expect(Number.isFinite(t.anchor.y)).toBe(true);
          expect(Number.isFinite(t.velocity.speed)).toBe(true);
        }
      }
    }
  });
});

describe('procedural audio synth degradation', () => {
  it('degrades safely in Node/Vitest without AudioContext', () => {
    expect(isAudioSupported()).toBe(false);
    expect(unlockAudio()).toBe(false);
    expect(loadMutedPreference()).toBe(false);

    setAudioMuted(true);
    expect(isAudioMuted()).toBe(true);
    setAudioMuted(false);
    expect(isAudioMuted()).toBe(false);

    expect(() => playScrubTick(12)).not.toThrow();
    expect(() => playKeyframePing()).not.toThrow();
    expect(() => playSwitchClick()).not.toThrow();
  });

  it('never constructs AudioContext prior to explicit user gesture unlockAudio()', () => {
    let ctorCalls = 0;
    const origWindow = globalThis.window;
    (globalThis as unknown as { window: unknown }).window = {
      AudioContext: function MockAudioContext() {
        ctorCalls += 1;
        return {
          state: 'running',
          resume: () => Promise.resolve(),
        };
      },
    };
    try {
      playKeyframePing();
      playScrubTick(5);
      playSwitchClick();
      expect(ctorCalls).toBe(0);
    } finally {
      (globalThis as unknown as { window: unknown }).window = origWindow;
    }
  });
});

describe('exporter formatting and capability checks', () => {
  it('formats deterministic snapshot, loop filenames, and telemetry watermark', () => {
    expect(formatSnapshotFilename('swiss-title', 34.4)).toBe(
      'motion-anatomy-swiss-title-f034.png',
    );
    expect(formatLoopFilename('orbital-arc')).toBe(
      'motion-anatomy-orbital-arc-loop.webm',
    );
    expect(
      formatExportWatermark('bento-stagger', 48, { x1: 0.22, y1: 1, x2: 0.36, y2: 1 }),
    ).toBe('MOTION ANATOMY // BENTO-STAGGER // F048 // CB(0.22,1.00,0.36,1.00)');
  });

  it('returns null safely when MediaRecorder is unavailable', () => {
    expect(pickSupportedWebmMimeType()).toBeNull();
  });
});
