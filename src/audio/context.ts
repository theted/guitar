import { MASTER_VOLUME_RAMP_SEC } from "../constants";

export type ActiveVoice = {
  stop: (time?: number) => void;
  /** When the voice starts sounding (AudioContext time) */
  startTime: number;
};

export const activeVoices = new Set<ActiveVoice>();

/**
 * Tracks the most recent active voice per semitone for voice stealing.
 * When the same pitch is retriggered, the previous voice is stopped before
 * the new one starts — preventing volume doubling and wasted AudioNodes.
 */
export const voicesByNote = new Map<number, ActiveVoice>();

/** Hard polyphony ceiling. Oldest voice is evicted when this is exceeded. */
export const MAX_POLYPHONY = 16;

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let reverbReturn: GainNode | null = null;
let primed = false;
/** 0–1, applied to the master bus. Kept outside the node so it survives a context restart. */
let masterVolume = 1;
/** The Room setting's level, applied to the reverb return bus. 1 is as the sounds were designed. */
let reverbLevel = 1;

/**
 * Get or create the AudioContext. Safe to call synchronously from a user-gesture
 * handler — the context is created here, within the gesture call stack.
 */
export const getAudioContext = (): AudioContext => {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext!)();
  }
  return audioCtx;
};

/**
 * The bus every voice connects to. Routing through one gain node means volume
 * changes apply to notes that are already sounding, and cost nothing per note.
 */
export const getMasterBus = (): GainNode => {
  const ctx = getAudioContext();
  if (!masterGain) {
    masterGain = ctx.createGain();
    masterGain.gain.value = masterVolume;
    masterGain.connect(ctx.destination);
  }
  return masterGain;
};

/** Move a bus level to `value` from wherever it is now, ramped so it never clicks */
const rampTo = (ctx: AudioContext, param: AudioParam, value: number): void => {
  const now = ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + MASTER_VOLUME_RAMP_SEC);
};

/** Set the master volume (0–1). Ramped, so it never clicks. */
export const setMasterVolume = (volume: number): void => {
  masterVolume = Math.min(1, Math.max(0, volume));
  if (!audioCtx || !masterGain) return;
  rampTo(audioCtx, masterGain.gain, masterVolume);
};

export const getMasterVolume = (): number => masterVolume;

/**
 * The reverb return bus: every shared reverb (effects.ts) feeds it, and it
 * feeds the master bus, so volume and mute apply to tails too. Its level is
 * the Room setting, which therefore reaches tails already ringing.
 */
export const getReverbBus = (): GainNode => {
  const ctx = getAudioContext();
  if (!reverbReturn) {
    reverbReturn = ctx.createGain();
    reverbReturn.gain.value = reverbLevel;
    reverbReturn.connect(getMasterBus());
  }
  return reverbReturn;
};

/** Set how much reverb is heard (0 = none, 1 = as designed). Ramped, and free per note. */
export const setReverbLevel = (level: number): void => {
  reverbLevel = Number.isFinite(level) ? Math.max(0, level) : 1;
  if (!audioCtx || !reverbReturn) return;
  rampTo(audioCtx, reverbReturn.gain, reverbLevel);
};

export const getReverbLevel = (): number => reverbLevel;

/**
 * Play a zero-gain oscillator for 10ms to flush the OS audio pipeline.
 * Without this, the very first real note takes 50–100ms to reach the speakers
 * (hardware cold-start), causing perceived jank on first playback.
 */
const primeAudioPipeline = (ctx: AudioContext): void => {
  if (primed) return;
  primed = true;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.01);
  } catch { /* ignore — only a best-effort warmup */ }
};

/**
 * Ensure the AudioContext is running and the audio pipeline is warm.
 * MUST be called from (or right before) an async user-gesture handler so the
 * synchronous `getAudioContext()` inside runs within the gesture call stack.
 */
export const ensureAudioInitialized = async (): Promise<void> => {
  const ctx = getAudioContext(); // synchronous — must happen within user gesture
  if (ctx.state !== 'running') {
    try {
      await ctx.resume();
    } catch (error) {
      console.warn('AudioContext resume failed:', error);
      throw error;
    }
  }
  primeAudioPipeline(ctx);
};

export const getCurrentTime = (): number => getAudioContext().currentTime;

/** More than this is a misreport, not a speaker */
const MAX_OUTPUT_LATENCY_SEC = 1;

/**
 * The context time of the sound reaching the listener now. Audio takes a
 * moment from the context to the ear: a few ms on built-in speakers, 100–300
 * on Bluetooth headphones. Anything shown in time with the music goes by this
 * clock; scheduling goes by `getCurrentTime`. Browsers that don't report the
 * latency get the context's own clock.
 */
export const getHeardTime = (): number => {
  const ctx = getAudioContext();
  const latency = ctx.outputLatency;
  return latency > 0 ? ctx.currentTime - Math.min(MAX_OUTPUT_LATENCY_SEC, latency) : ctx.currentTime;
};

/**
 * Cancel voices that are scheduled but haven't started by `time`. Notes
 * already sounding ring on — used when a running phrase is rescheduled.
 */
export const stopVoicesStartingAfter = (time: number): void => {
  activeVoices.forEach((voice) => {
    if (voice.startTime > time) {
      try { voice.stop(); } catch { /* noop */ }
    }
  });
};

export const stopAllAudio = (): void => {
  // Nothing to stop: don't open the audio device just to read its clock
  if (activeVoices.size === 0) return;
  const now = getCurrentTime();
  activeVoices.forEach((voice) => {
    try { voice.stop(now); } catch { /* noop */ }
  });
};
