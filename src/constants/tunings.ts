// Tunings are pitch classes only; the renderer stacks each string in the
// octave below its neighbor, so tunings that differ from another one purely
// by octave (Nashville, baritone) are not representable and are not listed.
// Tunings with unison strings say where each one sits in `unisonTunings`.
export const tunings = {
  // Standard tunings
  Standard: ["e", "a", "d", "g", "b", "e"],
  "Eb Standard": ["d#", "g#", "c#", "f#", "a#", "d#"],
  "D Standard": ["d", "g", "c", "f", "a", "d"],
  "C Standard": ["c", "f", "a#", "d#", "g", "c"],
  "B Standard": ["b", "e", "a", "d", "f#", "b"],
  "A Standard": ["a", "d", "g", "c", "e", "a"],

  // Drop tunings
  "Drop D": ["d", "a", "d", "g", "b", "e"],
  "Eb Drop D": ["c#", "g#", "c#", "f#", "a#", "d#"],
  "Drop C": ["c", "g", "c", "f", "a", "d"],
  "Drop B": ["b", "f#", "b", "e", "g#", "c#"],
  "Drop A": ["a", "e", "a", "d", "f#", "b"],

  // Open tunings
  "Open A": ["e", "a", "c#", "e", "a", "e"],
  "Open C": ["c", "g", "c", "g", "c", "e"],
  "Open D": ["d", "a", "d", "f#", "a", "d"],
  "Open E": ["e", "b", "e", "g#", "b", "e"],
  "Open G": ["d", "g", "d", "g", "b", "d"],

  // Modal/Celtic tunings
  DADGAD: ["d", "a", "d", "g", "a", "d"],

  // Extended range
  "7-String Standard": ["b", "e", "a", "d", "g", "b", "e"],
  "7-String Drop A": ["a", "e", "a", "d", "g", "b", "e"],
  "8-String": ["f#", "b", "e", "a", "d", "g", "b", "e"],

  // Bass tunings (4-string)
  "Bass Standard": ["e", "a", "d", "g"],
  "Bass Drop D": ["d", "a", "d", "g"],
  "Bass Drop C": ["c", "g", "c", "f"],

  // Experimental/Alternative
  "All Fourths": ["e", "a", "d", "g", "c", "f"],
  "New Standard": ["c", "g", "d", "a", "e", "g"],
  Ostrich: ["d", "d", "d", "d", "d", "d"],

  // The Russian guitar: seven strings in open G (low to high)
  "Russian 7-String": ["d", "g", "b", "d", "g", "b", "d"],

  // A bass tuning that happens not to carry "Bass" in its name
  DEAD: ["d", "e", "a", "d"],
} as const;

export type TuningName = keyof typeof tunings;

/**
 * How far each string sits below the top one, in semitones, low string first,
 * for tunings with strings in unison. Stacking those by pitch class would put
 * every repeat an octave further down: Ostrich's low string came out at 9 Hz.
 * Ostrich is one note in three octaves, here in the pairs that ask least of a
 * standard set of strings (D2 D2 D3 D3 D4 D4).
 */
export const unisonTunings: Partial<Record<TuningName, readonly number[]>> = {
  Ostrich: [-24, -24, -12, -12, 0, 0],
};

export type Instrument = "guitar" | "bass";

// Which instrument a tuning is for. Typed against the catalog, so adding a
// tuning without classifying it is a compile error (and a bass tuning cannot
// silently sound two octaves too high just because of how it is named).
export const tuningInstrument: Record<TuningName, Instrument> = {
  Standard: "guitar",
  "Eb Standard": "guitar",
  "D Standard": "guitar",
  "C Standard": "guitar",
  "B Standard": "guitar",
  "A Standard": "guitar",
  "Drop D": "guitar",
  "Eb Drop D": "guitar",
  "Drop C": "guitar",
  "Drop B": "guitar",
  "Drop A": "guitar",
  "Open A": "guitar",
  "Open C": "guitar",
  "Open D": "guitar",
  "Open E": "guitar",
  "Open G": "guitar",
  DADGAD: "guitar",
  "7-String Standard": "guitar",
  "7-String Drop A": "guitar",
  "8-String": "guitar",
  "Bass Standard": "bass",
  "Bass Drop D": "bass",
  "Bass Drop C": "bass",
  "All Fourths": "guitar",
  "New Standard": "guitar",
  Ostrich: "guitar",
  "Russian 7-String": "guitar",
  DEAD: "bass",
};

// Display metadata for the tuning picker (same shape as PHRASE_MODE_GROUPS).
// Every tuning in the catalog must appear exactly once.
export const TUNING_GROUPS: ReadonlyArray<{
  label: string;
  tunings: ReadonlyArray<TuningName>;
}> = [
  {
    label: "Standard",
    tunings: ["Standard", "Eb Standard", "D Standard", "C Standard", "B Standard", "A Standard"],
  },
  {
    label: "Drop",
    tunings: ["Drop D", "Eb Drop D", "Drop C", "Drop B", "Drop A"],
  },
  {
    label: "Open",
    tunings: ["Open A", "Open C", "Open D", "Open E", "Open G"],
  },
  {
    label: "Extended range",
    tunings: ["7-String Standard", "7-String Drop A", "Russian 7-String", "8-String"],
  },
  {
    label: "Bass",
    tunings: ["Bass Standard", "Bass Drop D", "Bass Drop C", "DEAD"],
  },
  {
    label: "Other",
    tunings: ["DADGAD", "All Fourths", "New Standard", "Ostrich"],
  },
];

/** Bass tunings sound two octaves below guitar */
export const isBassTuning = (name: TuningName): boolean => tuningInstrument[name] === "bass";

/** The octave that puts a tuning at its instrument's real pitch */
export const concertOctave = (name: TuningName): number => (isBassTuning(name) ? 2 : 4);
