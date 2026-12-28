import {
  BACKING_FEELS, BEATS_PER_BAR, STEPS_PER_BAR, STEPS_PER_BEAT, STRUM_GAP_MS,
  type BackingFeel,
} from "@/constants";
import type { SoundType } from "@/audio";
import { mod12 } from "./pitch";

// The band behind a solo: a guitar and a bass playing a chart, a chord to a
// bar. Everything here is worked out for one pass of the chart, in eighths,
// and repeated by the scheduler.

/** One note of a backing step */
export type BackingNote = {
  abs: number;
  /** Seconds after the step: the pick crossing the strings */
  after: number;
  /** Seconds until the string is played again or let go */
  ring: number;
  /** 0–1, against a note played on the neck */
  level: number;
  /** The string it's on: a string holds one note at a time */
  string: number;
  /** Its own sound; the chosen one without */
  sound?: SoundType;
};

export type BackingStep = {
  index: number;
  startTimeSec: number;
  stepSec: number;
  notes: BackingNote[];
};

// The backing sits under what's played on the neck. Six strings at once add
// up, so each is well below one note's level
const GUITAR_LEVEL = 0.26;
const BASS_LEVEL = 0.5;
const BASS_SOUND: SoundType = "bass";
/** The bass's place after the guitar's six strings */
const BASS_STRING = 6;

/** E2, the guitar's lowest note, in semitones from E4 */
const LOW_E = -24;
/** Above this root the low E shape gives way to the A shape, a string shorter */
const A_SHAPE_FROM = -19;

/**
 * A chord as a guitarist would barre it, low string first: root, fifth, root
 * (or the seventh), third, fifth and, on the E shape, the root again.
 * `tones` are pitch classes (E = 0) from the root up.
 */
export const voiceChord = (tones: readonly number[]): number[] => {
  const root = LOW_E + mod12(tones[0]);
  const [third, fifth, seventh] = tones.slice(1).map((tone) => mod12(tone - tones[0]));
  const shape = [0, fifth, seventh ?? 12, 12 + third, 12 + fifth];
  if (root < A_SHAPE_FROM) shape.push(24);
  return shape.map((above) => root + above);
};

type BackingArgs = {
  /** Each bar's chord: its tones as pitch classes (E = 0), root first */
  bars: ReadonlyArray<readonly number[]>;
  feel: BackingFeel;
  bpm: number;
  swing: boolean;
};

/** One pass of the chart, a step for every eighth whether it plays anything or not */
export const buildBacking = ({ bars, feel, bpm, swing }: BackingArgs): { steps: BackingStep[]; duration: number } => {
  const beat = 60 / bpm;
  const pattern = BACKING_FEELS.find((option) => option.value === feel) ?? BACKING_FEELS[0];
  const duration = bars.length * BEATS_PER_BAR * beat;
  // Swing: the offbeat waits until two thirds of the way through the beat
  const offbeat = beat * (swing ? 2 / 3 : 1 / 2);

  const steps = bars.flatMap((tones, bar): BackingStep[] => {
    const guitar = voiceChord(tones);
    const bass = guitar[0] - 12;
    return Array.from({ length: STEPS_PER_BAR }, (_, step) => {
      const onBeat = step % STEPS_PER_BEAT === 0;
      const stroke = pattern.strokes[step];
      const low = pattern.bass[step];
      const notes: BackingNote[] = [];
      if (low) {
        // The fifth below the root, unless that's off the bottom of a bass
        const fifth = guitar[1] - 24 >= LOW_E - 12 ? guitar[1] - 24 : guitar[1] - 12;
        notes.push({
          abs: low === "fifth" ? fifth : bass, after: 0, ring: 0,
          level: BASS_LEVEL, string: BASS_STRING, sound: BASS_SOUND,
        });
      }
      stroke?.strings
        .filter((string) => string < guitar.length)
        .forEach((string, order) => notes.push({
          abs: guitar[string],
          after: (order * STRUM_GAP_MS) / 2000,
          ring: 0,
          level: GUITAR_LEVEL * stroke.level,
          string,
        }));
      return {
        index: bar * STEPS_PER_BAR + step,
        startTimeSec: (bar * BEATS_PER_BAR + Math.floor(step / STEPS_PER_BEAT)) * beat + (onBeat ? 0 : offbeat),
        stepSec: onBeat ? offbeat : beat - offbeat,
        notes,
      };
    });
  });

  ringOn(steps, bars, duration);
  return { steps, duration };
};

/**
 * Sets how long each note sounds: until its string is played again, or the
 * hand lifts for another chord. Worked out round the loop, so the last bar
 * rings into the first when they share a chord.
 */
const ringOn = (steps: BackingStep[], bars: ReadonlyArray<readonly number[]>, duration: number): void => {
  const barSec = duration / bars.length;
  const chordOf = (bar: number) => bars[bar % bars.length].join();
  // When the hand lifts from the chord it holds in each bar
  const lifts = bars.map((_, bar) => {
    let next = bar + 1;
    while (next < bar + bars.length && chordOf(next) === chordOf(bar)) next += 1;
    return next * barSec;
  });

  const byString = new Map<number, Array<{ note: BackingNote; at: number; bar: number }>>();
  steps.forEach((step) => step.notes.forEach((note) => {
    const plays = byString.get(note.string) ?? [];
    plays.push({ note, at: step.startTimeSec + note.after, bar: Math.floor(step.index / STEPS_PER_BAR) });
    byString.set(note.string, plays);
  }));
  byString.forEach((plays) => plays.forEach(({ note, at, bar }, i) => {
    const again = plays[i + 1]?.at ?? plays[0].at + duration;
    note.ring = Math.min(lifts[bar], again) - at;
  }));
};
