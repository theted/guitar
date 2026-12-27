import type { ScaleName } from "./scales";

// Chord progressions to solo over, a chord to a bar, as degrees of the scale:
// they fit whatever key and scale is on the neck.

/** Bars in a chart: room for a 12-bar blues and a turnaround, and it still reads at a glance */
export const MAX_BARS = 16;

/** Tempo of the backing, in beats a minute: four to a bar */
export const BEATS = { MIN: 40, MAX: 240, STEP: 5 } as const;

export const clampBeats = (bpm: number): number => Math.min(BEATS.MAX, Math.max(BEATS.MIN, bpm));

/** The backing counts in eighths */
export const STEPS_PER_BEAT = 2;
export const BEATS_PER_BAR = 4;
export const STEPS_PER_BAR = STEPS_PER_BEAT * BEATS_PER_BAR;

export type ProgressionName =
  | "four-chords" | "doo-wop" | "three-chords" | "minor-loop" | "andalusian" | "canon"
  | "twelve-bar" | "quick-change" | "eight-bar"
  | "two-five-one" | "turnaround"
  | "rock-vamp" | "vamp-four" | "vamp-two" | "one-chord";

export type Progression = {
  value: ProgressionName;
  label: string;
  bars: readonly number[];
  /** It's known by its seventh chords */
  sevenths?: boolean;
};

export const PROGRESSION_GROUPS: ReadonlyArray<{ label: string; progressions: readonly Progression[] }> = [
  {
    label: "Songs",
    progressions: [
      { value: "four-chords", label: "Four chords", bars: [1, 5, 6, 4] },
      { value: "doo-wop", label: "Doo-wop", bars: [1, 6, 4, 5] },
      { value: "three-chords", label: "Three chords", bars: [1, 4, 5, 4] },
      { value: "minor-loop", label: "Minor loop", bars: [1, 6, 3, 7] },
      { value: "andalusian", label: "Andalusian", bars: [1, 7, 6, 5] },
      { value: "canon", label: "Canon", bars: [1, 5, 6, 3, 4, 1, 4, 5] },
    ],
  },
  {
    label: "Blues",
    progressions: [
      { value: "twelve-bar", label: "12-bar blues", bars: [1, 1, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5], sevenths: true },
      { value: "quick-change", label: "12-bar, quick change", bars: [1, 4, 1, 1, 4, 4, 1, 1, 5, 4, 1, 5], sevenths: true },
      { value: "eight-bar", label: "8-bar blues", bars: [1, 5, 4, 4, 1, 5, 1, 5], sevenths: true },
    ],
  },
  {
    label: "Jazz",
    progressions: [
      { value: "two-five-one", label: "2-5-1", bars: [2, 5, 1, 1], sevenths: true },
      { value: "turnaround", label: "Turnaround", bars: [1, 6, 2, 5], sevenths: true },
    ],
  },
  {
    label: "Vamps",
    progressions: [
      { value: "rock-vamp", label: "Rock vamp", bars: [1, 7, 4, 1] },
      { value: "vamp-four", label: "One and four", bars: [1, 1, 4, 4] },
      { value: "vamp-two", label: "One and two", bars: [1, 1, 2, 2] },
      { value: "one-chord", label: "One chord", bars: [1] },
    ],
  },
];

export const PROGRESSIONS: readonly Progression[] = PROGRESSION_GROUPS.flatMap((group) => group.progressions);

const progressionNamed = (name: ProgressionName): Progression =>
  PROGRESSIONS.find((progression) => progression.value === name) ?? PROGRESSIONS[0];

/** The catalog's name for a chart, or null for one of your own */
export const progressionFor = (bars: readonly number[]): Progression | null =>
  PROGRESSIONS.find((progression) => progression.bars.join() === bars.join()) ?? null;

// Until a progression is picked, each scale starts on the one that shows it
// off: a mode's vamp moves between the chords that make it that mode
const SUGGESTED: Partial<Record<ScaleName, ProgressionName>> = {
  blues: "twelve-bar",
  minor: "minor-loop",
  pentatonic: "minor-loop",
  "harmonic minor": "three-chords",
  dorian: "vamp-four",
  phrygian: "vamp-two",
  spanish: "vamp-two",
  "double harmonic": "vamp-two",
  lydian: "vamp-two",
  mixolydian: "rock-vamp",
  hirajoshi: "minor-loop",
  japanese: "vamp-two",
};

export const suggestedProgression = (scale: ScaleName): Progression =>
  progressionNamed(SUGGESTED[scale] ?? "four-chords");

/** How the backing is played */
export type BackingFeel = "strummed" | "held" | "picked";

/** What the guitar plays on one eighth of the bar */
export type Stroke = {
  /** In the order the pick meets them, 0 the lowest */
  strings: readonly number[];
  /** 0–1 */
  level: number;
};

/** A note of the bass: semitones above the chord's root, or its fifth */
export type BassNote = "root" | "fifth";

const ALL = [0, 1, 2, 3, 4, 5];
const UP = [5, 4, 3, 2];

export const BACKING_FEELS: ReadonlyArray<{
  value: BackingFeel;
  label: string;
  title: string;
  /** One bar of eighths; the strums on the offbeats come back up */
  strokes: ReadonlyArray<Stroke | null>;
  bass: ReadonlyArray<BassNote | null>;
}> = [
  {
    value: "strummed",
    label: "Strummed",
    title: "Down, down up, up down up",
    strokes: [
      { strings: ALL, level: 1 },
      null,
      { strings: ALL, level: 0.6 },
      { strings: UP, level: 0.42 },
      null,
      { strings: UP, level: 0.5 },
      { strings: ALL, level: 0.65 },
      { strings: UP, level: 0.42 },
    ],
    bass: ["root", null, null, "root", "fifth", null, null, null],
  },
  {
    value: "held",
    label: "Held",
    title: "One strum a bar, left to ring",
    strokes: [{ strings: ALL, level: 1 }, null, null, null, null, null, null, null],
    bass: ["root", null, null, null, null, null, null, null],
  },
  {
    value: "picked",
    label: "Picked",
    title: "One string at a time, up and back down",
    strokes: [0, 2, 3, 4, 3, 2, 3, 4].map((string) => ({ strings: [string], level: string === 0 ? 1 : 0.8 })),
    bass: ["root", null, null, null, "fifth", null, null, null],
  },
];
