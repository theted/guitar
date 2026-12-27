import { keyToOffset } from "@/music";
import { relativeTo } from "./pitch";
import type { PitchClass } from "@/types/music";

// Box-position engine: a position is every scale note inside a fixed fret
// window (one hand location), anchored on each scale tone of the lowest
// string within the first octave — the construction behind the classic
// 5 pentatonic boxes / 7 diatonic positions. Playability falls out of the
// window width; no per-transition stretch analysis needed.

export type PositionNote = {
  /** Index into stringBaseNotes (low string = 0), independent of render order */
  stringIndex: number;
  fret: number;
  abs: number;
};

export type ScalePosition = {
  /** 1-based, ordered by lowFret */
  index: number;
  lowFret: number;
  highFret: number;
  /** Strictly ascending pitch — the practice path */
  notes: PositionNote[];
};

/**
 * Where the highest string sits (abs semitones from E4) for a start octave.
 *
 * At octave 4 it lands between A3 and G#4, which is real pitch for every
 * guitar tuning: standard's top string is E4, D standard's D4, A standard's
 * A3, New Standard's G4. Pitch classes count from E, so A..D# (5–11) belong
 * to the octave *below* E4, not above it. Octave 2 is the same two octaves
 * down — real bass pitch (bass standard's G string is G2).
 */
const topStringAbs = (pitchClass: number, startOctave: number): number =>
  12 * (startOctave - 4) + (pitchClass > 4 ? pitchClass - 12 : pitchClass);

/**
 * Open-string pitches (abs semitones from E4) ordered LOW string first.
 * Same placement rules as the fretboard renderer: the highest string anchors
 * at the start octave (see topStringAbs) and each lower string sits within the
 * octave below its neighbor; extra strings beyond the tuning cycle an octave
 * down.
 *
 * `belowTop` places a tuning with unison strings instead (`unisonTunings`):
 * semitones from the top string, low string first.
 */
export const getStringBaseNotes = (
  tuning: readonly string[],
  strings: number,
  startOctave: number,
  belowTop?: readonly number[]
): number[] => {
  const pitchClasses = tuning.map((t) => keyToOffset(t) as number);
  const tuningLength = pitchClasses.length;
  if (tuningLength === 0) return [];

  // Build from the highest string downward, snapping each next string into the
  // octave directly below the previous one. Strings beyond the tuning cycle its
  // pitch classes again, an octave lower — and because no string is placed
  // above its upper neighbour, the result is always sorted low→high (the
  // contract getScalePositions and the renderer rely on).
  const highToLow: number[] = [topStringAbs(pitchClasses[tuningLength - 1], startOctave)];

  for (let stringFromTop = 1; stringFromTop < strings; stringFromTop += 1) {
    const placed = belowTop?.[belowTop.length - 1 - stringFromTop];
    if (placed !== undefined) {
      highToLow.push(highToLow[0] + placed);
      continue;
    }
    const above = highToLow[stringFromTop - 1];
    const tuningIndex = ((tuningLength - 1 - stringFromTop) % tuningLength + tuningLength) % tuningLength;
    let candidate: number = pitchClasses[tuningIndex];
    while (candidate >= above) candidate -= 12;
    while (candidate + 12 < above) candidate += 12;
    highToLow.push(candidate);
  }

  return highToLow.reverse();
};

/**
 * Lowest and highest absolute semitone reachable on the rendered neck.
 * `stringBaseNotes` is low→high by construction, so the extremes are the open
 * lowest string and the top fret of the highest string.
 */
export const getFretboardRange = (
  stringBaseNotes: readonly number[],
  frets: number
): { lowest: number; highest: number } => {
  if (stringBaseNotes.length === 0) return { lowest: 0, highest: frets };
  return {
    lowest: stringBaseNotes[0],
    highest: stringBaseNotes[stringBaseNotes.length - 1] + frets,
  };
};

type GetScalePositionsArgs = {
  /** Open-string pitches (abs semitones from E4), low string first */
  stringBaseNotes: number[];
  frets: number;
  keyOffset: number;
  scalePcs: readonly PitchClass[];
  /** Window width in frets (hand span), default 5 */
  span?: number;
};

export const getScalePositions = ({
  stringBaseNotes,
  frets,
  keyOffset,
  scalePcs,
  span = 5,
}: GetScalePositionsArgs): ScalePosition[] => {
  if (stringBaseNotes.length === 0 || scalePcs.length === 0) return [];

  const inScale = (abs: number) => scalePcs.includes(relativeTo(abs, keyOffset));

  // One anchor per scale tone on the lowest string, within the first octave
  // (positions repeat an octave up from there).
  const anchors: number[] = [];
  for (let fret = 0; fret < Math.min(12, frets + 1); fret += 1) {
    if (inScale(stringBaseNotes[0] + fret)) anchors.push(fret);
  }

  const positions: ScalePosition[] = [];
  const seen = new Set<string>();

  for (const anchor of anchors) {
    const lowFret = anchor;
    const highFret = Math.min(anchor + span - 1, frets);
    if (highFret < lowFret) continue;

    const fretsPerString = stringBaseNotes.map((base) => {
      const found: number[] = [];
      for (let fret = lowFret; fret <= highFret; fret += 1) {
        if (inScale(base + fret)) found.push(fret);
      }
      return found;
    });

    // Each pitch appears once: a string only keeps notes below the next
    // sounding string's first in-window note (textbook box construction —
    // unisons move to the higher string).
    const notes: PositionNote[] = [];
    for (let s = 0; s < fretsPerString.length; s += 1) {
      let cap = Infinity;
      for (let t = s + 1; t < fretsPerString.length; t += 1) {
        if (fretsPerString[t].length > 0) {
          cap = stringBaseNotes[t] + fretsPerString[t][0];
          break;
        }
      }
      for (const fret of fretsPerString[s]) {
        const abs = stringBaseNotes[s] + fret;
        if (abs < cap) notes.push({ stringIndex: s, fret, abs });
      }
    }

    if (notes.length === 0) continue;
    const signature = notes.map((n) => `${n.stringIndex}.${n.fret}`).join(",");
    if (seen.has(signature)) continue;
    seen.add(signature);

    positions.push({ index: positions.length + 1, lowFret, highFret, notes });
  }

  return positions;
};
