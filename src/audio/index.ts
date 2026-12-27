import { getAudioContext } from "./context";
import { synthesizeSound, semitoneToFrequency } from "./synthesis";
import { getPluckBuffer } from "./pluck";
import { SOUND_PRESETS } from "./presets";
import type { SoundType } from "./presets";

export type { SoundType };
export {
  getAudioContext,
  ensureAudioInitialized,
  getCurrentTime,
  getHeardTime,
  stopAllAudio,
  stopVoicesStartingAfter,
  setMasterVolume,
  getMasterVolume,
  setReverbLevel,
} from "./context";
export { playClickAt } from "./click";
export { REVERB_LEVELS, type ReverbSetting } from "./effects";

/**
 * Voices are kept by pitch, and a new one ends the last on its pitch. The
 * backing's are kept by string instead, so it never cuts a note played on the
 * neck: it has "pitches" of its own that no string, or click, reaches.
 */
const BACKING_VOICE = -20_000;

/**
 * A plucked string dies away under the solo, but the other sounds hold: six of
 * them at once would drown it, and clip with it.
 */
const HELD_BACKING_LEVEL = 0.55;

type PlayOptions = {
  duration?: number;
  type?: SoundType;
  /** 0–1, against the sound as designed */
  level?: number;
  /** A note of the backing: the string it's on, which holds one note at a time and is let go after `duration` */
  backingString?: number;
};

/**
 * Render a plucked note ahead of playing it. The first time takes 10–20 ms:
 * nothing for one note, but a whole chord's worth would hold up its start.
 */
export const prepareSemitone = (semitoneFromE0: number, type: SoundType): void => {
  const pluck = SOUND_PRESETS[type]?.pluck;
  if (pluck) getPluckBuffer(getAudioContext(), type, semitoneToFrequency(semitoneFromE0), pluck);
};

export const playSemitoneAt = (
  semitoneFromE0: number,
  startAtTime: number,
  opts?: PlayOptions,
): void => {
  const ctx = getAudioContext();
  const duration = opts?.duration ?? 1.2;
  const soundType = opts?.type ?? "marimba";
  const frequency = semitoneToFrequency(semitoneFromE0);
  const config = SOUND_PRESETS[soundType];
  const damped = opts?.backingString !== undefined;
  const voiceKey = opts?.backingString !== undefined ? BACKING_VOICE - opts.backingString : semitoneFromE0;
  const level = (opts?.level ?? 1) * (damped && !config?.pluck ? HELD_BACKING_LEVEL : 1);
  const options = { level, damped };

  if (!config) {
    console.warn(`Unknown sound type: ${soundType}, falling back to sine`);
    synthesizeSound(ctx, voiceKey, frequency, startAtTime, duration, SOUND_PRESETS.sine, "sine", options);
    return;
  }

  synthesizeSound(ctx, voiceKey, frequency, startAtTime, duration, config, soundType, options);
};
