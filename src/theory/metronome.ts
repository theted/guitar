// Where the metronome clicks against a phrase. The app's tempo is one note a
// beat; a click every 2, 3 or 4 notes makes them eighths, triplets or
// sixteenths against a slower, steadier beat, the way they're practised.

/** Notes to a click; 0 is no metronome */
export type NotesPerClick = 0 | 1 | 2 | 3 | 4;

export const NOTES_PER_CLICK: readonly NotesPerClick[] = [0, 1, 2, 3, 4];

/** Every fourth click is accented, to count bars by */
const CLICKS_PER_BAR = 4;

/** Clicks before the phrase starts, with Count in on */
export const COUNT_IN_CLICKS = 4;

/** A count-in faster than this is over before a hand has reached the strings */
const MIN_COUNT_IN_SEC = 0.4;

export type Click = "accent" | "beat";

/**
 * Even steps between clicks. Swing pairs a long step with a short one, so only
 * every other note is on the beat: an odd number of notes to a click is
 * doubled to land there.
 */
const stepsPerClick = (notesPerClick: NotesPerClick, swing: boolean): number =>
  swing && notesPerClick % 2 === 1 ? notesPerClick * 2 : notesPerClick;

/**
 * The click on a step, if there is one. Steps are counted from the start of
 * playback and across passes, so a phrase that isn't a whole number of clicks
 * long runs over a steady beat instead of bending it.
 */
export const clickOn = (step: number, notesPerClick: NotesPerClick, swing: boolean): Click | null => {
  const every = stepsPerClick(notesPerClick, swing);
  if (every === 0 || step % every !== 0) return null;
  return (step / every) % CLICKS_PER_BAR === 0 ? "accent" : "beat";
};

/** Clicks a minute when the notes go by at `bpm`: 300 notes, 4 to a click, is 75 */
export const clicksPerMinute = (bpm: number, notesPerClick: NotesPerClick, swing: boolean): number => {
  const every = stepsPerClick(notesPerClick, swing);
  return every === 0 ? 0 : Math.round(bpm / every);
};

/**
 * Seconds between the clicks of a count-in: the metronome's own beat, or a
 * note's without one, slowed to half or a quarter where that would be too
 * quick to count along with.
 */
export const countInInterval = (stepSec: number, notesPerClick: NotesPerClick, swing: boolean): number => {
  let interval = stepSec * (stepsPerClick(notesPerClick, swing) || 1);
  while (interval < MIN_COUNT_IN_SEC && interval > 0) interval *= 2;
  return interval;
};
