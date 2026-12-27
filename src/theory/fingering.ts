// Fingering: which string and fret each note of a phrase is played on, so
// playback can light up one fret instead of every place the pitch exists.
//
// The hand starts in position 0 (at the nut) and covers a window of frets.
// Each note is taken inside the window when possible, preferring the string
// the previous note was on; the hand only shifts when a note is out of reach,
// and then by as little as possible. That's how a player would read a run:
// stay put, cross strings, shift when you must.

export type FretLocation = {
  /** Index into the open-string pitches, low string = 0 */
  stringIndex: number;
  fret: number;
};

/** Frets above the index finger the hand reaches without shifting */
const REACH = 3;
/** One fret of shift costs as much as this many string crossings */
const SHIFT_COST = 4;

type Candidate = FretLocation & { shift: number };

const shiftFor = (fret: number, hand: number): number => {
  // Open strings sound without fretting, so they're free near the nut
  if (fret === 0) return hand <= 2 ? 0 : hand;
  if (fret < hand) return hand - fret;
  if (fret > hand + REACH) return fret - (hand + REACH);
  return 0;
};

/**
 * Finger a sequence of absolute pitches on a neck.
 *
 * @param notes       absolute semitones, in playing order
 * @param baseNotes   open-string pitches, low string first (see useFretboard)
 * @param frets       highest fret on the neck
 * @returns one location per note, or null for a note the neck can't play
 */
export const fingerSequence = (
  notes: readonly number[],
  baseNotes: readonly number[],
  frets: number
): Array<FretLocation | null> => {
  let hand = 0;
  let previousString: number | null = null;

  return notes.map((abs) => {
    const candidates: Candidate[] = [];
    baseNotes.forEach((open, stringIndex) => {
      const fret = abs - open;
      if (fret >= 0 && fret <= frets) {
        candidates.push({ stringIndex, fret, shift: shiftFor(fret, hand) });
      }
    });
    if (candidates.length === 0) return null;

    const cost = (c: Candidate) =>
      c.shift * SHIFT_COST +
      (previousString === null ? c.stringIndex * 0.01 : Math.abs(c.stringIndex - previousString));

    let best = candidates[0];
    for (const candidate of candidates.slice(1)) {
      const difference = cost(candidate) - cost(best);
      // Ties go to the lower fret: stay close to the nut
      if (difference < 0 || (difference === 0 && candidate.fret < best.fret)) best = candidate;
    }

    if (best.shift > 0 && best.fret > 0) {
      hand = best.fret < hand ? best.fret : best.fret - REACH;
    }
    previousString = best.stringIndex;
    return { stringIndex: best.stringIndex, fret: best.fret };
  });
};

/** The fretting hand: 0 is an open string, 1 the index finger, 4 the little finger */
export type Finger = 0 | 1 | 2 | 3 | 4;

/**
 * Which finger frets each note of a position box on one string, for a hand
 * whose index finger sits at `lowFret`: a finger per fret, the hand moving up
 * a fret where the string's notes ask for it (5–6–8 is 1 2 4, 6–7–9 is 1 2 4 one
 * fret up). Notes more than four frets apart are a stretch between the index
 * and the little finger: a note between them takes the middle or ring finger,
 * whichever is nearer, and two take both. A chromatic run has more notes than
 * there are fingers, so its outer ones slide a fret (1 2 3 4 4).
 *
 * @param frets    the string's frets in the box, ascending
 * @param lowFret  where the box starts
 */
export const fingersOnString = (frets: readonly number[], lowFret: number): Finger[] => {
  const fretted = frets.filter((fret) => fret > 0);
  if (fretted.length === 0) return frets.map(() => 0);
  const low = fretted[0];
  const high = fretted[fretted.length - 1];
  if (high - low < 4) {
    // Stay with the box's index finger unless the highest note is out of reach
    const hand = Math.max(1, Math.min(low, Math.max(lowFret, high - 3)));
    return frets.map((fret) => (fret === 0 ? 0 : ((fret - hand + 1) as Finger)));
  }
  const slides = Math.max(0, Math.floor((fretted.length - 4) / 2));
  return frets.map((fret) => {
    if (fret === 0) return 0;
    if (fretted.length >= 4) {
      return Math.min(4, Math.max(1, fretted.indexOf(fret) + 1 - slides)) as Finger;
    }
    if (fret === low) return 1;
    if (fret === high) return 4;
    return fret - low <= 2 ? 2 : 3;
  });
};
