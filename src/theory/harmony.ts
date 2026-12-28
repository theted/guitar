import { scales, type ScaleName } from "@/constants";
import { getScalePitchClasses } from "@/music";
import type { PitchClass } from "@/types/music";
import { chordRelativeNames, getDiatonicChords, nameChord, type DiatonicChord } from "./chords";
import { mod12 } from "./pitch";
import { formatNote, getDisplayTonic, parseKey, spellFromTonic } from "./spelling";

// The chords to solo over with a scale. A seven-note scale makes its own. The
// smaller ones people solo with are played over the chords of the scale they
// were taken from, and the blues over dominant sevenths.

/** Five-note scales and the seven-note scale whose chords go under them */
const PARENTS: Partial<Record<ScaleName, ScaleName>> = {
  pentatonic: "minor",
  "pentatonic major": "major",
  japanese: "phrygian",
  hirajoshi: "minor",
};

/** Semitones above the root: 3rd, 5th, 7th */
const DOMINANT = [4, 7, 10] as const;
const MINOR_SEVENTH = [3, 7, 10] as const;

/**
 * The blues: a dominant chord on each note of the minor scale, all but the
 * second, which is the minor ii of a turnaround. The major 3rds aren't in the
 * scale; playing its ♭3 against them is the sound.
 */
const BLUES = [
  { numeral: "I", stack: DOMINANT },
  { numeral: "II", stack: MINOR_SEVENTH },
  { numeral: "♭III", stack: DOMINANT },
  { numeral: "IV", stack: DOMINANT },
  { numeral: "V", stack: DOMINANT },
  { numeral: "♭VI", stack: DOMINANT },
  { numeral: "♭VII", stack: DOMINANT },
] as const;

const MINOR = getScalePitchClasses(scales.minor);

const bluesChords = (keyName: string): DiatonicChord[] => {
  const tonic = getDisplayTonic(keyName, getScalePitchClasses(scales.blues));
  const roots = spellFromTonic(tonic, MINOR);
  return BLUES.map(({ numeral, stack }, index) => {
    const [third, fifth, seventh] = stack;
    const tones = [0, third, fifth, seventh] as PitchClass[];
    return nameChord({
      degree: index + 1,
      numeral,
      root: MINOR[index],
      third,
      fifth,
      seventh,
      noteNames: spellFromTonic(roots[index], tones).map(formatNote),
    });
  });
};

/** The seven-note scale whose chords go with `scale`, or null */
const parentOf = (scale: ScaleName): ScaleName | null =>
  scales[scale].length === 7 ? scale : PARENTS[scale] ?? null;

/**
 * The chords that go with a scale, one per degree (1–7) in order; empty for
 * the symmetric scales, which have no key to play them in.
 */
export const getHarmony = (keyName: string, scale: ScaleName): DiatonicChord[] => {
  if (scale === "blues") return bluesChords(keyName);
  const parent = parentOf(scale);
  if (!parent) return [];
  // Written from the tonic the title shows, whatever the parent would prefer
  const tonic = formatNote(getDisplayTonic(keyName, getScalePitchClasses(scales[scale])));
  return getDiatonicChords(tonic, getScalePitchClasses(scales[parent]));
};

/** Whether there are chords to play the scale over */
export const hasHarmony = (scale: ScaleName): boolean => scale === "blues" || parentOf(scale) !== null;

// Any note named by its distance from a chord's root, for chords that aren't
// built from one seven-note scale
const FROM_ROOT = ["R", "♭9", "9", "♭3", "3", "11", "♭5", "5", "♭13", "13", "♭7", "7"] as const;

/**
 * Notes named by what they are to `chord` (R, ♭3, 5, 9…), by pitch class
 * relative to the key's tonic: every note of the scale, and the chord's own
 * where they lie outside it.
 */
export const namesOverChord = (scale: ScaleName, chord: DiatonicChord): ReadonlyMap<number, string> => {
  const parent = parentOf(scale);
  if (parent) {
    const pcs = getScalePitchClasses(scales[parent]);
    const names = chordRelativeNames(pcs, chord.degree - 1);
    return new Map(pcs.map((pc, index) => [pc as number, names[index]]));
  }
  const notes = new Set<number>([...getScalePitchClasses(scales[scale]), ...chord.seventhPcs]);
  return new Map([...notes].map((pc) => [pc, FROM_ROOT[mod12(pc - chord.pcs[0])]]));
};

/** The chord's notes as it spells them, by pitch class (E = 0) */
export const chordSpelling = (chord: DiatonicChord) => chord.noteNames.map(parseKey);
