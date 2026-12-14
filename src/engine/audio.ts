const SFX_STORAGE_KEY = 'motion-anatomy:sfx-muted';

type AudioContextConstructor = typeof AudioContext;

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let mutedState: boolean = loadMutedPreference();
let lastScrubFrame: number | null = null;
let lastScrubTimeMs = 0;
let lastPingTimeMs = 0;
let lastClickTimeMs = 0;

function getAudioContextCtor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function loadMutedPreference(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(SFX_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMutedPreference(muted: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SFX_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota or sandbox access errors
  }
}

export function isAudioSupported(): boolean {
  return getAudioContextCtor() !== null;
}

export function isAudioMuted(): boolean {
  return mutedState;
}

export function setAudioMuted(muted: boolean): void {
  mutedState = muted;
  saveMutedPreference(muted);
}

export function unlockAudio(): boolean {
  const Ctor = getAudioContextCtor();
  if (!Ctor) return false;

  try {
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

function getActiveContext(): AudioContext | null {
  if (mutedState) return null;
  if (!audioCtx) {
    if (!unlockAudio()) return null;
  }
  if (!audioCtx || audioCtx.state === 'closed') return null;
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getClickNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.015));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    // Deterministic crisp exponential noise burst (no Math.random dependency needed)
    const decay = Math.exp((-i / length) * 6);
    const pseudo = Math.sin((i + 1) * 12.9898) * 43758.5453;
    data[i] = ((pseudo - Math.floor(pseudo)) * 2 - 1) * decay;
  }
  noiseBuffer = buffer;
  return buffer;
}

/**
 * Ultra-short filtered high-pass click (~12ms), throttled to max 1 per integer frame change.
 */
export function playScrubTick(integerFrame?: number): void {
  const tMs = nowMs();
  if (integerFrame !== undefined && integerFrame === lastScrubFrame) return;
  if (tMs - lastScrubTimeMs < 14) return;

  lastScrubFrame = integerFrame ?? lastScrubFrame;
  lastScrubTimeMs = tMs;

  const ctx = getActiveContext();
  if (!ctx) return;

  try {
    const t = ctx.currentTime;

    // High-pass filtered transient click
    const src = ctx.createBufferSource();
    src.buffer = getClickNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2600, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.04, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);

    src.connect(hp);
    hp.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.014);

    // Subtle sine tick
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1800, t);
    osc.frequency.exponentialRampToValueAtTime(900, t + 0.012);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.032, t);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.012);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.014);
  } catch {
    // Ignore transient Web Audio scheduling errors
  }
}

/**
 * Crisp damped harmonic ping (~45ms, ~880Hz -> 1174.66Hz) for keyframe crossings/jumps.
 */
export function playKeyframePing(): void {
  const tMs = nowMs();
  if (tMs - lastPingTimeMs < 40) return;
  lastPingTimeMs = tMs;

  const ctx = getActiveContext();
  if (!ctx) return;

  try {
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(1174.66, t + 0.028);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.05, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.052);

    // Subtle harmonic overtone
    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(1760, t);
    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.015, t);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.034);

    overtone.connect(overtoneGain);
    overtoneGain.connect(ctx.destination);
    overtone.start(t);
    overtone.stop(t + 0.038);
  } catch {
    // Ignore transient Web Audio scheduling errors
  }
}

/**
 * Subtle mechanical relay click (~18ms) for hardware toggles and scene switches.
 */
export function playSwitchClick(): void {
  const tMs = nowMs();
  if (tMs - lastClickTimeMs < 25) return;
  lastClickTimeMs = tMs;

  const ctx = getActiveContext();
  if (!ctx) return;

  try {
    const t = ctx.currentTime;

    // Bandpass-filtered click impulse
    const src = ctx.createBufferSource();
    src.buffer = getClickNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1200, t);
    bp.Q.setValueAtTime(2.5, t);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.05, t);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.009);

    src.connect(bp);
    bp.connect(clickGain);
    clickGain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.012);

    // Low relay thump
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.018);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.045, t);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.02);
  } catch {
    // Ignore transient Web Audio scheduling errors
  }
}
